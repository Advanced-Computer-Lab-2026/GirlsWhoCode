import { createHash } from 'node:crypto';
import { z } from 'zod';
import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { getAcademicTermById, getAcademicTerms } from '../../../../services/academicTermService.js';
import { readAcademicHistory } from '../../../../services/advising-directory/readAcademicHistory.js';
import { readAcademicRecords } from '../../../../services/academic-records/readAcademicRecords.js';
import { readStudentPreferences } from '../../../../services/studentFeatureService.js';
import { listSlotChangeRequests } from '../../../../services/slotChangeRequestService.js';
import { getStudentWallet } from '../../../../services/walletService.js';
import { getGraduationPlanContext } from '../../../../services/graduationPlanService.js';
import { defineTool, toolSuccess, toolFailure, termInputSchema, emptyInputSchema, toolContextSchema } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { ReadToolError, resolveTerm, requireStudent } from './studentScheduleCore.js';
import { ownAcademicDetailCard, planAssignments, lastPlannedTerm } from './detailCards.js';

const actor = 'advising_student';
const isId = value => objectIdSchema.safeParse(value).success;
const fields = (value, keys) => Object.fromEntries(keys.map(key => [key, value?.[key] ?? null]));
const fail = (code, message) => { throw new ReadToolError(code, message); };
const hash = (identity, resource, data) => createHash('sha256')
    .update(JSON.stringify({ identity, resource, data })).digest('hex');

async function loadIdentity(ownerId) {
    const user = await User.findById(ownerId).select('role accountStatus').lean();
    if (user?.role !== 'STUDENT' || user.accountStatus !== 'ACTIVE') return null;
    const student = await Student.findOne({ userId: ownerId, studentType: 'ADVISING' }).select('_id').lean();
    return student ? { id: ownerId, studentId: String(student._id), actor } : null;
}

// The model chooses the detail level, not a hardcoded question router.
const historyInputSchema = termInputSchema.extend({
    detail: z.enum(['summary', 'records']).optional(),
});

async function readAcademicSummary(studentId) {
    const raw = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .select('_id studentNumber major gpa completedHours currentSemester').lean();
    if (!raw) return null;
    return { ...fields(raw, ['major', 'gpa', 'completedHours', 'currentSemester']),
        studentId: String(raw._id), studentNumber: raw.studentNumber ?? null };
}

const specs = {
    remaining: ['get_my_remaining_courses', 'Read the count and list of unfinished required courses, excluding elective choices, from Academic Records. Not a graduation plan.', emptyInputSchema],
    history: ['get_my_academic_history', 'Retrieve your own cumulative GPA, completed credit hours, current semester and major using detail=summary (default without termId). For individual course grades, transcript or academic history use detail=records; optional termId filters course records. GPA is cumulative, not term-specific. Do not request records for profile-only questions.', historyInputSchema],
    preferences: ['get_my_preferences', 'Read your scheduling preferences for an academic term.', termInputSchema],
    requests: ['get_my_slot_change_requests', 'Read your slot change requests and their statuses for an academic term.', termInputSchema],
    wallet: ['get_my_wallet', 'Read your wallet balance and latest 20 permitted transactions. Does not establish outstanding tuition or unpaid debts.', emptyInputSchema],
    graduation: ['get_my_graduation_plan', 'Read only your accepted graduation plan with actual target academic years and seasons, optionally filtered by target term. The last planned term is not a confirmed graduation date.', termInputSchema],
};
export const isAdvisingResource = resource => typeof resource === 'string' &&
    /^mochi-advising:(remaining|history|summary|preferences|requests|wallet|graduation):(all|[a-f0-9]{24})$/i.test(resource);

