import { z } from 'zod';
const id = z.string().regex(/^[a-fA-F0-9]{24}$/).transform(v => v.toLowerCase());
export const changeDraftSlotGroupSchema = z.strictObject({
  params: z.strictObject({ studentId: id, offeringId: id }),
  query: z.strictObject({ termId: id }),
  body: z.strictObject({ componentType: z.enum(['LECTURE', 'TUTORIAL', 'LAB']),
    newSlotIds: z.array(id).min(1).max(100).refine(ids => new Set(ids).size === ids.length, 'Duplicate slot IDs'),
    expectedUpdatedAt: z.string().datetime() }),
});
