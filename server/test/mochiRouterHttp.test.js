import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { createActionHttpHandlers } from '../src/features/mochi/actions/router.js';
import { createMochiRouter } from '../src/features/mochi/router.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { User } from '../src/models/User.js';

const owner = '100000000000000000000001';
const stranger = '100000000000000000000002';
const advisorId = '100000000000000000000004';
const inactive = '100000000000000000000003';
const conversationId = '200000000000000000000001';
const messageId = '300000000000000000000001';
const collection = '/api/mochi/conversations';
const path = `${collection}/${conversationId}/messages`;
const input = { requestId: 'test-request-1', message: 'Hello Mochi' };
const date = '2026-12-06T12:00:00.000Z';
const assistant = { id: messageId, role: 'assistant', content: 'Hello', cards: [], pendingAction: null, createdAt: date };
const summary = { id: conversationId, title: 'New conversation', createdAt: date, updatedAt: date };

async function setup(t, { sendMessage, actionHandlers } = {}) {
    const calls = [];
    t.mock.method(User, 'findById', id => ({ select: () => ({ lean: async () => ({
        _id: id, role: id === advisorId ? 'ADVISOR' : 'ADMINISTRATOR', advisorMembership: { isActive: true }, accountStatus: id === inactive ? 'INACTIVE' : 'ACTIVE',
    }) }) }));
    const history = {
        async getAuthorizedAgentContext(id, conversation) {
            if (id !== owner || conversation !== conversationId) {
                throw Object.assign(new Error('Conversation not found.'), { status: 404, code: 'NOT_FOUND' });
            }
            return [{ role: 'assistant', content: 'Never forward this historical content in this patch.' }];
        },
        async listConversations(id) {
            return { conversations: id === owner ? [summary] : [], nextCursor: null };
        },
    };
    const app = express();
    app.use(express.json());
    app.use(session({ secret: 'isolated-mochi-router-test-session', resave: false, saveUninitialized: false }));
    app.post('/test/session/:id', (req, res, next) => {
        req.session.userId = req.params.id;
        issueCsrfToken(req, res, next);
    });
    const options = { history };
    if (actionHandlers) options.actionHandlers = actionHandlers;
    if (sendMessage) options.sendMessage = async args => { calls.push(args); return sendMessage(args); };
    app.use('/api/mochi', createMochiRouter(options));
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    async function signIn(id) {
        const response = await fetch(`${origin}/test/session/${id}`, { method: 'POST' });
        return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
    }
    async function request({ auth, body = input, url = path, token = auth?.token, method = 'POST' } = {}) {
        const headers = { Origin: origin };
        if (auth) headers.cookie = auth.cookie;
        if (token) headers['X-CSRF-Token'] = token;
        if (method === 'POST') headers['Content-Type'] = 'application/json';
        const response = await fetch(origin + url, { method, headers, body: method === 'POST' ? JSON.stringify(body) : undefined });
        return { status: response.status, body: await response.json() };
    }
    return { signIn, request, calls };
}

test('Mochi router mounts history at the agreed production path', async t => {
    const s = await setup(t);
    const auth = await s.signIn(owner);
    assert.deepEqual(await s.request({ auth, url: collection, method: 'GET' }), {
        status: 200, body: { data: { conversations: [summary] } },
    });
});

test('chat requires an active session and CSRF token', async t => {
    const s = await setup(t, { sendMessage: async () => assistant });
    assert.equal((await s.request()).status, 401);
    assert.equal((await s.request({ auth: await s.signIn(inactive) })).status, 401);
    const auth = await s.signIn(owner);
    assert.equal((await s.request({ auth, token: null })).status, 403);
    assert.equal(s.calls.length, 0);
});

test('chat rejects invalid input and spoofed identity before dispatch', async t => {
    const s = await setup(t, { sendMessage: async () => assistant });
    const auth = await s.signIn(owner);
    for (const body of [ { message: 'Hi' }, { ...input, requestId: 'bad id' }, { ...input, actor: 'administrator' }, { ...input, ownerId: stranger }, { ...input, message: ' ' } ]) {
        assert.equal((await s.request({ auth, body })).status, 400);
    }
    assert.equal((await s.request({ auth, url: `${collection}/bad/messages` })).status, 400);
    assert.equal(s.calls.length, 0);
});

