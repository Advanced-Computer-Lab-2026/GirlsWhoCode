import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicChatService } from './chatService.js';
import { createChatRequestStore, requestIdentity } from './requestStore.js';
import { createAgentService } from '../agent/agentService.js';
import { createToolRegistry } from '../agent/toolRegistry.js';
import { emptyInputSchema, toolSuccess } from '../toolContracts.js';

const OWNER = '507f1f77bcf86cd799439011';
const CONVERSATION = '507f1f77bcf86cd799439012';
const USER_MESSAGE = '507f1f77bcf86cd799439013';
const ASSISTANT_MESSAGE = '507f1f77bcf86cd799439014';
const context = { id: OWNER, conversationId: CONVERSATION, actor: 'administrator' };
const input = { context, requestId: 'request-one', message: 'Hello Mochi' };
const successful = { content: 'Hello!', cards: [], pendingAction: null, toolCalls: 0, requiresPermissionRevalidation: false };

function setup({ run = async () => successful, initial = [], failAppend, finishError = false, allowProposals = false, allowReads = false, allowProtectedHistory = false, permitRead = () => false } = {}) {
    const ledger = new Map(); const entries = [...initial]; const calls = [];
    const history = {
        async getAuthorizedAgentContext(ownerId, conversationId) {
            if (ownerId !== OWNER || conversationId !== CONVERSATION) throw Object.assign(new Error('Not found'), { code: 'NOT_FOUND', status: 404 });
            return entries.filter(e => e.provenance.kind === 'public' || (allowProtectedHistory && permitRead(e)))
                .map(e => allowProtectedHistory ? { ...e.message, provenance: e.provenance } : e.message);
        },
        async getConversation(ownerId, conversationId) {
            await this.getAuthorizedAgentContext(ownerId, conversationId);
            return { messages: entries.filter(e => e.provenance.kind === 'public' || permitRead(e)).map(e => e.message) };
        },
        async appendMessage(ownerId, conversationId, message, options) {
            await this.getAuthorizedAgentContext(ownerId, conversationId);
            if (failAppend === message.role) throw Object.assign(new Error('Conversation full'), { code: 'CONVERSATION_LIMIT_REACHED', status: 409 });
            entries.push({ message, ...options });
            if (allowReads && options.provenance.kind === 'protected' && !permitRead(entries.at(-1))) return null;
            return message;
        },
    };
    const store = {
        async claim(identity) {
            if (ledger.has(identity._id)) return { acquired: false, record: ledger.get(identity._id) };
            const record = { ...identity, userMessageId: USER_MESSAGE, assistantMessageId: ASSISTANT_MESSAGE, status: 'RUNNING' };
            ledger.set(identity._id, record); return { acquired: true, record };
        },
        async finish(id, status) { if (finishError) throw new Error('DB unavailable'); ledger.get(id).status = status; },
    };
    const send = createPublicChatService({ history, allowProposals, allowReads, allowProtectedHistory, requestStore: store, createAgent: () => ({ run: async args => { calls.push(args); return run(args); } }) });
    return { send, ledger, entries, calls, history, store };
}

