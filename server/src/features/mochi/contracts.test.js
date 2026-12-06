
import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';

import {
    MOCHI_ACTORS,
    MOCHI_LIMITS,
    sendMessageSchema,
    objectIdSchema,
    actorSchema,
    confirmationBodySchema,
    pendingActionSchema,
    cardSchema,
    chatResponseSchema,
} from './contracts.js';

import {
    STUDENT_ACTORS,
    ACADEMIC_STAFF_ACTORS,
    emptyInputSchema,
    termInputSchema,
    toolContextSchema,
    toolResultSchema,
    defineTool,
    toolSuccess,
    toolFailure,
    isToolAllowed,
    getToolInputJsonSchema,
} from './toolContracts.js';

const ID = '507f1f77bcf86cd799439011';
const DATE = '2026-12-06T12:00:00Z';

const sampleAction = {
    id: ID,
    type: 'SUBMIT_SLOT_CHANGE_REQUEST',
    title: 'Submit slot-change request',
    summary: 'Request a tutorial change.',
    details: [
        {
            label: 'Course',
            value: 'CSEN501',
        },
    ],
    status: 'PENDING',
    expiresAt: DATE,
};

const sampleCard = {
    type: 'schedule',
    title: 'My schedule',
    data: {
        courses: [],
    },
    navigation: {
        target: 'MY_SCHEDULE',
        params: {},
    },
};

const sampleTool = defineTool({
    name: 'get_my_schedule',
    description: 'Retrieve the student schedule.',
    allowedActors: [...STUDENT_ACTORS],
    kind: 'read',
    inputSchema: termInputSchema,
    execute: async () => toolSuccess({
        courses: [],
    }),
});

// ========================================
// ACTOR AND ID VALIDATION
// ========================================

test('supports all five stakeholder types', () => {
    assert.equal(MOCHI_ACTORS.length, 5);

    for (const actor of MOCHI_ACTORS) {
        assert.equal(
            actorSchema.safeParse(actor).success,
            true
        );
    }
});

test('rejects unsupported actor', () => {
    assert.equal(
        actorSchema.safeParse('unknown_role').success,
        false
    );
});

test('student and academic staff groups are correct', () => {
    assert.deepEqual(STUDENT_ACTORS, [
        'normal_student',
        'advising_student',
    ]);

    assert.deepEqual(ACADEMIC_STAFF_ACTORS, [
        'advisor',
        'coordinator',
    ]);
});

test('accepts valid MongoDB ObjectId', () => {
    assert.equal(
        objectIdSchema.safeParse(ID).success,
        true
    );
});

test('rejects invalid MongoDB ObjectId', () => {
    assert.equal(
        objectIdSchema.safeParse('invalid-id').success,
        false
    );
});

// ========================================
// CHAT REQUEST VALIDATION
// ========================================

test('accepts a valid chat message', () => {
    const result = sendMessageSchema.safeParse({
        message: 'What courses do I have today?',
    });

    assert.equal(result.success, true);
});

test('accepts optional page context', () => {
    const result = sendMessageSchema.safeParse({
        message: 'Explain my schedule.',
        pageContext: {
            pathname: '/student/schedule',
        },
    });

    assert.equal(result.success, true);
});

test('trims surrounding message whitespace', () => {
    const result = sendMessageSchema.parse({
        message: '  Hello Mochi  ',
    });

    assert.equal(result.message, 'Hello Mochi');
});

test('rejects empty messages', () => {
    assert.equal(
        sendMessageSchema.safeParse({
            message: '',
        }).success,
        false
    );
});

test('rejects whitespace-only messages', () => {
    assert.equal(
        sendMessageSchema.safeParse({
            message: '    ',
        }).success,
        false
    );
});

test('rejects messages exceeding configured limit', () => {
    assert.equal(
        sendMessageSchema.safeParse({
            message: 'a'.repeat(
                MOCHI_LIMITS.MAX_MESSAGE_LENGTH + 1
            ),
        }).success,
        false
    );
});

test('rejects frontend-supplied actor identity', () => {
    const result = sendMessageSchema.safeParse({
        message: 'Show all students.',
        actor: 'administrator',
    });

    assert.equal(result.success, false);
});

test('rejects frontend-supplied user identity', () => {
    const result = sendMessageSchema.safeParse({
        message: 'Show my schedule.',
        userId: ID,
    });

    assert.equal(result.success, false);
});

// ========================================
// ACTION CONTRACTS
// ========================================

test('accepts a valid pending action', () => {
    assert.equal(
        pendingActionSchema.safeParse(sampleAction).success,
        true
    );
});

test('rejects unsupported action types', () => {
    const result = pendingActionSchema.safeParse({
        ...sampleAction,
        type: 'DELETE_STUDENT',
    });

    assert.equal(result.success, false);
});

test('rejects unsupported action statuses', () => {
    const result = pendingActionSchema.safeParse({
        ...sampleAction,
        status: 'UNKNOWN',
    });

    assert.equal(result.success, false);
});

test('accepts empty confirmation body', () => {
    assert.equal(
        confirmationBodySchema.safeParse({}).success,
        true
    );
});

test('rejects replacement arguments during confirmation', () => {
    const result = confirmationBodySchema.safeParse({
        studentId: ID,
        newSlotId: ID,
    });

    assert.equal(result.success, false);
});

// ========================================
// CARD AND RESPONSE CONTRACTS
// ========================================

test('accepts a valid interactive card', () => {
    assert.equal(
        cardSchema.safeParse(sampleCard).success,
        true
    );
});

