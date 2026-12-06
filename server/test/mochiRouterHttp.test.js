import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { createMochiRouter } from '../src/features/mochi/router.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { User } from '../src/models/User.js';

const owner = '100000000000000000000001';
const stranger = '100000000000000000000002';
const inactive = '100000000000000000000003';
const conversationId = '200000000000000000000001';
const messageId = '300000000000000000000001';
const collection = '/api/mochi/conversations';
const path = `${collection}/${conversationId}/messages`;
const input = { requestId: 'test-request-1', message: 'Hello Mochi' };
const date = '2026-12-06T12:00:00.000Z';
const assistant = { id: messageId, role: 'assistant', content: 'Hello', cards: [], pendingAction: null, createdAt: date };
const summary = { id: conversationId, title: 'New conversation', createdAt: date, updatedAt: date };

async function setup(t, { sendMessage } = {}) {
    const calls = [];
    t.mock.method(User, 'findById', id => ({ select: () => ({ lean: async () => ({
        _id: id, role: 'ADMINISTRATOR', accountStatus: id === inactive ? 'INACTIVE' : 'ACTIVE',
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