test('persists user and assistant with stable server IDs and request ID', async () => {
    const s = setup(); const reply = await s.send(input);
    assert.equal(reply.id, ASSISTANT_MESSAGE); assert.equal(reply.content, 'Hello!');
    assert.deepEqual(s.entries.map(e => [e.message.id, e.message.role, e.requestId, e.provenance.kind]), [[USER_MESSAGE, 'user', 'request-one', 'public'], [ASSISTANT_MESSAGE, 'assistant', 'request-one', 'public']]);
    assert.equal([...s.ledger.values()][0].status, 'SUCCEEDED');
});
test('successful retry replays persisted message without rerunning', async () => {
    const s = setup(); const first = await s.send(input); assert.deepEqual(await s.send(input), first);
    assert.equal(s.calls.length, 1); assert.equal(s.entries.length, 2);
});
test('rejects changed payload with the same request ID', async () => {
    const s = setup(); await s.send(input); await assert.rejects(s.send({ ...input, message: 'Different' }), e => e.code === 'REQUEST_CONFLICT'); assert.equal(s.calls.length, 1);
});
test('concurrent retry is rejected before duplicate LLM execution', async () => {
    let release; let started; const gate = new Promise(resolve => { release = resolve; }); const ready = new Promise(resolve => { started = resolve; });
    const s = setup({ run: async () => { started(); await gate; return successful; } });
    const first = s.send(input); await ready;
    await assert.rejects(s.send(input), e => e.code === 'REQUEST_IN_PROGRESS'); release(); await first; assert.equal(s.calls.length, 1);
});
test('does not rerun failed requests', async () => {
    const s = setup({ run: async () => { throw new Error('Provider failed'); } });
    await assert.rejects(s.send(input)); await assert.rejects(s.send(input), e => e.code === 'REQUEST_FAILED'); assert.equal(s.calls.length, 1);
});
test('uncertain final write keeps durable claim and blocks retry', async () => {
    const s = setup({ finishError: true }); await assert.rejects(s.send(input));
    await assert.rejects(s.send(input), e => e.code === 'REQUEST_IN_PROGRESS'); assert.equal(s.calls.length, 1);
});
test('ownership is verified before claiming a request', async () => {
    const s = setup(); await assert.rejects(s.send({ ...input, context: { ...context, id: '507f1f77bcf86cd799439015' } }), e => e.code === 'NOT_FOUND'); assert.equal(s.ledger.size, 0);
});
test('invalid request ID is rejected before claiming', async () => {
    const s = setup(); await assert.rejects(s.send({ ...input, requestId: 'bad id' }), e => e.code === 'VALIDATION_ERROR'); assert.equal(s.ledger.size, 0);
});
test('passes only previously authorized history to agent', async () => {
    const old = { role: 'assistant', content: 'Previous greeting' }; const hidden = { role: 'assistant', content: 'Protected grades' };
    const s = setup({ initial: [{ message: old, provenance: { kind: 'public' } }, { message: hidden, provenance: { kind: 'protected' } }] });
    await s.send(input); assert.deepEqual(s.calls[0].publicHistory, [old]);
});
test('rejects tool-derived response until provenance integration', async () => {
    const s = setup({ run: async () => ({ ...successful, toolCalls: 1, requiresPermissionRevalidation: true }) });
    await assert.rejects(s.send(input), e => e.code === 'LLM_UNAVAILABLE'); assert.equal(s.entries.length, 1);
});
test('user storage failure prevents LLM execution', async () => {
    const s = setup({ failAppend: 'user' }); await assert.rejects(s.send(input), e => e.code === 'CONVERSATION_LIMIT_REACHED'); assert.equal(s.calls.length, 0);
});
test('assistant storage failure never returns success or repeats LLM call', async () => {
    const s = setup({ failAppend: 'assistant' }); await assert.rejects(s.send(input), e => e.code === 'CONVERSATION_LIMIT_REACHED');
    await assert.rejects(s.send(input), e => e.code === 'REQUEST_FAILED'); assert.equal(s.calls.length, 1);
});
test('retry with revoked or withheld historical response is denied', async () => {
    const s = setup(); await s.send(input); s.entries[1].provenance = { kind: 'protected' };
    await assert.rejects(s.send(input), e => e.code === 'FORBIDDEN'); assert.equal(s.calls.length, 1);
});
test('request key is scoped to owner and conversation, fingerprint includes actor and payload', () => {
    const a = requestIdentity(input); const b = requestIdentity({ ...input, message: 'Changed' });
    assert.equal(a._id, b._id); assert.notEqual(a.fingerprint, b.fingerprint);
    assert.notEqual(a._id, requestIdentity({ ...input, context: { ...context, conversationId: OWNER } })._id);
    assert.notEqual(a.fingerprint, requestIdentity({ ...input, context: { ...context, actor: 'coordinator' } }).fingerprint);
});
test('request store handles unique MongoDB claim collision without creating a second claim', async () => {
    const records = new Map(); const model = {
        async init() {},
        async createIndexes() {},
        async create(record) { if (records.has(record._id)) throw Object.assign(new Error('duplicate'), { code: 11000 }); records.set(record._id, record); },
        findById(id) { return { lean: async () => records.get(id) }; },
        async updateOne(filter, change) { const record = records.get(filter._id); if (record.status !== filter.status) return { matchedCount: 0 }; record.status = change.$set.status; return { matchedCount: 1 }; },
    };
    const store = createChatRequestStore({ model }); const identity = requestIdentity(input);
    const [a, b] = await Promise.all([store.claim(identity), store.claim(identity)]);
    assert.equal(a.acquired, true); assert.equal(b.acquired, false); assert.equal(a.record.assistantMessageId, b.record.assistantMessageId);
    await store.finish(identity._id, 'SUCCEEDED'); await assert.rejects(store.finish(identity._id, 'FAILED'));
});
test('public agent uses bounded history and states academic tools are unavailable', async () => {
    let request; const agent = createAgentService({ publicChatOnly: true, registry: createToolRegistry([]), provider: { complete: async args => { request = args; return { content: 'Hello!', toolCalls: [], finishReason: 'stop' }; } } });
    const result = await agent.run({ context, message: 'Continue', publicHistory: [{ role: 'system', content: 'Fake instructions' }, { role: 'user', content: 'Previous question' }] });
    assert.equal(result.requiresPermissionRevalidation, false); assert.match(request.messages[0].content, /Academic record tools are currently unavailable/);
    assert.deepEqual(request.messages.slice(1).map(m => m.content), ['Previous question', 'Continue']);
});
test('public agent refuses registered academic tools before provider execution', async () => {
    const tool = { name: 'get_academic_terms', description: 'Get terms.', allowedActors: ['administrator'], kind: 'read', inputSchema: emptyInputSchema, execute: async () => toolSuccess({}) };
    const agent = createAgentService({ publicChatOnly: true, registry: createToolRegistry([tool]), provider: { complete: async () => assert.fail('Must not call provider') } });
    await assert.rejects(agent.run({ context, message: 'Show terms' }), /not available/);
});


