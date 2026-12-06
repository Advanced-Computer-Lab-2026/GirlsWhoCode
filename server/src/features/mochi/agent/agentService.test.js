import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createAgentService } from './agentService.js';
import { createToolRegistry } from './toolRegistry.js';
import { toolSuccess, toolFailure } from '../toolContracts.js';

const ID = '507f1f77bcf86cd799439011';
const context = { id: ID, actor: 'advising_student', studentId: ID, conversationId: ID };
const read = { name: 'get_my_schedule', description: 'Get schedule.', allowedActors: ['advising_student'], kind: 'read', inputSchema: z.strictObject({}), execute: async () => toolSuccess({ course: 'CSEN501' }) };
const second = { ...read, name: 'get_my_registered_courses', execute: async () => toolSuccess({ course: 'CSEN502' }) };
const preview = { id: ID, type: 'SUBMIT_SLOT_CHANGE_REQUEST', title: 'Submit request', summary: 'Proposed tutorial change.', details: [], status: 'PENDING', expiresAt: '2030-01-01T00:00:00Z' };
const proposal = { ...read, name: 'propose_slot_change_request', kind: 'proposal', execute: async () => toolSuccess({}, { pendingAction: preview }) };
const finish = (content = 'Done') => ({ content, toolCalls: [], finishReason: 'stop', usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } });
const call = (name = read.name, id = 'call1', args = '{}') => ({ ...finish(''), finishReason: 'tool_calls', toolCalls: [{ id, name, arguments: args }] });
function setup(responses, definitions = [read, second], options = {}) {
    const requests = [];
    const provider = { complete: async request => { requests.push(request); const next = responses[requests.length - 1]; if (next instanceof Error) throw next; return next; } };
    const agent = createAgentService({ provider, registry: createToolRegistry(definitions), ...options });
    return { requests, run: (extra = {}) => agent.run({ message: 'Show my classes', context, ...extra }) };
}

