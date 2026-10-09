import { z } from 'zod';
import { validateRequest } from '../middleware/validateRequest.js';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Use a Mongo ObjectId.').transform((value) => value.toLowerCase());
const query = z.strictObject({ termId: objectId });
const body = z.strictObject({}).optional();
export const validateOfferingDelete = validateRequest(z.strictObject({
  params: z.strictObject({ offeringId: objectId }), query, body,
}));
export const validateSlotDelete = validateRequest(z.strictObject({
  params: z.strictObject({ offeringId: objectId, slotId: objectId }), query, body,
}));
