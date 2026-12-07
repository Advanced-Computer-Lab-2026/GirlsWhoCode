import { z } from 'zod';

export const categories = ['ACADEMIC', 'COMPETITION', 'HACKATHON', 'PERSONAL'];
export const id = z.string().regex(/^[a-f\d]{24}$/i);
const text = (max) => z.string().trim().min(1).max(max);
const tags = z.array(text(70)).max(25);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const date = z.string().date();

export const profileSchema = z.strictObject({
    skills: tags, interests: tags, preferredRoles: tags, experience: z.string().trim().max(4000),
    recruiting: z.boolean(), discoverable: z.boolean(),
    availability: z.array(z.strictObject({ day: z.number().int().min(1).max(7), start: time, end: time })
        .refine(({ start, end }) => start < end, 'End time must follow start time.')).max(42),
});
export const projectSchema = z.strictObject({
    title: text(120), description: text(6000), category: z.enum(categories),
    termId: id.optional(), deadline: z.string().datetime({ offset: true }),
    maxTeamSize: z.number().int().min(1).max(100),
    roles: z.array(z.strictObject({
        id: id.optional(), title: text(70), openings: z.number().int().min(0).max(99),
        requiredSkills: tags, preferredSkills: tags,
    })).max(25),
    interests: tags,
    criteria: z.strictObject({
        majors: tags, minimumSemester: z.number().int().min(1).max(50).nullable(), completedCourses: tags,
    }),
}).superRefine(({ roles }, context) => {
    const ids = roles.flatMap(role => role.id ?? []);
    const names = roles.map(role => role.title.toLowerCase());
    if (new Set(ids).size !== ids.length || new Set(names).size !== names.length) {
        context.addIssue({ code: 'custom', path: ['roles'], message: 'Each role must be unique.' });
    }
});
export const listSchema = z.strictObject({
    search: z.string().trim().max(120).default(''), category: z.enum(categories).optional(),
    scope: z.enum(['open', 'owned']).default('open'),
    recruitment: z.enum(['recruiting', 'closed']).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
});
export const meetingSchema = z.strictObject({
    title: text(120), start: z.string().datetime({ offset: true }), end: z.string().datetime({ offset: true }),
});

export const applicationSchema = z.strictObject({ roleId: id, message: text(4000) });

export const invitationSchema = z.strictObject({ roleId: id, studentId: id, message: z.string().trim().max(4000).default('') });

export const applicationDecisionSchema = z.strictObject({ decision: z.enum(['ACCEPTED', 'REJECTED']) });

export const invitationDecisionSchema = z.strictObject({ decision: z.enum(['ACCEPTED', 'DECLINED']) });

export const workItemSchema = z.strictObject({
    kind: z.enum(['TASK', 'MILESTONE']), title: text(120),
    deadline: z.string().datetime({ offset: true }),
    assigneeMembershipId: id.nullable(), milestoneId: id.nullable(),
}).superRefine((item, context) => {
    if (item.kind === 'TASK' && !item.assigneeMembershipId) context.addIssue({ code: 'custom', path: ['assigneeMembershipId'], message: 'Select an accepted team member.' });
    if (item.kind === 'MILESTONE' && (item.assigneeMembershipId || item.milestoneId)) context.addIssue({ code: 'custom', path: ['kind'], message: 'Milestones are shared team goals.' });
});

export const workItemAssigneeSchema = z.strictObject({ assigneeMembershipId: id });

export const workItemStatusSchema = z.strictObject({ status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']) });
