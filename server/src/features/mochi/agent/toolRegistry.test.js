import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createToolRegistry } from './toolRegistry.js';
import { buildSystemPrompt } from './systemPrompt.js';
import { MOCHI_ACTORS } from '../contracts.js';
import { toolSuccess, toolFailure } from '../toolContracts.js';

const ID = '507f1f77bcf86cd799439011';
const STUDENT_ID = '507f1f77bcf86cd799439012';
const CONVERSATION_ID = '507f1f77bcf86cd799439013';
const student = { id: ID, actor: 'advising_student', studentId: STUDENT_ID, conversationId: CONVERSATION_ID };
const admin = { id: ID, actor: 'administrator', conversationId: CONVERSATION_ID };
const read = {
    name: 'get_my_schedule', description: 'Retrieve schedule.',
    allowedActors: ['normal_student', 'advising_student'], kind: 'read',
    inputSchema: z.strictObject({ day: z.enum(['Monday', 'Tuesday']) }),
    execute: async (args, context) => toolSuccess({ day: args.day, studentId: context.studentId }),
};
const adminRead = { ...read, name: 'get_academic_terms', allowedActors: ['administrator'] };
const action = {
    id: ID, type: 'SUBMIT_SLOT_CHANGE_REQUEST', title: 'Submit request',
    summary: 'Request a change.', details: [], status: 'PENDING',
    expiresAt: '2030-01-01T00:00:00Z',
};
const proposal = {
    ...read, name: 'propose_slot_change_request', kind: 'proposal',
    allowedActors: ['advising_student'],
    execute: async () => toolSuccess({}, { pendingAction: action }),
};
const call = { name: read.name, arguments: '{"day":"Monday"}' };

for (const actor of MOCHI_ACTORS) {
    test(`system prompt supports ${actor}`, () => {
        assert.ok(buildSystemPrompt({ actor }).includes(`Role: ${actor}`));
    });
}

test('system prompt rejects an unknown actor', () => {
    assert.throws(() => buildSystemPrompt({ actor: 'unknown' }));
});

test('registry filters provider definitions by actor', () => {
    const registry = createToolRegistry([read, adminRead, proposal]);
    assert.deepEqual(registry.listForActor('normal_student').map(t => t.function.name), [read.name]);
    assert.deepEqual(registry.listForActor('advising_student').map(t => t.function.name), [read.name, proposal.name]);
    assert.deepEqual(registry.listForActor('administrator').map(t => t.function.name), [adminRead.name]);
    assert.deepEqual(registry.listForActor('advisor'), []);
    assert.deepEqual(registry.listForActor('coordinator'), []);
});

test('provider definitions cannot mutate registry state', () => {
    const registry = createToolRegistry([read]);
    registry.listForActor(student.actor)[0].function.name = 'other';
    assert.equal(registry.listForActor(student.actor)[0].function.name, read.name);
});

test('registry rejects duplicate tools', () => {
    assert.throws(() => createToolRegistry([read, read]), /Duplicate/);
});

test('registry rejects invalid role lookup', () => {
    assert.throws(() => createToolRegistry([read]).listForActor('invalid'));
});

test('registry rejects unsupported proposal tools', () => {
    assert.throws(() => createToolRegistry([{ ...proposal, name: 'delete_student' }]), /Invalid proposal/);
});

test('registry rejects incorrect proposal permissions and disguised read tools', () => {
    assert.throws(() => createToolRegistry([{ ...proposal, allowedActors: ['administrator'] }]), /Invalid proposal/);
    assert.throws(() => createToolRegistry([{ ...proposal, kind: 'read' }]), /Invalid proposal/);
});

test('executes validated arguments with authenticated context', async () => {
    const result = await createToolRegistry([read]).execute(call, student);
    assert.equal(result.success, true);
    assert.deepEqual(result.data, { day: 'Monday', studentId: STUDENT_ID });
});

test('rejects unauthorized and unknown tool calls without executing', async () => {
    let calls = 0;
    const registry = createToolRegistry([{ ...read, execute: async () => { calls++; return toolSuccess({}); } }]);
    assert.equal((await registry.execute(call, admin)).error.code, 'FORBIDDEN');
    assert.equal((await registry.execute({ ...call, name: 'unknown' }, student)).error.code, 'FORBIDDEN');
    assert.equal(calls, 0);
});

