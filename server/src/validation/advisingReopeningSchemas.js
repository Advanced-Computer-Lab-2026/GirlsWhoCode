import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid MongoDB ObjectId.');

export const reopenAdvisingScheduleSchema = z.object({
  params: z.object({ studentId: objectId }).strict(),
  query: z.object({}).strict(),
  body: z.object({
    termId: objectId,
    reason: z.string().trim().min(1, 'A reopening reason is required.').max(2000),
  }).strict(),
}).strict();
