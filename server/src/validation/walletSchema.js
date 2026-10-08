import { z } from 'zod';

export const myWalletSchema = z.object({
  params: z.object({}).strict(),

  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }).strict(),

  body: z.object({}).strict(),
}).strict();