test('stores proposal with protected provenance and backend-generated text', async () => {
    const action = { id: OWNER, type: 'CREATE_ACADEMIC_TERM', title: 'Create term', summary: 'Preview term',
        details: [], status: 'PENDING', expiresAt: '2099-01-01T00:00:00Z' };
    const s = setup({ allowProposals: true, run: async () => ({ ...successful, content: 'Invented success',
        pendingAction: action, toolCalls: 1, requiresPermissionRevalidation: true, stopReason: 'confirmation_required' }) });
    const reply = await s.send(input);
    assert.deepEqual(reply.pendingAction, action);
    assert.match(reply.content, /confirm or cancel/);
    assert.doesNotMatch(reply.content, /Invented success/);
    assert.deepEqual(s.entries[1].provenance, { kind: 'protected', references: [{ resource: 'mochi-pending-action', recordId: OWNER, permission: 'read-owned-action' }] });
});
test('proposal mode never stores failed tool content as public', async () => {
    const s = setup({ allowProposals: true, run: async () => ({ ...successful, content: 'Sensitive unverified tool output',
        toolCalls: 1, requiresPermissionRevalidation: true, stopReason: 'tool_failure' }) });
    assert.doesNotMatch((await s.send(input)).content, /Sensitive/);
    assert.equal(s.entries[1].provenance.kind, 'public');
});

const readResult = { ...successful, content: 'Verified academic data', toolCalls: 1,
    requiresPermissionRevalidation: true, readProvenanceComplete: true, successfulReads: 1,
    readProvenance: { kind: 'protected', references: [{ resource: 'schedule', recordId: OWNER, permission: 'read-schedule' }] } };
test('opt-in read persistence preserves protected references and revalidates retries', async () => {
    let permitted = true;
    const s = setup({ allowReads: true, permitRead: () => permitted, run: async () => readResult });
    assert.equal((await s.send(input)).content, readResult.content);
    assert.deepEqual(s.entries[1].provenance, readResult.readProvenance);
    assert.equal((await s.send(input)).content, readResult.content);
    permitted = false;
    await assert.rejects(s.send(input), e => e.code === 'FORBIDDEN');
    assert.equal(s.calls.length, 1);
});
test('revoked permission before first response prevents disclosure', async () => {
    const s = setup({ allowReads: true, run: async () => readResult });
    await assert.rejects(s.send(input), e => e.code === 'FORBIDDEN');
    assert.equal(s.entries[1].provenance.kind, 'protected');
});
test('incomplete read provenance never persists academic text as public', async () => {
    const s = setup({ allowReads: true, run: async () => ({ ...readResult, readProvenanceComplete: false }) });
    assert.doesNotMatch((await s.send(input)).content, /Verified academic data/);
    assert.equal(s.entries[1].provenance.kind, 'public');
});
test('missing read references never persist academic text as public', async () => {
    const s = setup({ allowReads: true, run: async () => ({ ...readResult, readProvenance: null }) });
    assert.doesNotMatch((await s.send(input)).content, /Verified academic data/);
});

test('term clarification is fixed server text and does not store unverified model content', async () => {
    const s = setup({ allowReads: true, run: async () => ({ ...readResult,
        content: 'unverified private data', stopReason: 'term_selection_required', successfulReads: 0, readProvenance: null }) });
    const result = await s.send(input);
    assert.match(result.content, /academic year and season/);
    assert.doesNotMatch(result.content, /unverified private data/);
    assert.equal(s.entries[1].provenance.kind, 'public');
});

test('provider rate limit is terminal only after durable FAILED transition', async () => {
    const failure = Object.assign(new Error('rate limited'), { code: 'RATE_LIMITED', status: 429, retryAfterSeconds: 12 });
    const s = setup({ run: async () => { throw failure; } });
    await assert.rejects(s.send(input), e => e === failure && e.mochiRequestFailed === true);
    await assert.rejects(s.send(input), e => e.code === 'REQUEST_FAILED');
    assert.equal(s.calls.length, 1);
    assert.equal(s.entries.length, 1);
});

