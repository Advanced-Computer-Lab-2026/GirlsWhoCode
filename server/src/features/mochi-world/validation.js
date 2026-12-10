import { z } from 'zod';
import { LIMITS } from './sessionPolicy.js';

export const id = z.string().regex(/^[a-f\d]{24}$/i);
const minuteOfDay = z.number().int().min(0).max(1440);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const goalFields = {
    title: z.string().trim().min(1).max(120),
    courseOfferingId: id.nullable(),
    period: z.enum(['DAILY', 'WEEKLY']),
    targetMinutes: z.number().int().min(5),
};
const withinPeriod = goal => goal.targetMinutes === undefined || goal.period === undefined
    || goal.targetMinutes <= (goal.period === 'DAILY' ? 720 : 5040);
const periodMessage = { message: 'Daily goals can be at most 720 minutes and weekly goals at most 5040 minutes.', path: ['targetMinutes'] };

export const goalCreateSchema = z.strictObject(goalFields).refine(withinPeriod, periodMessage);
export const goalUpdateSchema = z.strictObject(goalFields).partial()
    .refine(value => Object.keys(value).length > 0, { message: 'Provide at least one field to update.' });

export const sessionStartSchema = z.strictObject({
    // Client-generated idempotency key: retries of the same start return the same session.
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    plannedMinutes: z.number().int().min(LIMITS.MIN_PLANNED_MINUTES).max(LIMITS.MAX_PLANNED_MINUTES),
    courseOfferingId: id.nullable().optional(),
    goalId: id.nullable().optional(),
    // Start from an accepted plan item: its goal and course are used.
    planItemId: id.optional(),
});

export const sessionActionSchema = z.strictObject({
    // Version the client last saw. A stale version is rejected so two tabs
    // cannot both apply the same transition.
    expectedVersion: z.number().int().min(0),
    breakMinutes: z.number().int().min(1).max(LIMITS.MAX_BREAK_MINUTES).optional(),
});

export const historyQuerySchema = z.strictObject({
    cursor: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});

const window = z.strictObject({ day: z.number().int().min(1).max(7), startMinute: minuteOfDay, endMinute: minuteOfDay })
    .refine(w => w.endMinute > w.startMinute, { message: 'An availability window must end after it starts.' });
export const preferencesSchema = z.strictObject({
    preferredSessionMinutes: z.number().int().min(15).max(120),
    breakMinutes: z.number().int().min(0).max(30),
    bufferMinutes: z.number().int().min(0).max(60),
    availability: z.array(window).max(21),
});

export const planAcceptSchema = z.strictObject({
    suggestionKey: z.string().regex(/^[a-f\d]{24}$/).nullable().optional(),
    date: dateKey,
    startMinute: minuteOfDay,
    endMinute: minuteOfDay,
    goalId: id.nullable().optional(),
    modified: z.boolean().optional(),
}).refine(item => item.endMinute - item.startMinute >= 15 && item.endMinute - item.startMinute <= 240,
    { message: 'A planned study block must be 15-240 minutes.', path: ['endMinute'] });

export const planDismissSchema = z.strictObject({
    suggestionKey: z.string().regex(/^[a-f\d]{24}$/),
    date: dateKey,
    startMinute: minuteOfDay,
    endMinute: minuteOfDay,
    goalId: id.nullable().optional(),
});

