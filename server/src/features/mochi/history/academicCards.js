import { z } from 'zod';
import { objectIdSchema } from '../contracts.js';

const label = z.string().trim().min(1).max(100);
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const session = z.strictObject({ day: z.enum(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']),
    start: clock, end: clock, course: label, location: label }).refine(row => row.end > row.start);
const nav = target => z.strictObject({ target: z.literal(target), params: z.strictObject({ termId: objectIdSchema }) });
const title = z.string().trim().min(1).max(200);
const schema = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('schedule'), title, data: z.strictObject({ sessions: z.array(session).max(60) }), navigation: nav('MY_SCHEDULE') }),
    z.strictObject({ type: z.literal('course'), title, data: z.strictObject({ courses: z.array(z.strictObject({ code: z.string().trim().min(1).max(24), name: label, credits: z.number().int().min(0).max(30) })).max(12) }), navigation: nav('MY_COURSES') }),
    z.strictObject({ type: z.literal('request'), title, data: z.strictObject({ requests: z.array(z.strictObject({ label, submitted: z.string().date(), status: z.enum(['Pending','Approved','Declined','Rejected','Withdrawn']) })).max(60) }), navigation: nav('MY_SLOT_CHANGE_REQUESTS') }),
    z.strictObject({ type: z.literal('statistics'), title, data: z.strictObject({ metrics: z.array(z.strictObject({ label, value: z.number().int().nonnegative().max(1_000_000) })).max(12) }) }),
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
        if (actor && card.navigation && sourceTermId !== undefined && card.navigation.params.termId !== sourceTermId) return [];
        const resourceAllowed = refs.some(ref => {
            if (card.type === 'schedule' || card.type === 'course') return ref.resource === 'mochi-student-schedule'
                && /^own:(normal_student|advising_student):[a-f0-9]{64}$/.test(ref.permission)
                && (!actor || ref.permission.startsWith(`own:${actor}:`));
            if (card.type === 'request') return (!actor || actor === 'advising_student')
                && ref.resource === `mochi-advising:requests:${card.navigation.params.termId}`;
            return (ref.resource.startsWith('mochi-operations:workflow:') && (!actor || actor === 'coordinator'))
                || (ref.resource.startsWith('mochi-operations:admin:') && (!actor || actor === 'administrator'));
        });
        return resourceAllowed ? [card] : [];
    });
}
