import { z } from 'zod';
const id = z.string().regex(/^[a-fA-F0-9]{24}$/).transform(value => value.toLowerCase());
const query = z.strictObject({ termId: id });
export const draftSlotOptionsSchema = z.strictObject({
  params: z.strictObject({ studentId: id }), query, body: z.strictObject({}).optional(),
});
export const assignDraftSlotsSchema = z.strictObject({
  params: z.strictObject({ studentId: id, offeringId: id }), query,
  body: z.strictObject({ slotIds: z.array(id).min(1).max(100).refine(ids => new Set(ids).size === ids.length, 'No duplicate slots.'),
    expectedUpdatedAt: z.string().datetime() }),
});
