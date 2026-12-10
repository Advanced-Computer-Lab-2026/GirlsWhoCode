import { User } from '../../../models/User.js';
import { Student } from '../../../models/Student.js';
import { MochiConversation } from '../../../models/MochiConversation.js';
import { objectIdSchema } from '../contracts.js';
import { toolSuccess, toolFailure } from '../toolContracts.js';
import { ACTION_DEFINITIONS } from './actionContracts.js';
import { createActionStore } from './actionStore.js';
import { createProposalService } from './proposalService.js';
import { createStudentActionHandlers } from './studentActions.js';
import { createAdminActionHandlers } from './adminActions.js';

export const ACTION_RESOURCE = 'mochi-pending-action';
const ACTION_PERMISSION = 'read-owned-action';
const TOOL_NAMES = Object.freeze({
    SUBMIT_SLOT_CHANGE_REQUEST: 'propose_slot_change_request',
    WITHDRAW_SLOT_CHANGE_REQUEST: 'propose_slot_change_withdrawal',
    CREATE_ACADEMIC_TERM: 'propose_academic_term_creation',
    CHANGE_COURSE_PUBLICATION: 'propose_course_publication_change',
});
const DESCRIPTIONS = Object.freeze({
    SUBMIT_SLOT_CHANGE_REQUEST: 'Prepare a slot-change request for the current advising student. Requires real term, course offering and assigned slot IDs supplied by the user or authorized tools. Do not guess IDs. If a desired alternative group, day or time is specified, include it faithfully in preferenceNote. It is a preference for staff review, not a guaranteed replacement. Does not submit or reserve a slot.',
    WITHDRAW_SLOT_CHANGE_REQUEST: 'Prepare withdrawal of an owned pending slot-change request. Retrieve owned requests first if needed, distinguish lecture/tutorial/lab and call this tool with the exact pending request ID when withdrawal is requested. Do not stop at listing requests. Does not withdraw until explicit confirmation.',
    CREATE_ACADEMIC_TERM: 'Prepare creation of an academic term. Requires all academic dates (YYYY-MM-DD), consecutive academic years and season WINTER, SPRING or SUMMER. Ask for missing values; do not invent them. Does not create the term.',
    CHANGE_COURSE_PUBLICATION: 'Prepare publish or unpublish of an offering by its actual offering ID. isPublished is the desired boolean status. Does not change publication yet.',
});
export function actionProvenance(actionId) {
    return { kind: 'protected', references: [{ resource: ACTION_RESOURCE,
        recordId: objectIdSchema.parse(actionId), permission: ACTION_PERMISSION }] };
}
export function createProposalTools(service) {
    return Object.entries(ACTION_DEFINITIONS).map(([type, definition]) => ({
        name: TOOL_NAMES[type], description: DESCRIPTIONS[type],
        allowedActors: [definition.actor], kind: 'proposal', inputSchema: definition.schema,
        async execute(args, context, { signal } = {}) {
            try {
                const pendingAction = await service.propose({ context, type, args, signal });
                return toolSuccess({ status: 'PENDING' }, { pendingAction });
            } catch (error) {
                if (type === 'SUBMIT_SLOT_CHANGE_REQUEST' && error?.code === 'SLOT_CHANGE_ALREADY_PENDING') {
                    return toolFailure('SLOT_CHANGE_ALREADY_PENDING', 'A pending request already exists for this session.');
                }
                const known = ['FORBIDDEN', 'NOT_FOUND', 'VALIDATION_ERROR', 'ACTION_CONFLICT'].includes(error?.code);
                return toolFailure(known ? error.code : 'INTERNAL_ERROR', 'The action could not be prepared.');
            }
        },
    }));
}

// Reload authorization rather than trusting a historical role or student ID.
async function loadIdentity(ownerId, session) {
    const scoped = query => session ? query.session(session) : query;
    const user = await scoped(User.findById(ownerId).select('role accountStatus')).lean();
    if (user?.accountStatus !== 'ACTIVE') return null;
    if (user.role === 'ADMINISTRATOR') return { id: ownerId, actor: 'administrator', studentId: null };
    if (user.role !== 'STUDENT') return null;
    const student = await scoped(Student.findOne({ userId: ownerId }).select('_id studentType studentNumber')).lean();
    if (student?.studentType !== 'ADVISING') return null;
    return { id: ownerId, actor: 'advising_student', studentId: String(student._id),
        studentType: student.studentType, studentNumber: student.studentNumber };
}
const sameIdentity = (a, b) => Boolean(a && b && a.id === b.id && a.actor === b.actor
    && (a.studentId ?? null) === (b.studentId ?? null));

export function createActionRuntime({ store = createActionStore(), student = createStudentActionHandlers(),
    admin = createAdminActionHandlers(), resolveIdentity = loadIdentity,
    ownsConversation = async (ownerId, conversationId, session) => {
        const query = MochiConversation.exists({ _id: conversationId, ownerId });
        return Boolean(await (session ? query.session(session) : query));
    },
} = {}) {
    async function verifyConversation(context, session) {
        return sameIdentity(context, await resolveIdentity(context.id, session))
            && await ownsConversation(context.id, context.conversationId, session);
    }
    function handler(input) {
        return input.context.actor === 'administrator' ? admin : student;
    }
    const service = createProposalService({ store, verifyConversation,
        validatePreview: input => handler(input).preview(input),
        async executeAction(input) {
            if (!await verifyConversation(input.context, input.session)) return { success: false, noMutation: true };
            return handler(input).execute(input);
        },
    });
    async function readCurrentAction({ ownerId, conversationId, actionId }) {
        const identity = await resolveIdentity(ownerId);
        if (!identity) return null;
        return service.read({ context: { ...identity, conversationId }, actionId });
    }
    async function revalidatePermission({ ownerId, conversationId, reference }) {
        if (reference.resource !== ACTION_RESOURCE || reference.permission !== ACTION_PERMISSION) return false;
        try { return Boolean(await readCurrentAction({ ownerId, conversationId, actionId: reference.recordId })); }
        catch { return false; }
    }
    return Object.freeze({ store, service, tools: createProposalTools(service), readCurrentAction, revalidatePermission });
}

export function actionMessageContent(action) {
    switch (action.status) {
        case 'PENDING': return 'Please explicitly confirm or cancel this proposed action.';
        case 'SUCCEEDED': return `${action.title}: completed successfully. The backend verified the academic operation.`;
        case 'FAILED': return `${action.title}: rejected. The proposed academic operation was not completed.`;
        case 'CANCELLED': return `${action.title}: cancelled. No academic operation was performed.`;
        case 'EXPIRED': return `${action.title}: expired. Prepare a new proposal if needed.`;
        default: return `${action.title}: confirmation is being processed or the outcome is uncertain. Check the academic record before trying again.`;
    }
}