// ---- Phase 2 ----
const assetKey = z.string().regex(/^[a-z0-9-]{1,40}$/);
export const companionUpdateSchema = z.strictObject({
    expectedVersion: z.number().int().min(0),
    name: z.string().max(40).optional(),
    appearance: z.record(assetKey, assetKey).optional(),
    equipped: z.record(assetKey, assetKey.nullable()).optional(),
});
export const companionFeedSchema = z.strictObject({
    itemId: assetKey,
    expectedVersion: z.number().int().min(0),
});
export const tableIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);
// ---- Phase 3: AI learning library ----
export const libraryCreateSchema = z.strictObject({
    title: z.string().trim().min(1).max(120),
    courseOfferingId: id.nullable().optional(),
    sourceType: z.enum(['FILE', 'PASTE']),
    fileName: z.string().max(120).optional(),
    mimeType: z.string().max(100).optional(),
    // Server re-validates and normalises; this bound only rejects abuse early.
    text: z.string().max(45_000),
});
export const libraryRenameSchema = z.strictObject({ title: z.string().trim().min(1).max(120) });
export const libraryGenerateSchema = z.strictObject({ kind: z.enum(['SUMMARY', 'FLASHCARDS', 'QUESTIONS']) });
// ---- Community learning library ----
const MATERIAL_TYPES = ['LECTURE_NOTES', 'SUMMARY', 'REVISION_SHEET', 'WORKED_EXAMPLES', 'PRACTICE_QUESTIONS', 'OTHER'];
const SEASONS = ['WINTER', 'SPRING', 'SUMMER'];
const academicYear = z.string().regex(/^\d{4}\/\d{4}$/);
const communityFields = {
    courseId: id,
    academicYear,
    season: z.enum(SEASONS),
    materialType: z.enum(MATERIAL_TYPES),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(600).optional(),
};
export const communityContributeSchema = z.strictObject({
    materialId: id,
    ...communityFields,
    permissionBasis: z.enum(['OWN_WORK', 'PERMISSION']),
    // Explicit confirmations: sharing is never implied.
    confirmRights: z.literal(true),
    confirmNoRestricted: z.literal(true),
});
export const communityUpdateSchema = z.strictObject(communityFields).partial()
    .refine(value => Object.keys(value).length > 0, { message: 'Provide at least one field to update.' });
export const communityBrowseSchema = z.object({
    courseId: id.optional(),
    q: z.string().max(80).optional(),
    materialType: z.enum(MATERIAL_TYPES).optional(),
    academicYear: academicYear.optional(),
    season: z.enum(SEASONS).optional(),
    sort: z.enum(['helpful', 'recent']).optional(),
    page: z.coerce.number().int().min(1).max(500).optional(),
});
export const communityVoteSchema = z.strictObject({ helpful: z.boolean() });
export const communityBookmarkSchema = z.strictObject({ bookmarked: z.boolean() });
export const communityReportSchema = z.strictObject({
    reason: z.enum(['INAPPROPRIATE', 'MISLEADING', 'COPYRIGHT', 'CONFIDENTIAL', 'OTHER']),
    note: z.string().trim().max(500).optional(),
});
export const moderationQueueSchema = z.object({ view: z.enum(['REPORTED', 'HIDDEN', 'REMOVED']).optional() });
export const moderationActionSchema = z.strictObject({
    action: z.enum(['HIDE', 'RESTORE', 'REMOVE', 'DISMISS']),
    note: z.string().trim().max(500).optional(),
});
// ---- Personal room ----
const tile = z.number().int().min(0).max(39);
const rotation = z.union([z.literal(0), z.literal(90)]);
export const roomPlaceSchema = z.strictObject({
    itemId: z.string().regex(/^[a-z0-9-]{1,40}$/), x: tile, y: tile, rotation: rotation.optional(),
    expectedVersion: z.number().int().min(0),
});
export const roomMoveSchema = z.strictObject({ x: tile, y: tile, rotation: rotation.optional(), expectedVersion: z.number().int().min(0) });
export const roomRemoveSchema = z.strictObject({ expectedVersion: z.coerce.number().int().min(0) });
export const placementIdSchema = z.string().regex(/^[a-f0-9]{16}$/);
// Build mode saves the whole layout at once; the server re-validates everything.
export const roomLayoutSaveSchema = z.strictObject({
    expectedVersion: z.number().int().min(0),
    items: z.array(z.strictObject({
        placementId: placementIdSchema.optional(),
        itemId: z.string().regex(/^[a-z0-9-]{1,40}$/), x: tile, y: tile, rotation: rotation.optional(),
    })).max(100),
});
// Daily word puzzle: one five-letter guess, letters only.
export const wordGuessSchema = z.strictObject({ guess: z.string().trim().toLowerCase().regex(/^[a-z]{5}$/) });