test('chat denies another owner before dispatch', async t => {
    const s = await setup(t, { sendMessage: async () => assistant });
    const auth = await s.signIn(stranger);
    assert.equal((await s.request({ auth })).status, 404);
    assert.equal(s.calls.length, 0);
});

test('chat dispatches validated input and server identity only', async t => {
    const s = await setup(t, { sendMessage: async () => assistant });
    const auth = await s.signIn(owner);
    const response = await s.request({ auth, body: { ...input, message: '  Hello Mochi  ' } });
    assert.deepEqual(response, { status: 200, body: { data: { conversationId, message: assistant } } });
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].context.id, owner);
    assert.equal(s.calls[0].context.actor, 'administrator');
    assert.equal(s.calls[0].context.conversationId, conversationId);
    assert.equal(s.calls[0].requestId, input.requestId);
    assert.equal(s.calls[0].message, input.message);
    assert.equal(Object.hasOwn(s.calls[0], 'history'), false);
});

test('unwired production chat fails closed rather than returning fake results', async t => {
    const s = await setup(t);
    const auth = await s.signIn(owner);
    const response = await s.request({ auth });
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, 'LLM_UNAVAILABLE');
});

test('chat rejects malformed or non-assistant service results', async t => {
    const s = await setup(t, { sendMessage: async () => ({ ...assistant, role: 'user' }) });
    const auth = await s.signIn(owner);
    const response = await s.request({ auth });
    assert.equal(response.status, 500);
    assert.equal(response.body.error.code, 'INTERNAL_ERROR');
});

const actionId = '400000000000000000000001';
const actionPath = `/api/mochi/actions/${actionId}`;
const actionPreview = { id: actionId, type: 'CREATE_ACADEMIC_TERM', title: 'Create term',
    summary: 'Create academic term.', details: [], status: 'SUCCEEDED', expiresAt: date };

function fakeActions() {
    const calls = [];
    return { calls, handlers: {
        async confirm(input) { calls.push(input); return actionPreview; },
        async cancel(input) { calls.push(input); return { ...actionPreview, status: 'CANCELLED' }; },
    } };
}

test('action routes require active authentication and CSRF', async t => {
    const a = fakeActions();
    const s = await setup(t, { actionHandlers: a.handlers });
    for (const operation of ['confirm', 'cancel']) {
        const url = `${actionPath}/${operation}`;
        assert.equal((await s.request({ url, body: {} })).status, 401);
        assert.equal((await s.request({ url, body: {}, auth: await s.signIn(inactive) })).status, 401);
        assert.equal((await s.request({ url, body: {}, auth: await s.signIn(owner), token: null })).status, 403);
    }
    assert.equal(a.calls.length, 0);
});

test('action routes reject unsupported stakeholder roles', async t => {
    const a = fakeActions();
    const s = await setup(t, { actionHandlers: a.handlers });
    const auth = await s.signIn(advisorId);
    assert.equal((await s.request({ auth, url: `${actionPath}/confirm`, body: {} })).status, 403);
    assert.equal(a.calls.length, 0);
});

test('action routes reject replacement arguments and invalid IDs', async t => {
    const a = fakeActions();
    const s = await setup(t, { actionHandlers: a.handlers });
    const auth = await s.signIn(owner);
    for (const body of [{ actor: 'administrator' }, { conversationId }, { args: {} }]) {
        assert.equal((await s.request({ auth, url: `${actionPath}/confirm`, body })).status, 400);
    }
    assert.equal((await s.request({ auth, url: '/api/mochi/actions/invalid/cancel', body: {} })).status, 400);
    assert.equal(a.calls.length, 0);
});

test('action routes return authoritative confirmation and cancellation status', async t => {
    const a = fakeActions();
    const s = await setup(t, { actionHandlers: a.handlers });
    const auth = await s.signIn(owner);
    const confirmed = await s.request({ auth, url: `${actionPath}/confirm`, body: {} });
    assert.deepEqual(confirmed, { status: 200, body: { data: { action: actionPreview } } });
    const cancelled = await s.request({ auth, url: `${actionPath}/cancel`, body: {} });
    assert.equal(cancelled.body.data.action.status, 'CANCELLED');
    assert.equal(a.calls[0].user.id, owner);
    assert.equal(a.calls[0].actionId, actionId);
});

