import { z } from 'zod';
import { validateRequest } from '../middleware/validateRequest.js';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Use a Mongo ObjectId.').transform((value) => value.toLowerCase());
const integer = (defaultValue, maximum = Number.MAX_SAFE_INTEGER) => z.string()
  .regex(/^[1-9]\d*$/, 'Use a positive integer.')
  .transform(Number).pipe(z.number().int().min(1).max(maximum)).default(defaultValue);
const body = z.strictObject({}).optional();
export const courseOfferingListSchema = z.strictObject({
  params: z.strictObject({}),
  query: z.strictObject({ termId: objectId, page: integer(1), pageSize: integer(20, 100) }), body,
}).refine((value) => (value.query.page - 1) * value.query.pageSize <= Number.MAX_SAFE_INTEGER,
  { path: ['query', 'page'], message: 'Page is too large.' });
export const courseOfferingDetailSchema = z.strictObject({
  params: z.strictObject({ offeringId: objectId }),
  query: z.strictObject({ termId: objectId }), body,
});
export const validateCourseOfferingList = validateRequest(courseOfferingListSchema);
export const validateCourseOfferingDetail = validateRequest(courseOfferingDetailSchema);

export const instructorLookupSchema = z.strictObject({
  params: z.strictObject({}), body,
  query: z.strictObject({ page: integer(1), pageSize: integer(20, 100) }),
}).refine((value) => (value.query.page - 1) * value.query.pageSize <= Number.MAX_SAFE_INTEGER,
  { path: ['query', 'page'], message: 'Page is too large.' });
export const validateInstructorLookup = validateRequest(instructorLookupSchema);
