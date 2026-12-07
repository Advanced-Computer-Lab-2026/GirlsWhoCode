import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { mochiHistoryRouter } from '../src/features/mochi/history/router.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { MochiConversation } from '../src/models/MochiConversation.js';
import { User } from '../src/models/User.js';

const ownerA = '100000000000000000000001';
const ownerB = '100000000000000000000002';
const inactive = '100000000000000000000003';
const missing = '200000000000000000000001';
const collection = '/api/mochi/conversations';

test('history routes enforce real session authentication, CSRF, and owner isolation', async (t) => {
    const rows = [];
    t.mock.method(User, 'findById', (id) => ({
        select: () => ({
            lean: async () => ({
                _id: id, role: 'ADMINISTRATOR', accountStatus: id === inactive ? 'INACTIVE' : 'ACTIVE',
            }),
        }),
    }));
    t.mock.method(MochiConversation, 'create', async ({ ownerId }) => {
        const date = new Date('2026-12-06T12:00:00Z');
        const row = {
            _id: (rows.length + 1).toString(16).padStart(24, '0'),
            ownerId,
            createdAt: date,
            updatedAt: date,
            title: 'Private academic data',
            messages: [{ pendingAction: { status: 'PENDING' } }],
            rawToolResult: { private: true },
        };
        rows.push(row);
        return row;
    });
    t.mock.method(MochiConversation, 'find', ({ ownerId, $or }) => ({
        select: () => ({ sort: () => ({ limit: (limit) => ({
            lean: async () => rows.filter(row => String(row.ownerId) === String(ownerId)
                && (!$or || row.updatedAt < $or[0].updatedAt.$lt
                    || (+row.updatedAt === +$or[1].updatedAt && row._id < String($or[1]._id.$lt))))
                .sort((a, b) => +b.updatedAt - +a.updatedAt || b._id.localeCompare(a._id))
                .slice(0, limit),
        }) }) }),
    }));
    t.mock.method(MochiConversation, 'findOne', ({ ownerId, _id }) => ({
        lean: async () => rows.find(row => String(row.ownerId) === String(ownerId) && row._id === String(_id)),
    }));

    const app = express();
    app.use(express.json());
    app.use(session({
        secret: 'isolated-mochi-history-test-session',
        resave: false,
        saveUninitialized: false,
    }));
    app.post('/test/session/:id', (req, res, next) => {
        req.session.userId = req.params.id;
        issueCsrfToken(req, res, next);
    });
    app.use(collection, mochiHistoryRouter);
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;

    async function signIn(id) {
        const response = await fetch(`${origin}/test/session/${id}`, { method: 'POST' });
        assert.equal(response.status, 200);
        return {
            cookie: response.headers.get('set-cookie').split(';')[0],
            token: (await response.json()).data.csrfToken,
        };
    }

    async function request(path, { auth, body, token = auth?.token, requestOrigin = origin } = {}) {
        const headers = {};
        if (auth) headers.cookie = auth.cookie;
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            headers.Origin = requestOrigin;
            if (token) headers['X-CSRF-Token'] = token;
        }
        const response = await fetch(origin + path, {
            headers,
            method: body === undefined ? 'GET' : 'POST',
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        assert.equal(response.headers.get('cache-control'), 'no-store');
        return { status: response.status, json: await response.json(), link: response.headers.get('link') };
    }

    const a = await signIn(ownerA);
    const b = await signIn(ownerB);
    const inactiveSession = await signIn(inactive);
    assert.equal((await request(collection)).status, 401);
    assert.equal((await request(collection, { auth: inactiveSession })).status, 401);
    assert.equal((await request(collection, { body: {} })).status, 401);

    for (const options of [{ token: null }, { token: b.token }, { requestOrigin: 'https://example.invalid' }]) {
        assert.deepEqual(
            await request(collection, { auth: a, body: {}, ...options }),
            { status: 403, link: null, json: { error: { code: 'CSRF_INVALID', message: 'This request could not be verified. Refresh the page and try again.' } } },
        );
    }
    assert.equal((await request(collection, { auth: a, body: { ownerId: ownerB, actor: 'administrator' } })).status, 400);
    assert.equal((await request(collection + '?ownerId=' + ownerB, { auth: a })).status, 400);
    assert.equal((await request(collection + '?cursor=invalid', { auth: a })).status, 400);
    assert.equal((await request(collection + '/bad-id', { auth: a })).status, 400);
    assert.equal(rows.length, 0);

    const created = await request(collection, { auth: a, body: {} });
    assert.equal(created.status, 201);
    const { id } = created.json.data.conversation;
    const summary = {
        id, title: 'New conversation', createdAt: '2026-12-06T12:00:00.000Z', updatedAt: '2026-12-06T12:00:00.000Z',
    };
    assert.deepEqual(created.json, { data: { conversation: { ...summary, messages: [] } } });
    assert.deepEqual(await request(collection, { auth: a }), {
        status: 200, link: null, json: { data: { conversations: [summary] } },
    });
    assert.deepEqual(await request(collection, { auth: b }), {
        status: 200, link: null, json: { data: { conversations: [] } },
    });
    assert.deepEqual(await request(collection + '/' + id, { auth: a }), { ...created, status: 200 });
    const notFound = {
        status: 404, link: null, json: { error: { code: 'NOT_FOUND', message: 'Conversation not found.' } },
    };
    assert.deepEqual(await request(collection + '/' + id, { auth: b }), notFound);
    assert.deepEqual(await request(collection + '/' + missing, { auth: b }), notFound);

    for (let index = 0; index < 20; index += 1) {
        const additional = await request(collection, { auth: a, body: {} });
        assert.equal(additional.status, 201);
    }
    const firstPage = await request(collection, { auth: a });
    assert.equal(firstPage.json.data.conversations.length, 20);
    const next = firstPage.link.match(/^<(\?cursor=[A-Za-z0-9_-]+)>; rel="next"$/)[1];
    const secondPage = await request(collection + next, { auth: a });
    assert.deepEqual(secondPage.json.data.conversations, [summary]);
    assert.equal(secondPage.link, null);
    assert.deepEqual((await request(collection + next, { auth: b })).json.data.conversations, []);
});
