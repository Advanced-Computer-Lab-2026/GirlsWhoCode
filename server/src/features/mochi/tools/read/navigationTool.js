import { z } from 'zod';
import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { MOCHI_ACTORS, objectIdSchema } from '../../contracts.js';
import { defineTool, toolContextSchema, toolSuccess, toolFailure } from '../../toolContracts.js';

import { NAVIGATION_TARGETS, allowed, resource, navigationReferenceAllows } from './navigationTargets.js';
export { isNavigationResource } from './navigationTargets.js';
const students = ['normal_student','advising_student'];
const schema = z.strictObject({ target: z.enum(Object.keys(NAVIGATION_TARGETS)) });
async function loadIdentity(ownerId) {
    const user = await User.findById(ownerId).select('role accountStatus advisorMembership').lean();
    if (user?.accountStatus !== 'ACTIVE') return null;
    if (user.role === 'STUDENT') {
        const student = await Student.findOne({ userId: ownerId }).select('_id studentType').lean();
        if (!['NORMAL','ADVISING'].includes(student?.studentType)) return null;
        return { id: ownerId, actor: student.studentType === 'NORMAL' ? 'normal_student' : 'advising_student', studentId: String(student._id) };
    }
    if (user.role === 'ADVISOR' && user.advisorMembership?.isActive !== true) return null;
    return ['ADVISOR','COORDINATOR','ADMINISTRATOR'].includes(user.role) ? { id: ownerId, actor: user.role.toLowerCase() } : null;
}
export function createNavigationTool({ resolveIdentity = loadIdentity } = {}) {
    const tool = defineTool({ name: 'open_academic_page', description: 'For an explicit request to open a generic page, choose its fixed target. For a particular student’s academic records, use open_student_academic_records instead of the directory. MY_TRANSCRIPT is the student transcript tab, not registered courses. Only use destinations authorized for the authenticated role; never invent a URL. Does not retrieve academic records or change them.', kind: 'read', allowedActors: [...MOCHI_ACTORS], inputSchema: schema,
        async execute(args, context, { signal } = {}) {
            const input = schema.safeParse(args), auth = toolContextSchema.safeParse(context);
            if (!input.success) return toolFailure('VALIDATION_ERROR', 'Unknown navigation target.');
            if (!auth.success || !allowed(auth.data.actor, input.data.target)) return toolFailure('FORBIDDEN', 'Page unavailable to this role.');
            try {
                signal?.throwIfAborted();
                const identity = await resolveIdentity(auth.data.id);
                if (!identity || identity.id !== auth.data.id || identity.actor !== auth.data.actor || (students.includes(identity.actor) && identity.studentId !== auth.data.studentId)) return toolFailure('FORBIDDEN', 'Authenticated scope changed.');
                signal?.throwIfAborted();
                const { target } = input.data;
                const title = NAVIGATION_TARGETS[target].title;
                return toolSuccess({ target, title, provenance: { kind: 'protected', references: [{ resource: resource(identity.actor, target), recordId: identity.id, permission: 'role-navigation' }] } }, { cards: [{ type: 'navigation', title, data: {}, navigation: { target, params: {} } }] });
            } catch { return toolFailure('INTERNAL_ERROR', 'Page authorization could not be verified.'); }
        },
    });
    async function revalidatePermission({ ownerId, reference } = {}) {
        try {
            if (!objectIdSchema.safeParse(ownerId).success || reference?.recordId !== ownerId) return false;
            const identity = await resolveIdentity(ownerId);
            const target = reference.resource.split(':')[2];
            return identity?.id === ownerId && navigationReferenceAllows(reference, identity.actor, target);
        } catch { return false; }
    }
    return { tool, revalidatePermission };
}