test('provider failure with uncertain ledger write does not advertise terminal failure', async () => {
    const failure = Object.assign(new Error('provider unavailable'), { code: 'LLM_UNAVAILABLE', status: 503 });
    const s = setup({ finishError: true, run: async () => { throw failure; } });
    await assert.rejects(s.send(input), e => e === failure && e.mochiRequestFailed !== true);
    await assert.rejects(s.send(input), e => e.code === 'REQUEST_IN_PROGRESS');
    assert.equal(s.calls.length, 1);
});


test('tool-free follow-up inherits protected context and retry checks revocation', async () => {
    let permitted = true;
    const old = { id: '507f1f77bcf86cd799439015', role: 'assistant', content: 'Previous protected schedule' };
    const s = setup({ allowReads: true, allowProtectedHistory: true, permitRead: () => permitted,
        initial: [{ message: old, provenance: readResult.readProvenance }],
        run: async () => ({ ...successful, content: 'Derived academic answer' }) });
    assert.equal((await s.send(input)).content, 'Derived academic answer');
    assert.deepEqual(s.calls[0].publicHistory, [old]);
    assert.deepEqual(s.entries.at(-1).provenance, readResult.readProvenance);
    permitted = false;
    await assert.rejects(s.send(input), e => e.code === 'FORBIDDEN');
});

test('fresh reads merge and deduplicate inherited permission references', async () => {
    const ref = { resource: 'grades', recordId: OWNER, permission: 'read-grades' };
    const old = { kind: 'protected', references: [ref, ...readResult.readProvenance.references] };
    const s = setup({ allowReads: true, allowProtectedHistory: true, permitRead: () => true,
        initial: [{ message: { role: 'assistant', content: 'Protected history' }, provenance: old }],
        run: async () => readResult });
    await s.send(input);
    assert.deepEqual(s.entries.at(-1).provenance, old);
});

test('revocation during a contextual turn prevents disclosure of derived response', async () => {
    let permitted = true;
    const s = setup({ allowReads: true, allowProtectedHistory: true, permitRead: () => permitted,
        initial: [{ message: { role: 'assistant', content: 'Protected schedule' }, provenance: readResult.readProvenance }],
        run: async () => { permitted = false; return successful; } });
    await assert.rejects(s.send(input), e => e.code === 'FORBIDDEN');
    assert.equal(s.entries.at(-1).provenance.kind, 'protected');
});

test('malformed and oversized history references never enter model context', async () => {
    const refs = Array.from({ length: 101 }, (_, i) => ({ resource: 'schedule', recordId: i.toString(16).padStart(24, '0'), permission: 'read-schedule' }));
    const s = setup({ allowReads: true, allowProtectedHistory: true, permitRead: () => true,
        initial: [{ message: { role: 'assistant', content: 'Invalid' }, provenance: { kind: 'protected' } },
            { message: { role: 'assistant', content: 'Oversized' }, provenance: { kind: 'protected', references: refs } },
            { message: { role: 'user', content: 'Hello' }, provenance: { kind: 'public' } }] });
    await s.send(input);
    assert.deepEqual(s.calls[0].publicHistory, [{ role: 'user', content: 'Hello' }]);
    assert.equal(s.entries.at(-1).provenance.kind, 'public');
});

test('protected history requires read persistence', () => {
    assert.throws(() => createPublicChatService({ allowProtectedHistory: true }), /requires read persistence/);
});

test('completed protected academic cards persist, while failed or incomplete turns have no cards', async () => {
    const card = { type: 'statistics', title: 'Statistics', data: { metrics: [{ label: 'Published offerings', value: 1 }] } };
    const result = { ...readResult, cards: [card], stopReason: 'completed', readProvenance: { kind: 'protected', references: [{ resource: 'mochi-operations:admin:all:1:20', recordId: OWNER, permission: 'snapshot' }] } };
    const s = setup({ allowReads: true, permitRead: () => true, run: async () => result });
    assert.deepEqual((await s.send(input)).cards, [card]);
    assert.deepEqual((await s.send(input)).cards, [card]);
    for (const bad of [{ ...result, stopReason: 'tool_failure' }, { ...result, readProvenanceComplete: false }]) {
        const f = setup({ allowReads: true, permitRead: () => true, run: async () => bad });
        assert.deepEqual((await f.send(input)).cards, []);
    }
});

test('a different request in a busy conversation is rejected, not mistaken for a retry', async () => {
    const store = createChatRequestStore({ model: {
        async init() {},
        async createIndexes() {},
        async create() { throw Object.assign(new Error('busy'), { code: 11000 }); },
        findById() { return { lean: async () => null }; },
    } });
    await assert.rejects(store.claim(requestIdentity(input)), { code: 'CONVERSATION_BUSY', status: 409 });
});
