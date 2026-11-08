import { z } from 'zod';

export const gatewayPaymentIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const command = params => z.object({ params: z.object(params).strict(),
  query: z.object({}).strict(), body: z.object({}).strict() }).strict();
export const gatewayInitiationSchema = command({ requestId: gatewayPaymentIdSchema });
export const gatewayReconciliationSchema = command({ attemptId: gatewayPaymentIdSchema });
