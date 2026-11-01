import { z } from 'zod';
const id = z.string().regex(/^[a-fA-F0-9]{24}$/).transform(value => value.toLowerCase());
export const removeDraftSlotGroupSchema = z.strictObject({
  params: z.strictObject({ studentId: id, offeringId: id }),
  query: z.strictObject({ termId: id }),
  body: z.strictObject({
    componentType: z.enum(['LECTURE', 'TUTORIAL', 'LAB']),
    expectedUpdatedAt: z.string().datetime(),
  }),
});