export function createAdvisingStudentTools({
    resolveIdentity = loadIdentity, getTerm = getAcademicTermById, listTerms = getAcademicTerms,
    now = () => new Date(), readHistory = readAcademicRecords, readSummary = readAcademicSummary, readPreferences = readStudentPreferences,
    readRemaining = readAcademicHistory, readRequests = listSlotChangeRequests, readWallet = getStudentWallet, readPlan = getGraduationPlanContext,
} = {}) {
    async function authorize(context) {
        if (context?.actor !== actor) fail('FORBIDDEN', 'An advising student account is required.');
        const identity = await requireStudent(context, resolveIdentity);
        if (identity.id !== context.id) fail('FORBIDDEN', 'Student identity changed.');
        return identity;
    }
    async function load(identity, kind, termId) {
        const studentId = identity.studentId;
        const term = termId || ['preferences', 'requests'].includes(kind)
            ? await resolveTerm(termId, { getTerm, listTerms, now }) : null;
        let data;
        if (kind === 'remaining') {
            const raw = await readRemaining(studentId);
            if (raw?.studentId !== studentId || !Array.isArray(raw.remainingCourses)) fail('NOT_FOUND', 'Remaining courses unavailable.');
            const courses = raw.remainingCourses.filter(c => c.courseType !== 'ELECTIVE').map(c => fields(c, ['courseCode', 'name', 'creditHours', 'recommendedSemester']));
            data = { studentId, requiredCourseCount: courses.length, courses };
        } else if (kind === 'summary') {
            const raw = await readSummary(studentId);
            if (!raw || raw.studentId !== studentId) fail('NOT_FOUND', 'Academic summary unavailable.');
            data = fields(raw, ['studentId', 'studentNumber', 'major', 'gpa', 'completedHours', 'currentSemester']);
        } else if (kind === 'history') {
            const raw = await readHistory(studentId, term ? { termId: term.id } : {});
            if (!raw || raw.studentId !== studentId) fail('NOT_FOUND', 'Academic records unavailable.');
            data = { ...fields(raw, ['studentId', 'studentNumber', 'major', 'gpa', 'completedHours', 'currentSemester']),
                records: raw.records.filter(r => !term || (r.academicYear === term.academicYear && r.season === term.season))
                    .map(r => fields(r, ['courseCode','name','creditHours','academicYear','season','attemptType','status','grade'])) };
            data.attemptSummary = { totalAttempts: data.records.length,
                completedAttempts: data.records.filter(r => String(r.status).toLowerCase() === 'completed').length,
                failedAttempts: data.records.filter(r => String(r.status).toLowerCase() === 'failed').length,
                unattendedAttempts: data.records.filter(r => String(r.status).toLowerCase() === 'unattended').length,
                scope: term ? 'selected academic term' : 'all recorded terms' };
        } else if (kind === 'preferences') {
            const raw = await readPreferences({ actor, currentStudentId: studentId, studentId, termId: term.id });
            if (raw?.studentId !== studentId || raw.termId !== term.id) fail('FORBIDDEN', 'Preferences unavailable.');
            const p = raw.preferences;
            data = { studentId, advisingDeadline: raw.advisingDeadline, preferences: p ? fields(p,
                ['id', 'preferredDays', 'avoidedDays', 'preferredTimeRanges', 'avoidedTimeRanges', 'preferredGroups',
                    'desiredDaysOff', 'priorityOrder', 'submittedAt', 'updatedAt']) : null };
        } else if (kind === 'requests') {
            const requests = await readRequests(studentId, term.id);
            data = { studentId, requests: requests.map(r => fields(r, ['id', 'courseCode', 'courseName',
                'componentType', 'currentSlot', 'replacementSlot', 'status', 'respondedAt', 'submittedAt', 'withdrawnAt'])) };
        } else if (kind === 'wallet') {
            const raw = await readWallet(identity.id, { page: 1, limit: 20 });
            if (!raw) fail('NOT_FOUND', 'Wallet unavailable.');
            data = { studentId, ...fields(raw, ['balance', 'currency', 'pagination']),
                transactions: raw.transactions.map(r => fields(r, ['id', 'type', 'amount', 'occurredAt', 'extraHoursRequestId', 'balanceAfter'])) };
        } else if (kind === 'graduation') {
            const { plan, upcomingTerms } = await readPlan(studentId, identity.id, actor);
            const assignments = plan?.status === 'ACCEPTED' ? planAssignments(plan.courseAssignments, upcomingTerms, term?.id) : [];
            data = { studentId, acceptedPlan: plan?.status === 'ACCEPTED' ? {
                id: String(plan._id), status: plan.status, submittedAt: plan.submittedAt, respondedAt: plan.respondedAt,
                courseAssignments: assignments,
                lastPlannedTerm: lastPlannedTerm(planAssignments(plan.courseAssignments, upcomingTerms)),
                graduationDateConfirmed: false,
            } : null };
        } else fail('FORBIDDEN', 'Unknown academic resource.');
        // Convert dates and database identifiers to JSON before hashing or returning.
        const snapshot = JSON.parse(JSON.stringify({ ...data, term }));
        const resource = 'mochi-advising:' + kind + ':' + (term?.id ?? 'all');
        return { snapshot, resource, permission: hash(identity, resource, snapshot) };
    }
    const tools = Object.entries(specs).map(([kind, [name, description, schema]]) => defineTool({
        name, description, kind: 'read', allowedActors: [actor], inputSchema: schema,
        async execute(args, context, { signal } = {}) {
            try {
                const input = schema.safeParse(args);
                if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid arguments.');
                const auth = toolContextSchema.safeParse(context);
                if (!auth.success) return toolFailure('FORBIDDEN', 'Authenticated context required.');
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                const identity = await authorize(auth.data);
                const selectedKind = kind === 'history' && (input.data.detail === 'summary' ||
                    (!input.data.detail && !input.data.termId)) ? 'summary' : kind;
                // The profile is cumulative. It has no term-specific record list.
                const selectedTerm = selectedKind === 'summary' ? undefined : input.data.termId;
                const result = await load(identity, selectedKind, selectedTerm);
                await authorize(auth.data);
                const latest = await load(identity, selectedKind, result.snapshot.term?.id);
                if (latest.permission !== result.permission) return toolFailure('ACADEMIC_DATA_CHANGED', 'Records changed. Please ask again.');
                await authorize(auth.data);
                if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                const detailCard = ownAcademicDetailCard(selectedKind, result.snapshot);
                const cards = detailCard ? [detailCard] : [];
                if (kind === 'requests' && result.snapshot.requests.length <= 60) {
                    const statuses = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn' };
                    const rows = result.snapshot.requests.map(r => ({ label: `${r.courseCode ?? 'Course'} · ${r.componentType}`,
                        submitted: typeof r.submittedAt === 'string' && Number.isFinite(Date.parse(r.submittedAt))
                            ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(r.submittedAt)) : '',
                        status: Object.hasOwn(statuses, r.status) ? statuses[r.status] : undefined }));
                    if (rows.every(r => r.status && /^\d{4}-\d{2}-\d{2}$/.test(r.submitted) && r.label.length <= 100))
                        cards.push({ type: 'request', title: 'Your slot-change requests', data: { requests: rows },
                            navigation: { target: 'MY_SLOT_CHANGE_REQUESTS', params: { termId: result.snapshot.term.id } } });
                }
                const output = toolSuccess({ ...result.snapshot, provenance: { kind: 'protected',
                    references: [{ resource: result.resource, recordId: identity.studentId, permission: result.permission }] } }, { cards });
                if (Buffer.byteLength(JSON.stringify(output)) > 24 * 1024) return toolFailure('RESULT_TOO_LARGE', 'Academic record is too large.');
                return output;
            } catch (error) {
                return error instanceof ReadToolError ? toolFailure(error.code, error.message)
                    : toolFailure('INTERNAL_ERROR', 'Academic records could not be retrieved.');
            }
        },
    }));
    async function revalidatePermission({ ownerId, reference } = {}) {
        try {
            if (!isId(ownerId) || !isId(reference?.recordId) || !isAdvisingResource(reference.resource) ||
                !/^[a-f0-9]{64}$/.test(reference.permission)) return false;
            const identity = await authorize({ id: ownerId, studentId: reference.recordId, actor });
            const [, kind, term] = reference.resource.split(':');
            const result = await load(identity, kind, term === 'all' ? undefined : term);
            await authorize({ id: ownerId, studentId: reference.recordId, actor });
            return result.resource === reference.resource && result.permission === reference.permission;
        } catch { return false; }
    }
    return { tools, revalidatePermission };
}
const runtime = createAdvisingStudentTools();
export const advisingStudentTools = runtime.tools;
export const revalidateAdvisingStudentPermission = runtime.revalidatePermission;
