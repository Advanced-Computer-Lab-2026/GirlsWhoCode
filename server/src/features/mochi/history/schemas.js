import { z } from 'zod';
import { conversationParamsSchema, objectIdSchema } from '../contracts.js';
import { emptyInputSchema } from '../toolContracts.js';

export const conversationCollectionRequestSchema = z.strictObject({
    params: emptyInputSchema,
    query: emptyInputSchema,
    body: emptyInputSchema,
});

export const conversationDetailRequestSchema = conversationCollectionRequestSchema.extend({
    params: conversationParamsSchema,
});

export const cursorSchema = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
export const historyListRequestSchema = conversationCollectionRequestSchema.extend({
    query: z.strictObject({ cursor: cursorSchema.optional() }),
});

const referenceSchema = z.strictObject({
    resource: z.string().min(1).max(100),
    recordId: objectIdSchema,
    permission: z.string().min(1).max(100),
});

export const provenanceSchema = z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('public') }),
    z.strictObject({ kind: z.literal('protected'), references: z.array(referenceSchema).min(1) }),
]);

export const appendOptionsSchema = z.strictObject({
    requestId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
    provenance: provenanceSchema,
});
