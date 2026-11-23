import { z } from 'zod';
import { courseOfferingCreateSchema } from './courseOfferingCreateSchema.js';
import { validateRequest } from '../middleware/validateRequest.js';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Use a Mongo ObjectId.').transform((value) => value.toLowerCase());
const nonempty = (value) => Object.keys(value).length > 0;
export const offeringUpdateBody = z.strictObject({
  eligibleGroups: courseOfferingCreateSchema.shape.eligibleGroups.optional(),
  isPublished: z.boolean().optional(),
}).refine(nonempty, 'Supply at least one permitted update field.');
export const slotAdditionBody = courseOfferingCreateSchema.shape.slots.element;
export const slotAdditionSchema = z.strictObject({
  params: z.strictObject({ offeringId: objectId }),
  query: z.strictObject({ termId: objectId }), body: slotAdditionBody,
});
export const validateSlotAddition = validateRequest(slotAdditionSchema);
export const slotUpdateBody = z.strictObject(courseOfferingCreateSchema.shape.slots.element.shape)
  .partial().refine(nonempty, 'Supply at least one permitted update field.');
export const offeringUpdateSchema = z.strictObject({
  params: z.strictObject({ offeringId: objectId }),
  query: z.strictObject({ termId: objectId }), body: offeringUpdateBody,
});
export const slotUpdateSchema = z.strictObject({
  params: z.strictObject({ offeringId: objectId, slotId: objectId }),
  query: z.strictObject({ termId: objectId }), body: slotUpdateBody,
});
export const validateOfferingUpdate = validateRequest(offeringUpdateSchema);
export const validateSlotUpdate = validateRequest(slotUpdateSchema);
