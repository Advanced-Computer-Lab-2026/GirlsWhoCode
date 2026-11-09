import { z } from 'zod';

export const paymentEligibilityIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const extraHoursPaymentEligibilitySchema = z.object({
  params: z.object({ requestId: paymentEligibilityIdSchema }).strict(),
  query: z.object({}).strict(),
  body: z.object({}).strict(),
}).strict();
