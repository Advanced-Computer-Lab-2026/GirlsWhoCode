import { z } from 'zod';

const empty = z.object({}).strict();
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid MongoDB ObjectId.');

const page = z.string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(1_000_000))
    .default('1')
    .transform(Number);

const pageSize = z.string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(100))
    .default('20')
    .transform(Number);

export const notificationListSchema = z.object({
    params: empty,
    query: z.object({ page, pageSize, isRead: z.enum(['true', 'false']).transform(value => value === 'true').optional() }).strict(),
    body: empty,
}).strict();

export const notificationReadSchema = z.object({
    params: z.object({ notificationId: objectId }).strict(),
    query: empty,
    body: empty,
}).strict();