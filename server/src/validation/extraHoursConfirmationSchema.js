import { z } from 'zod';

export const confirmationRequestIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const extraHoursConfirmationSchema = z.object({
  params: z.object({ requestId: confirmationRequestIdSchema }).strict(),
  query: z.object({}).strict(),
  body: z.object({}).strict(),
}).strict();
