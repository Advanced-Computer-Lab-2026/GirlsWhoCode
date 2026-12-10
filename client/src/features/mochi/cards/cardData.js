import { z } from 'zod';
import { productionNavigationPath, previewNavigationState } from './cardNavigation.js';

// These schemas describe fictional Phase 1 examples, not production tool DTOs.
const label = z.string().trim().min(1).max(100);
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const navigation = z.object({
    target: z.string().min(1).max(100),
    params: z.object({}).strict().default({}),
}).strict();

function fixtureCard(type, data) {
    return z.object({
        type: z.literal(type),
        title: z.string().trim().min(1).max(200),
        data: z.object(data).strict(),
        navigation: navigation.optional(),
    }).strict();
}

const previewCard = z.discriminatedUnion('type', [
    fixtureCard('schedule', {
        sessions: z.array(z.object({
            day: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
            start: clock,
            end: clock,
            course: label,
            location: label,
        }).strict().refine(row => row.end > row.start)).max(12),
    }),
    fixtureCard('course', {
        courses: z.array(z.object({
            code: z.string().trim().min(1).max(24),
            name: label,
            credits: z.number().int().min(0).max(30),
        }).strict()).max(12),
    }),
    fixtureCard('request', {
        requests: z.array(z.object({
            label,
            submitted: z.string().date(),
            status: z.enum(['Pending', 'Approved', 'Declined']),
        }).strict()).max(12),
    }),
    fixtureCard('statistics', {
        metrics: z.array(z.object({ label, value: z.number().int().nonnegative().max(1_000_000) }).strict()).max(12),
    }),
]);

export function readPreviewCards(cards, role) {
    if (!Array.isArray(cards) || cards.length > 20) return [];
    return cards.flatMap(raw => {
        const parsed = previewCard.safeParse(raw);
        if (!parsed.success) return [];
        const { navigation: descriptor, ...card } = parsed.data;
        const navigationState = previewNavigationState(descriptor, card.type, role);
        return navigationState === 'rejected' ? [] : [{ ...card, navigationState }];
    });
}

// Live cards use only known DTOs and fixed internal routes. Preview behavior is unchanged.
const liveNavigation = z.strictObject({ target: z.string(), params: z.strictObject({ termId: z.string().regex(/^[a-f0-9]{24}$/i) }) });
const staffNavigation = z.strictObject({ target: z.string(), params: z.strictObject({
    termId: z.string().regex(/^[a-f0-9]{24}$/i).optional(), studentId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
}) });
const studentList = z.strictObject({ total: z.number().int().nonnegative().max(1_000_000), rows: z.array(z.strictObject({ fullName: z.string().max(200).nullable(), studentNumber: z.string().max(50).nullable(), blockingStep: z.string().max(100).nullable() })).max(20) }).refine(value => value.total >= value.rows.length);
const liveCard = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('navigation'), title: z.string().trim().min(1).max(200), data: z.strictObject({}), navigation: z.strictObject({ target: z.string(), params: z.strictObject({}) }) }),
    z.strictObject({ type: z.literal('academic_detail'), title: z.string().trim().min(1).max(200), data: z.strictObject({ kind: z.enum(['history','remaining','graduation','alternatives','offerings']), total: z.number().int().nonnegative(), rows: z.array(z.strictObject({ label: z.string().min(1).max(400), detail: z.string().max(800) })).max(100) }).refine(d => d.total >= d.rows.length) }),
    fixtureCard('schedule', { sessions: z.array(z.strictObject({ day: z.enum(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']), start: clock, end: clock, course: label, location: label }).refine(row => row.end > row.start)).max(60) }).extend({ navigation: liveNavigation }),
    fixtureCard('course', { courses: z.array(z.strictObject({ code: z.string().trim().min(1).max(24), name: label, credits: z.number().int().min(0).max(30) })).max(12) }).extend({ navigation: liveNavigation }),
    fixtureCard('request', { requests: z.array(z.strictObject({ label, submitted: z.string().date(), status: z.enum(['Pending','Approved','Declined','Rejected','Withdrawn']) })).max(60) }).extend({ navigation: liveNavigation }),
    z.strictObject({ type: z.literal('statistics'), title: z.string().trim().min(1).max(200), data: z.strictObject({ metrics: z.array(z.strictObject({ label, value: z.number().finite().nonnegative().max(1_000_000) })).max(12), students: studentList.optional() }), navigation: staffNavigation.optional() }),
]);
export function readLiveCards(cards, role) {
    if (!Array.isArray(cards) || cards.length > 20) return [];
    return cards.flatMap(raw => {
        const parsed = liveCard.safeParse(raw);
        if (!parsed.success) return [];
        const { navigation, ...card } = parsed.data;
        if (card.type === 'academic_detail') return (card.data.kind === 'offerings' ? role === 'ADMINISTRATOR' : role === 'ADVISING_STUDENT') ? [card] : [];
        if (card.type === 'statistics') {
            if (card.data.students && (role !== 'COORDINATOR' || (navigation && navigation.target !== 'COORDINATOR_SLOT_CHANGE_REQUESTS'))) return [];
            if (navigation?.target === 'COORDINATOR_PENDING_WORK' && role === 'COORDINATOR' && !Object.keys(navigation.params).length) return [card];
            if (navigation) {
                const path = productionNavigationPath(navigation, card.type, role);
                return path ? [{ ...card, path }] : [];
            }
            return ['COORDINATOR','ADMINISTRATOR'].includes(role) ? [card] : [];
        }
        const path = productionNavigationPath(navigation, card.type, role);
        return path ? [{ ...card, path }] : [];
    });
}
