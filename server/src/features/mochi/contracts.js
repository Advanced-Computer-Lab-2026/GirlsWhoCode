
import { z } from 'zod';

export const MOCHI_ACTORS = Object.freeze([
    'normal_student',
    'advising_student',
    'advisor',
    'coordinator',
    'administrator',
]);

export const MOCHI_LIMITS = Object.freeze({
    MAX_MESSAGE_LENGTH: 4000,
    MAX_TOOL_CALLS: 8,
    MAX_ITERATIONS: 9,
    MAX_HISTORY_MESSAGES: 20,
    REQUEST_TIMEOUT_MS: 90000,
    ACTION_EXPIRY_MINUTES: 10,
});

export const MOCHI_ACTION_TYPES = Object.freeze([
    'SUBMIT_SLOT_CHANGE_REQUEST',
    'WITHDRAW_SLOT_CHANGE_REQUEST',
    'CREATE_ACADEMIC_TERM',
    'CHANGE_COURSE_PUBLICATION',
]);

export const MOCHI_ACTION_STATUSES = Object.freeze([
    'PENDING',
    'REVALIDATING',
    'EXECUTING',
    'SUCCEEDED',
    'FAILED',
    'CANCELLED',
    'EXPIRED',
]);

export const MOCHI_CARD_TYPES = Object.freeze([
    'schedule',
    'course',
    'request',
    'statistics',
    'academic_detail',
    'navigation',
]);

export const objectIdSchema = z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'Invalid record ID.');

export const actorSchema = z.enum(MOCHI_ACTORS);

export const pageContextSchema = z.strictObject({
    pathname: z.string().trim().max(500),
});

export const sendMessageSchema = z.strictObject({
    message: z
        .string()
        .trim()
        .min(1)
        .max(MOCHI_LIMITS.MAX_MESSAGE_LENGTH),
    pageContext: pageContextSchema.optional(),
});

export const conversationParamsSchema = z.strictObject({
    id: objectIdSchema,
});

export const actionParamsSchema = z.strictObject({
    id: objectIdSchema,
});

export const confirmationBodySchema = z.strictObject({});

export const navigationSchema = z.strictObject({
    target: z.string().min(1).max(100),
    params: z.record(z.string(), z.string()).default({}),
});

export const cardSchema = z.strictObject({
    type: z.enum(MOCHI_CARD_TYPES),
    title: z.string().min(1).max(200),
    data: z.record(z.string(), z.unknown()),
    navigation: navigationSchema.optional(),
});

export const actionDetailSchema = z.strictObject({
    label: z.string().min(1).max(100),
    value: z.string().max(1000),
});

export const pendingActionSchema = z.strictObject({
    id: objectIdSchema,
    type: z.enum(MOCHI_ACTION_TYPES),
    title: z.string().min(1).max(200),
    summary: z.string().min(1).max(2000),
    details: z.array(actionDetailSchema).max(30),
    status: z.enum(MOCHI_ACTION_STATUSES),
    expiresAt: z.iso.datetime(),
});

export const messageSchema = z.strictObject({
    id: objectIdSchema,
    role: z.enum(['user', 'assistant']),
    content: z.string().max(20000),
    cards: z.array(cardSchema).max(20).default([]),
    pendingAction: pendingActionSchema.nullable().default(null),
    createdAt: z.iso.datetime(),
});

export const chatResponseSchema = z.strictObject({
    data: z.strictObject({
        conversationId: objectIdSchema,
        message: messageSchema,
    }),
});

export const MOCHI_ERROR_CODES = Object.freeze({
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    UNAUTHENTICATED: 'UNAUTHENTICATED',
    FORBIDDEN: 'FORBIDDEN',
    NOT_FOUND: 'NOT_FOUND',
    ACTION_CONFLICT: 'ACTION_CONFLICT',
    ACTION_EXPIRED: 'ACTION_EXPIRED',
    RATE_LIMITED: 'RATE_LIMITED',
    LLM_UNAVAILABLE: 'LLM_UNAVAILABLE',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
});
