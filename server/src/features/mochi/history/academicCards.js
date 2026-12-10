import { z } from 'zod';
import { objectIdSchema } from '../contracts.js';
import { navigationReferenceAllows, NAVIGATION_TARGETS } from '../tools/read/navigationTargets.js';

const label = z.string().trim().min(1).max(100);
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const session = z.strictObject({ day: z.enum(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']),
    start: clock, end: clock, course: label, location: label }).refine(row => row.end > row.start);
const nav = target => z.strictObject({ target: z.literal(target), params: z.strictObject({ termId: objectIdSchema }) });
const staffNav = z.discriminatedUnion('target', [
    z.strictObject({ target: z.literal('STUDENT_ACADEMIC_RECORDS'), params: z.strictObject({ studentId: objectIdSchema }) }),
    z.strictObject({ target: z.literal('COORDINATOR_PENDING_WORK'), params: z.strictObject({}) }),
    z.strictObject({ target: z.literal('COORDINATOR_SLOT_CHANGE_REQUESTS'), params: z.strictObject({}) }),
    z.strictObject({ target: z.literal('ADMIN_ACADEMIC_TERMS'), params: z.strictObject({}) }),
    nav('ADMIN_COURSE_OFFERINGS'),
]);
const studentList = z.strictObject({ total: z.number().int().nonnegative().max(1_000_000), rows: z.array(z.strictObject({ fullName: z.string().max(200).nullable(), studentNumber: z.string().max(50).nullable(), blockingStep: z.string().max(100).nullable() })).max(20) }).refine(value => value.total >= value.rows.length);
const title = z.string().trim().min(1).max(200);
const detailKind = z.enum(['history','remaining','graduation','alternatives','offerings']);
const schema = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('navigation'), title, data: z.strictObject({}), navigation: z.strictObject({ target: z.enum(Object.keys(NAVIGATION_TARGETS)), params: z.strictObject({}) }) }),
    z.strictObject({ type: z.literal('academic_detail'), title, data: z.strictObject({ kind: detailKind, total: z.number().int().nonnegative(), rows: z.array(z.strictObject({ label: z.string().min(1).max(400), detail: z.string().max(800) })).max(100) }).refine(d => d.total >= d.rows.length) }),
    z.strictObject({ type: z.literal('schedule'), title, data: z.strictObject({ sessions: z.array(session).max(60) }), navigation: nav('MY_SCHEDULE') }),
    z.strictObject({ type: z.literal('course'), title, data: z.strictObject({ courses: z.array(z.strictObject({ code: z.string().trim().min(1).max(24), name: label, credits: z.number().int().min(0).max(30) })).max(12) }), navigation: nav('MY_COURSES') }),
    z.strictObject({ type: z.literal('request'), title, data: z.strictObject({ requests: z.array(z.strictObject({ label, submitted: z.string().date(), status: z.enum(['Pending','Approved','Declined','Rejected','Withdrawn']) })).max(60) }), navigation: nav('MY_SLOT_CHANGE_REQUESTS') }),
    z.strictObject({ type: z.literal('statistics'), title, data: z.strictObject({ metrics: z.array(z.strictObject({ label, value: z.number().finite().nonnegative().max(1_000_000) })).max(12), students: studentList.optional() }), navigation: staffNav.optional() }),
]);

// Only trusted tool-generated cards with relevant protected references are eligible.
// Replay separately revalidates every reference against the current owner and role.
export function academicCards(cards, provenance, actor, sourceTermId) {
    if (!Array.isArray(cards) || cards.length > 20 || provenance?.kind !== 'protected') return [];
    const refs = provenance.references ?? [];
    return cards.flatMap(raw => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) return [];
        const card = parsed.data;
        // When collecting a fresh tool result, its navigation must match that result’s term.
        if (actor && card.navigation?.params.termId && sourceTermId !== undefined && card.navigation.params.termId !== sourceTermId) return [];
        if (card.type === 'statistics' && card.data.students && card.navigation && card.navigation.target !== 'COORDINATOR_SLOT_CHANGE_REQUESTS') return [];
        const resourceAllowed = refs.some(ref => {
            if (card.type === 'navigation') return card.title === NAVIGATION_TARGETS[card.navigation.target].title && navigationReferenceAllows(ref, actor, card.navigation.target);
            if (card.type === 'academic_detail') {
                if (card.data.kind === 'offerings') return (!actor || actor === 'administrator') && /^mochi-operations:(offerings|unpublished):/.test(ref.resource);
                if (actor && actor !== 'advising_student') return false;
                if (card.data.kind === 'alternatives') return /^slot-alternatives:[a-f0-9]{24}:[a-f0-9]{24}$/.test(ref.resource);
                return new RegExp(`^mochi-advising:${card.data.kind}:(all|[a-f0-9]{24})$`).test(ref.resource);
            }
            if (card.type === 'statistics' && card.navigation) {
                const { target, params } = card.navigation;
                if (target === 'STUDENT_ACADEMIC_RECORDS') return (!actor || ['advisor','coordinator'].includes(actor))
                    && /^mochi-staff-student:(profile|current|history|eligible|validation|graduation|navigation):/.test(ref.resource)
                    && ref.recordId === params.studentId;
                if (target === 'COORDINATOR_SLOT_CHANGE_REQUESTS') return (!actor || actor === 'coordinator')
                    && ref.resource.startsWith('mochi-operations:pending_slots:');
                if (target === 'COORDINATOR_PENDING_WORK') return (!actor || actor === 'coordinator')
                    && /^mochi-operations:(pending|pending_slots|workflow):/.test(ref.resource);
                if (target === 'ADMIN_ACADEMIC_TERMS') return (!actor || actor === 'administrator')
                    && ref.resource.startsWith('mochi-operations:terms:');
                if (target === 'ADMIN_COURSE_OFFERINGS') return (!actor || actor === 'administrator')
                    && ['offerings','unpublished','admin'].some(kind => ref.resource.startsWith(`mochi-operations:${kind}:${params.termId}:`));
                return false;
            }
            if (card.type === 'schedule' || card.type === 'course') return ref.resource === 'mochi-student-schedule'
                && /^own:(normal_student|advising_student):[a-f0-9]{64}$/.test(ref.permission)
                && (!actor || ref.permission.startsWith(`own:${actor}:`));
            if (card.type === 'request') return (!actor || actor === 'advising_student')
                && ref.resource === `mochi-advising:requests:${card.navigation.params.termId}`;
            if (card.type === 'statistics' && card.data.students) return (!actor || actor === 'coordinator') && ref.resource.startsWith('mochi-operations:pending:');
            return (/^mochi-operations:(pending|workflow):/.test(ref.resource) && (!actor || actor === 'coordinator'))
                || (ref.resource.startsWith('mochi-operations:admin:') && (!actor || actor === 'administrator'));
        });
        return resourceAllowed ? [card] : [];
    });
}
