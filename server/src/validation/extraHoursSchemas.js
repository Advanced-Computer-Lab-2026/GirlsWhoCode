import { z } from 'zod';
const id = z.string().regex(/^[a-f\d]{24}$/i).transform(value => value.toLowerCase());
const empty = z.strictObject({});
const integerQuery = (max, fallback) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(max)).default(fallback);
const courses = z.array(z.strictObject({ courseId: id, requestedHours: z.number().positive().max(34) })).min(1).max(34)
  .refine(items => new Set(items.map(item => item.courseId)).size === items.length, 'Select each course once.');
const input = z.strictObject({ studentId: id, termId: id, requestedCourses: courses });
export const contextSchema = z.strictObject({ params: empty, query: z.strictObject({ studentId: id, termId: id }), body: empty });
export const createSchema = z.strictObject({ params: empty, query: empty, body: input });
export const listSchema = z.strictObject({ params: empty, body: empty, query: z.strictObject({
  page: integerQuery(100000, 1), pageSize: integerQuery(100, 20),
  studentNumber: z.string().trim().min(1).max(80).optional(), advisorId: id.optional(),
  decision: z.enum(['pending', 'approved', 'rejected']).optional(),
  settlementOption: z.enum(['wallet', 'payment_gateway', 'next_university_installment', 'not_chosen']).optional(),
  settlementStatus: z.enum(['not_started', 'awaiting_payment_choice', 'payment_pending', 'paid', 'deferred_to_next_installment', 'failed', 'cancelled', 'refunded']).optional(),
}) });
export const detailSchema = z.strictObject({ params: z.strictObject({ requestId: id }), query: empty, body: empty });
export const optionsSchema = z.strictObject({ params: empty, query: empty, body: empty });
export const decisionSchema = z.strictObject({ params: z.strictObject({ requestId: id }), query: empty, body: z.strictObject({
  decision: z.enum(['approved', 'rejected']), responseNote: z.string().trim().min(1).max(2000), expectedUpdatedAt: z.string().datetime(),
}) });

export const withdrawalSchema = z.strictObject({ params: z.strictObject({ requestId: id }), query: empty,
  body: z.strictObject({ expectedUpdatedAt: z.string().datetime() }) });
