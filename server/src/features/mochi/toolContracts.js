
import { z } from 'zod';

import {
    MOCHI_ACTORS,
    actorSchema,
    objectIdSchema,
    cardSchema,
    pendingActionSchema,
} from './contracts.js';

// Shared stakeholder groups

export const STUDENT_ACTORS = Object.freeze([
    'normal_student',
    'advising_student',
]);

export const ACADEMIC_STAFF_ACTORS = Object.freeze([
    'advisor',
    'coordinator',
]);

// Supported tool types

export const TOOL_KINDS = Object.freeze([
    'read',
    'proposal',
]);

// Shared input schemas

export const emptyInputSchema = z.strictObject({});

export const termInputSchema = z.strictObject({
    termId: objectIdSchema.optional(),
});

export const studentInputSchema = z.strictObject({
    studentId: objectIdSchema,
    termId: objectIdSchema.optional(),
});

export const studentSearchSchema = z.strictObject({
    query: z.string().trim().min(1).max(200),
    limit: z.number().int().min(1).max(20).default(10),
});

// Authenticated context supplied by the backend

export const toolContextSchema = z.object({
    id: objectIdSchema,
    actor: actorSchema,
    studentId: objectIdSchema.optional().nullable(),
    studentType: z.string().optional().nullable(),
    studentNumber: z.string().optional().nullable(),
    conversationId: objectIdSchema,
});

// Standard tool response

export const toolSuccessSchema = z.strictObject({
    success: z.literal(true),
    data: z.unknown(),
    cards: z.array(cardSchema).max(20).default([]),
    pendingAction: pendingActionSchema.nullable().default(null),
});

export const toolFailureSchema = z.strictObject({
    success: z.literal(false),
    error: z.strictObject({
        code: z.string().min(1),
        message: z.string().min(1),
    }),
});

export const toolResultSchema = z.discriminatedUnion(
    'success',
    [
        toolSuccessSchema,
        toolFailureSchema,
    ]
);

// Standard tool definition

export const toolDefinitionSchema = z.strictObject({
    name: z
        .string()
        .min(1)
        .max(64)
        .regex(/^[a-z][a-z0-9_]*$/),

    description: z.string().trim().min(1).max(2000),

    allowedActors: z
        .array(z.enum(MOCHI_ACTORS))
        .min(1)
        .refine(
            actors => new Set(actors).size === actors.length,
            'Duplicate actors are not allowed.'
        ),

    kind: z.enum(TOOL_KINDS),

    inputSchema: z.custom(
        value => value && typeof value.safeParse === 'function',
        'A valid Zod input schema is required.'
    ),

    execute: z.custom(
        value => typeof value === 'function',
        'A tool execution function is required.'
    ),
});

// Validate and register a tool definition

export function defineTool(definition) {
    const validated = toolDefinitionSchema.parse(definition);

    return Object.freeze({
        ...validated,
        allowedActors: Object.freeze([
            ...validated.allowedActors,
        ]),
    });
}

// Helpers for consistent tool responses

export function toolSuccess(data, options = {}) {
    return toolSuccessSchema.parse({
        success: true,
        data,
        cards: options.cards ?? [],
        pendingAction: options.pendingAction ?? null,
    });
}

export function toolFailure(code, message) {
    return toolFailureSchema.parse({
        success: false,
        error: {
            code,
            message,
        },
    });
}

// Check whether an actor can access a tool

export function isToolAllowed(tool, actor) {
    return MOCHI_ACTORS.includes(actor)
        && tool.allowedActors.includes(actor);
}

// Convert Zod input validation into a provider-compatible
// JSON Schema for native LLM function calling.

export function getToolInputJsonSchema(tool) {
    const schema = z.toJSONSchema(tool.inputSchema, {
        target: 'draft-7',
        io: 'input',
    });

    const { $schema, ...parameters } = schema;

    return parameters;
}
