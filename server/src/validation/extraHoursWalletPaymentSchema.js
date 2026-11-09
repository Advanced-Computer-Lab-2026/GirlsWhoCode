import { z } from 'zod';

export const walletPaymentIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const extraHoursWalletPaymentSchema = z.object({
  params: z.object({ requestId: walletPaymentIdSchema }).strict(),
  query: z.object({}).strict(),
  body: z.object({}).strict(),
}).strict();