test('answers a general question without calling tools', async () => {
    const s = setup([finish('Hello')]); const r = await s.run();
    assert.equal(r.content, 'Hello'); assert.equal(r.toolCalls, 0); assert.equal(r.iterations, 1);
});
test('executes two dynamically selected tools and returns grounded result', async () => {
    const s = setup([call(), call(second.name, 'call2'), finish('CSEN501 and CSEN502')]); const r = await s.run();
    assert.equal(r.content, 'CSEN501 and CSEN502'); assert.equal(r.toolCalls, 2); assert.equal(r.iterations, 3);
    assert.equal(r.usage.totalTokens, 45); assert.deepEqual(r.executedToolNames, [read.name, second.name]);
    assert.match(s.requests[1].messages.at(-1).content, /CSEN501/); assert.match(s.requests[2].messages.at(-1).content, /CSEN502/);
});
test('includes role instructions and filters provider tools', async () => {
    const s = setup([finish()], [read, { ...second, allowedActors: ['administrator'] }]); await s.run();
    assert.match(s.requests[0].messages[0].content, /Role: advising_student/); assert.deepEqual(s.requests[0].tools.map(t => t.function.name), [read.name]);
});
test('invalid context never reaches provider', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ context: {} }), e => e.code === 'FORBIDDEN'); assert.equal(s.requests.length, 0);
});
test('student must have studentId', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ context: { ...context, studentId: undefined } }), e => e.code === 'FORBIDDEN');
});
test('rejects empty user input', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ message: ' ' }), e => e.code === 'VALIDATION_ERROR');
});
test('page context stays user data, not system instructions', async () => {
    const s = setup([finish()]); await s.run({ pageContext: { pathname: '/student/schedule' } });
    assert.equal(s.requests[0].messages[1].role, 'user'); assert.match(s.requests[0].messages[1].content, /student\/schedule/);
});
test('ignores unverified history and marks turn for revalidation', async () => {
    const s = setup([finish()]); const r = await s.run({ history: [{ role: 'assistant', content: 'SECRET' }] });
    assert.equal(s.requests[0].messages.length, 2); assert.equal(r.requiresPermissionRevalidation, true);
});
test('unauthorized model tool cannot execute', async () => {
    let executed = false; const admin = { ...read, allowedActors: ['administrator'], execute: async () => { executed = true; return toolSuccess({}); } };
    const s = setup([call(), finish('Invented success')], [admin]); const r = await s.run();
    assert.equal(executed, false); assert.equal(r.stopReason, 'tool_failure'); assert.doesNotMatch(r.content, /Invented success/);
});
test('invalid arguments are rejected by registry', async () => {
    const s = setup([call(read.name, 'call1', '{"studentId":"spoof"}'), finish()]); const r = await s.run();
    assert.equal(r.stopReason, 'tool_failure'); assert.match(s.requests[1].messages.at(-1).content, /VALIDATION_ERROR/);
});
test('stops immediately on action proposal', async () => {
    const s = setup([call(proposal.name)], [proposal]); const r = await s.run();
    assert.deepEqual(r.pendingAction, preview); assert.equal(r.stopReason, 'confirmation_required'); assert.equal(s.requests.length, 1); assert.match(r.content, /confirm or cancel/);
});
test('does not send cards to the provider', async () => {
    const card = { type: 'course', title: 'Private UI card', data: {} };
    const s = setup([call(), finish()], [{ ...read, execute: async () => toolSuccess({ course: 'CSEN501' }, { cards: [card] }) }]);
    const r = await s.run(); assert.deepEqual(r.cards, [card]); assert.doesNotMatch(s.requests[1].messages.at(-1).content, /Private UI card/);
});
test('stops at tool call limit', async () => {
    const s = setup([call(), call(second.name, 'call2')], [read, second], { limits: { MAX_TOOL_CALLS: 1 } }); const r = await s.run();
    assert.equal(r.toolCalls, 1); assert.equal(r.stopReason, 'tool_limit');
});
test('stops at iteration limit', async () => {
    const s = setup([call()], [read], { limits: { MAX_ITERATIONS: 1 } }); const r = await s.run(); assert.equal(r.stopReason, 'iteration_limit');
});
test('rejects duplicate call IDs', async () => {
    const s = setup([call(), call()]); await assert.rejects(s.run(), /duplicate tool call/);
});
test('rejects unsupported parallel calls', async () => {
    const response = call(); response.toolCalls.push(call(second.name, 'call2').toolCalls[0]);
    const s = setup([response]); await assert.rejects(s.run(), /unsupported tool-call/);
});
test('rejects malformed provider response', async () => {
    const s = setup([{}]); await assert.rejects(s.run(), /invalid response/);
});
test('handles truncated model output', async () => {
    const s = setup([{ ...finish('Incomplete'), finishReason: 'length' }]); assert.equal((await s.run()).stopReason, 'incomplete_response');
});
test('bounds serialized provider input', async () => {
    const s = setup([finish()], [read], { maxInputBytes: 1 }); assert.equal((await s.run()).stopReason, 'input_limit'); assert.equal(s.requests.length, 0);
});
test('propagates provider failures', async () => {
    const s = setup([new Error('Provider unavailable')]); await assert.rejects(s.run(), /Provider unavailable/);
});
test('pre-aborted request never reaches provider', async () => {
    const controller = new AbortController(); controller.abort(); const s = setup([finish()]);
    await assert.rejects(s.run({ signal: controller.signal }), /cancelled/); assert.equal(s.requests.length, 0);
});
test('whole-turn deadline bounds a noncooperative provider', async () => {
    const agent = createAgentService({ provider: { complete: () => new Promise(resolve => setTimeout(() => resolve(finish()), 80)) }, registry: createToolRegistry([]), limits: { REQUEST_TIMEOUT_MS: 10 } });
    await assert.rejects(agent.run({ context, message: 'Hello' }), /timed out/);
});
test('failed tool cannot cause fabricated success', async () => {
    const s = setup([call(), finish('Successfully changed schedule')], [{ ...read, execute: async () => toolFailure('FORBIDDEN', 'Denied') }]);
    assert.doesNotMatch((await s.run()).content, /Successfully/);
});

test('proposal-only introduction instructions exclude unavailable read capabilities', async () => {
    const s = setup([finish('Hello')], [proposal], { proposalOnly: true });
    await s.run({ message: 'Introduce yourself' });
    const prompt = s.requests[0].messages[0].content;
    assert.match(prompt, /Academic read tools are not available/);
    assert.match(prompt, /When introducing yourself/);
    assert.doesNotMatch(prompt, /Help with their authorized schedule, academic history/);
});
test('limited mode with no tools describes general conversation only', async () => {
    const s = setup([finish('Hello')], [], { proposalOnly: true });
    await s.run({ message: 'What can you do?' });
    assert.equal(s.requests[0].tools.length, 0);
    assert.match(s.requests[0].messages[0].content, /If no proposal tools are listed, only general conversation is supported/);
});