test('rejects missing identity and missing student profile', async () => {
    const registry = createToolRegistry([read]);
    assert.equal((await registry.execute(call, {})).error.code, 'FORBIDDEN');
    assert.equal((await registry.execute(call, { ...student, studentId: null })).error.code, 'FORBIDDEN');
});

test('rejects malformed, non-object, invalid and spoofed arguments', async () => {
    let calls = 0;
    const registry = createToolRegistry([{ ...read, execute: async () => { calls++; return toolSuccess({}); } }]);
    for (const args of ['{', 'null', '[]', '"Monday"', '{}', '{"day":"Friday"}', '{"day":"Monday","actor":"administrator"}', '{"day":"Monday","studentId":"507f1f77bcf86cd799439099"}']) {
        assert.equal((await registry.execute({ ...call, arguments: args }, student)).error.code, 'VALIDATION_ERROR');
    }
    assert.equal(calls, 0);
});

test('rejects oversized arguments before execution', async () => {
    const registry = createToolRegistry([read], { maxArgumentBytes: 10 });
    assert.equal((await registry.execute(call, student)).error.code, 'VALIDATION_ERROR');
});

test('rejects oversized results', async () => {
    const registry = createToolRegistry([{ ...read, execute: async () => toolSuccess('x'.repeat(200)) }], { maxResultBytes: 100 });
    assert.equal((await registry.execute(call, student)).error.code, 'INTERNAL_ERROR');
});

test('sanitizes thrown tool exceptions', async () => {
    const registry = createToolRegistry([{ ...read, execute: async () => { throw new Error('secret-token'); } }]);
    const result = await registry.execute(call, student);
    assert.equal(result.error.code, 'INTERNAL_ERROR');
    assert.ok(!JSON.stringify(result).includes('secret-token'));
});

test('preserves structured domain failures', async () => {
    const registry = createToolRegistry([{ ...read, execute: async () => toolFailure('NOT_FOUND', 'No schedule found.') }]);
    assert.deepEqual(await registry.execute(call, student), toolFailure('NOT_FOUND', 'No schedule found.'));
});

test('rejects malformed and unserializable results', async () => {
    const circular = {}; circular.self = circular;
    for (const result of [{ success: true, cards: 'invalid' }, toolSuccess(circular), toolSuccess(1n)]) {
        const registry = createToolRegistry([{ ...read, execute: async () => result }]);
        assert.equal((await registry.execute(call, student)).error.code, 'INTERNAL_ERROR');
    }
});

test('read tools cannot return pending actions', async () => {
    const registry = createToolRegistry([{ ...read, execute: async () => toolSuccess({}, { pendingAction: action }) }]);
    assert.equal((await registry.execute(call, student)).error.code, 'INTERNAL_ERROR');
});

test('authorized proposal returns pending action only', async () => {
    const registry = createToolRegistry([proposal]);
    const result = await registry.execute({ ...call, name: proposal.name }, student);
    assert.equal(result.success, true);
    assert.equal(result.pendingAction.status, 'PENDING');
});

test('proposal rejects wrong action type, completed status or absent preview', async () => {
    for (const pendingAction of [{ ...action, type: 'CREATE_ACADEMIC_TERM' }, { ...action, status: 'SUCCEEDED' }, null]) {
        const registry = createToolRegistry([{ ...proposal, execute: async () => toolSuccess({}, { pendingAction }) }]);
        assert.equal((await registry.execute({ ...call, name: proposal.name }, student)).error.code, 'INTERNAL_ERROR');
    }
});

test('already cancelled execution does not invoke tool', async () => {
    let calls = 0;
    const registry = createToolRegistry([{ ...read, execute: async () => { calls++; return toolSuccess({}); } }]);
    const controller = new AbortController(); controller.abort();
    assert.equal((await registry.execute(call, student, { signal: controller.signal })).error.code, 'LLM_UNAVAILABLE');
    assert.equal(calls, 0);
});

test('rejects results returned after cancellation', async () => {
    const controller = new AbortController();
    const registry = createToolRegistry([{ ...read, execute: async (_args, _context, { signal }) => {
        assert.equal(signal, controller.signal);
        controller.abort();
        return toolSuccess({});
    } }]);
    assert.equal((await registry.execute(call, student, { signal: controller.signal })).error.code, 'LLM_UNAVAILABLE');
});
