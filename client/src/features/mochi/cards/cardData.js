import { z } from 'zod';
import { previewNavigationState } from './cardNavigation.js';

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