test('action dispatch scopes lookup to current identity and resolves conversation server-side', async () => {
    const calls = [];
    const user = { id: owner, actor: 'administrator', studentId: null };
    const handlers = createActionHttpHandlers({
        store: { async findOwned(scope) {
            calls.push(scope);
            return scope.ownerId === owner ? { conversationId } : null;
        } },
        service: { async confirm(input) { calls.push(input); return actionPreview; } },
    });
    assert.deepEqual(await handlers.confirm({ user, actionId }), actionPreview);
    assert.deepEqual(calls[0], { _id: actionId, ownerId: owner, actor: 'administrator', studentId: null });
    assert.equal(calls[1].context.conversationId, conversationId);
    await assert.rejects(handlers.confirm({ user: { ...user, id: stranger }, actionId }), e => e.status === 404);
    assert.equal(calls.length, 3);
});

test('action confirmation fails closed without an execution adapter', async () => {
    const handlers = createActionHttpHandlers({
        history: { async getAuthorizedAgentContext() { return []; } },
        store: { async findOwned() { return { conversationId }; } },
    });
    await assert.rejects(handlers.confirm({ user: { id: owner, actor: 'administrator' }, actionId }), e => e.status === 503);
});

test('action routes reject malformed or mismatched action responses', async t => {
    const s = await setup(t, { actionHandlers: { confirm: async () => ({ ...actionPreview, id: stranger }) } });
    const auth = await s.signIn(owner);
    assert.equal((await s.request({ auth, url: `${actionPath}/confirm`, body: {} })).status, 500);
});

test('terminal provider rate limit returns safe retry metadata', async t => {
    const s = await setup(t, { sendMessage: async () => { throw Object.assign(new Error('private details'), {
        status: 429, code: 'RATE_LIMITED', mochiRequestFailed: true, retryAfterSeconds: 12,
    }); } });
    const result = await s.request({ auth: await s.signIn(owner) });
    assert.equal(result.status, 429);
    assert.deepEqual(result.body.error, { code: 'RATE_LIMITED', message: 'Mochi has reached its API usage limit.', requestState: 'FAILED', retryAfterSeconds: 12 });
});

test('uncertain provider failure does not advertise terminal request status', async t => {
    const s = await setup(t, { sendMessage: async () => { throw Object.assign(new Error('unavailable'), {
        status: 503, code: 'LLM_UNAVAILABLE',
    }); } });
    const result = await s.request({ auth: await s.signIn(owner) });
    assert.equal(result.status, 503);
    assert.equal(result.body.error.requestState, undefined);
});


test('authenticated denied roles and cross-owner action attempts are independently audited', async t => {
    const events = []; let executions = 0;
    const handlers = createActionHttpHandlers({
        store: { async findOwned() { return null; } },
        service: { async confirm() { executions++; return actionPreview; } },
        recordAttempt: async entry => events.push(entry),
    });
    const s = await setup(t, { actionHandlers: handlers });
    assert.equal((await s.request({ auth: await s.signIn(advisorId), url: `${actionPath}/confirm`, body: {} })).status, 403);
    assert.equal((await s.request({ auth: await s.signIn(stranger), url: `${actionPath}/confirm`, body: {} })).status, 404);
    assert.equal(executions, 0); assert.equal(events.length, 2);
    assert.deepEqual(events.map(e => [e.actorId, e.operation, e.code, e.attemptedActionId]), [
        [advisorId, 'confirm', 'ROLE_DENIED', actionId], [stranger, 'confirm', 'NOT_FOUND_OR_NOT_OWNED', actionId],
    ]);
    for (const entry of events) assert.deepEqual(Object.keys(entry).sort(), ['actor', 'actorId', 'at', 'attemptedActionId', 'code', 'operation']);
});
test('invalid action input and definite failed outcome are audited without storing arguments', async t => {
    const events = [];
    const s = await setup(t, { actionHandlers: { recordAttempt: async e => events.push(e),
        confirm: async () => ({ ...actionPreview, status: 'FAILED' }) } });
    const auth = await s.signIn(owner);
    assert.equal((await s.request({ auth, url: `${actionPath}/confirm`, body: { args: { private: 'not stored' } } })).status, 400);
    assert.equal((await s.request({ auth, url: `${actionPath}/confirm`, body: {} })).status, 200);
    assert.deepEqual(events.map(e => e.code), ['VALIDATION_ERROR', 'DOMAIN_FAILED']);
    assert.ok(events.every(e => !JSON.stringify(e).includes('not stored')));
});
