import { z } from 'zod';

const objectId = z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'Invalid user ID.');

const empty = z.object({}).strict();

export const updateAccountStatusSchema = z
    .object({
        params: z
            .object({
                userId: objectId,
            })
            .strict(),

        body: z
            .object({
                accountStatus: z.enum([
                    'active',
                    'inactive',
                ]),
            })
            .strict(),

        query: empty,
    })
    .strict();