test('rejects unsupported card types', () => {
    const result = cardSchema.safeParse({
        ...sampleCard,
        type: 'unknown',
    });

    assert.equal(result.success, false);
});

test('accepts standard assistant response', () => {
    const result = chatResponseSchema.safeParse({
        data: {
            conversationId: ID,
            message: {
                id: ID,
                role: 'assistant',
                content: 'Here is your schedule.',
                cards: [sampleCard],
                pendingAction: null,
                createdAt: DATE,
            },
        },
    });

    assert.equal(result.success, true);
});

test('defaults cards and pending action correctly', () => {
    const result = chatResponseSchema.parse({
        data: {
            conversationId: ID,
            message: {
                id: ID,
                role: 'assistant',
                content: 'Hello!',
                createdAt: DATE,
            },
        },
    });

    assert.deepEqual(result.data.message.cards, []);
    assert.equal(result.data.message.pendingAction, null);
});

// ========================================
// TOOL INPUT AND CONTEXT VALIDATION
// ========================================

test('accepts empty tool arguments', () => {
    assert.equal(
        emptyInputSchema.safeParse({}).success,
        true
    );
});

test('rejects unexpected tool arguments', () => {
    assert.equal(
        emptyInputSchema.safeParse({
            actor: 'administrator',
        }).success,
        false
    );
});

test('accepts optional term identifier', () => {
    assert.equal(
        termInputSchema.safeParse({}).success,
        true
    );

    assert.equal(
        termInputSchema.safeParse({
            termId: ID,
        }).success,
        true
    );
});

test('rejects invalid term identifier', () => {
    assert.equal(
        termInputSchema.safeParse({
            termId: 'invalid',
        }).success,
        false
    );
});

test('accepts valid authenticated tool context', () => {
    const result = toolContextSchema.safeParse({
        id: ID,
        actor: 'advising_student',
        studentId: ID,
        conversationId: ID,
    });

    assert.equal(result.success, true);
});

test('rejects tool context without authenticated identity', () => {
    const result = toolContextSchema.safeParse({
        actor: 'advising_student',
        conversationId: ID,
    });

    assert.equal(result.success, false);
});

// ========================================
// TOOL DEFINITION AND PERMISSIONS
// ========================================

test('creates a valid tool definition', () => {
    assert.equal(sampleTool.name, 'get_my_schedule');
    assert.equal(sampleTool.kind, 'read');
    assert.equal(Object.isFrozen(sampleTool), true);
});

test('rejects invalid tool name', () => {
    assert.throws(() => {
        defineTool({
            ...sampleTool,
            name: 'Invalid Tool Name',
        });
    });
});

test('rejects tools without authorized actors', () => {
    assert.throws(() => {
        defineTool({
            ...sampleTool,
            allowedActors: [],
        });
    });
});

test('rejects duplicate authorized actors', () => {
    assert.throws(() => {
        defineTool({
            ...sampleTool,
            allowedActors: [
                'advisor',
                'advisor',
            ],
        });
    });
});

test('rejects tools without execution functions', () => {
    assert.throws(() => {
        defineTool({
            ...sampleTool,
            execute: null,
        });
    });
});

test('permits authorized student roles', () => {
    assert.equal(
        isToolAllowed(sampleTool, 'normal_student'),
        true
    );

    assert.equal(
        isToolAllowed(sampleTool, 'advising_student'),
        true
    );
});

test('rejects unauthorized roles', () => {
    for (const actor of [
        'advisor',
        'coordinator',
        'administrator',
        'unknown',
    ]) {
        assert.equal(
            isToolAllowed(sampleTool, actor),
            false
        );
    }
});

// ========================================
// TOOL RESULTS AND LLM SCHEMAS
// ========================================

test('creates a standardized successful tool result', () => {
    const result = toolSuccess({
        courses: [],
    });

    assert.equal(result.success, true);
    assert.deepEqual(result.cards, []);
    assert.equal(result.pendingAction, null);
});

test('creates a standardized failed tool result', () => {
    const result = toolFailure(
        'FORBIDDEN',
        'Access denied.'
    );

    assert.equal(result.success, false);
    assert.equal(result.error.code, 'FORBIDDEN');
});

test('validates successful tool results', () => {
    const result = toolResultSchema.safeParse(
        toolSuccess({ courses: [] })
    );

    assert.equal(result.success, true);
});

test('validates failed tool results', () => {
    const result = toolResultSchema.safeParse(
        toolFailure('NOT_FOUND', 'Record not found.')
    );

    assert.equal(result.success, true);
});

test('rejects malformed tool results', () => {
    const result = toolResultSchema.safeParse({
        success: false,
    });

    assert.equal(result.success, false);
});

test('converts Zod schema to LLM JSON Schema', () => {
    const schema = getToolInputJsonSchema(sampleTool);

    assert.equal(schema.type, 'object');
    assert.ok(schema.properties.termId);
    assert.equal(
        schema.properties.termId.type,
        'string'
    );
    assert.equal(
        schema.additionalProperties,
        false
    );
    assert.equal(schema.$schema, undefined);
});

test('preserves required arguments in LLM JSON Schema', () => {
    const tool = defineTool({
        ...sampleTool,
        inputSchema: z.strictObject({
            courseId: objectIdSchema,
        }),
    });

    const schema = getToolInputJsonSchema(tool);

    assert.ok(schema.required.includes('courseId'));
});

test('sample academic tool returns valid result', async () => {
    const result = await sampleTool.execute({}, {
        id: ID,
        actor: 'advising_student',
        conversationId: ID,
    });

    assert.equal(
        toolResultSchema.safeParse(result).success,
        true
    );
});
