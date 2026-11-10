import { z } from 'zod';
import { validateRequest } from '../middleware/validateRequest.js';
const id = z.string().regex(/^[a-fA-F0-9]{24}$/).transform(value => value.toLowerCase());
export const offeringDuplicationSchema = z.strictObject({
  params: z.strictObject({}), query: z.strictObject({}),
  body: z.strictObject({ sourceTermId: id, targetTermId: id,
    offeringIds: z.array(id).min(1).max(100).refine(ids => new Set(ids).size === ids.length, 'Select each offering only once.') }),
});
export const validateOfferingDuplication = validateRequest(offeringDuplicationSchema);

export const offeringDuplicationPreviewSchema = z.strictObject({
  params: z.strictObject({}), body: z.strictObject({}).optional(),
  query: z.strictObject({ sourceTermId: id, targetTermId: id,
    offeringIds: z.string().transform(value => value.split(',')).pipe(z.array(id).min(1).max(100)
      .refine(ids => new Set(ids).size === ids.length, 'Select each offering only once.')) }),
});
export const validateOfferingDuplicationPreview = validateRequest(offeringDuplicationPreviewSchema);
