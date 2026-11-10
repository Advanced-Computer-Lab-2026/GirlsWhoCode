import { z } from 'zod';

export const deferralRequestIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const extraHoursDeferralSchema = z.object({
  params: z.object({ requestId: deferralRequestIdSchema }).strict(),
  query: z.object({}).strict(),
  body: z.object({}).strict(),
}).strict();
