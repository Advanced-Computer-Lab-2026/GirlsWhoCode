import { z } from 'zod';

export const getMyAssignedAdvisorSchema = z
  .object({
    params: z.object({}).strict(),
    query: z.object({}).strict(),
    body: z.object({}).strict().optional(),
  })
  .strict();