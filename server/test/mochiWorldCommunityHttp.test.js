import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { createMochiWorldRouter } from '../src/features/mochi-world/router.js';
import { issueCsrfToken, requireCsrfToken } from '../src/middleware/csrfProtection.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';

// Real express-session, CSRF middleware and requireFeatureUser; the community
// and moderation services are recording stubs. No database is contacted.
const accounts = {
    '100000000000000000000001': { role: 'STUDENT', student: { _id: '200000000000000000000001', studentType: 'NORMAL' } },
    '100000000000000000000002': { role: 'STUDENT', student: { _id: '200000000000000000000002', studentType: 'ADVISING' } },
    '100000000000000000000003': { role: 'ADVISOR', advisorMembership: { isActive: true } },
    '100000000000000000000004': { role: 'COORDINATOR' },
    '100000000000000000000005': { role: 'ADMINISTRATOR' },
};
const R = '500000000000000000000001';
const MATERIAL = '600000000000000000000001';
const COURSE = '400000000000000000000001';

test('community HTTP: students use the library, coordinators moderate, nobody else gets in', async t => {
    t.mock.method(User, 'findById', id => ({ select: () => ({ lean: async () => accounts[id]
        ? { _id: id, fullName: 'Test', gucEmail: 'test@example.invalid', role: accounts[id].role, accountStatus: 'ACTIVE',
            advisorMembership: accounts[id].advisorMembership }
        : null }) }));
    t.mock.method(Student, 'findOne', ({ userId }) => ({ select: () => ({ lean: async () => accounts[String(userId)]?.student ?? null }) }));

    const calls = [];
    const record = name => async (...args) => { calls.push({ name, args }); return { ok: name }; };
    const community = Object.fromEntries(['browse', 'courses', 'mine', 'bookmarks', 'contribute', 'get', 'update', 'withdraw', 'vote',
        'bookmark', 'report', 'generate'].map(name => [name, record(name)]));
    const moderation = Object.fromEntries(['queue', 'get', 'act'].map(name => [name, record(`moderation.${name}`)]));

    const app = express();
    app.use(express.json());
    app.use(session({ secret: 'isolated-mochi-world-community-http-test', resave: false, saveUninitialized: false }));
    app.post('/test/session/:id', (req, res, next) => { req.session.userId = req.params.id; issueCsrfToken(req, res, next); });
    app.use((req, res, next) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : requireCsrfToken(req, res, next)));
    app.use('/api/mochi-world', createMochiWorldRouter({ service: {}, library: {}, community, moderation }));
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const signIn = async id => {
        const response = await fetch(`${origin}/test/session/${id}`, { method: 'POST' });
        return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
    };
    const call = async (path, { auth, method = 'GET', body, token = auth?.token } = {}) => {
        const headers = {};
        if (auth) headers.cookie = auth.cookie;
        if (method !== 'GET') { headers['Content-Type'] = 'application/json'; headers.Origin = origin; if (token) headers['X-CSRF-Token'] = token; }
        const response = await fetch(`${origin}/api/mochi-world${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, json: await response.json().catch(() => null) };
    };

    const [student, advising, advisor, coordinator, admin] = await Promise.all(Object.keys(accounts).map(signIn));
    const contribution = { materialId: MATERIAL, courseId: COURSE, academicYear: '2023/2024', season: 'WINTER', materialType: 'LECTURE_NOTES',
        title: 'Notes', permissionBasis: 'OWN_WORK', confirmRights: true, confirmNoRestricted: true };

    // Unauthenticated.
    assert.equal((await call('/community')).status, 401);
    assert.equal((await call('/community-moderation')).status, 401);

    // Students (normal and advising) use the community library but cannot moderate.
    for (const auth of [student, advising]) {
        assert.equal((await call('/community?q=os&materialType=SUMMARY&sort=recent', { auth })).status, 200);
        assert.equal((await call('/community-moderation', { auth })).status, 403);
        assert.equal((await call(`/community-moderation/${R}/actions`, { auth, method: 'POST', body: { action: 'REMOVE' } })).status, 403);
    }
    assert.equal((await call('/community', { auth: student, method: 'POST', body: contribution })).status, 201);
    const contributed = calls.find(c => c.name === 'contribute');
    assert.equal(contributed.args[0].studentId, '200000000000000000000001', 'identity comes from the session');

    // Sharing requires both explicit confirmations; unknown fields are rejected.
    for (const body of [{ ...contribution, confirmRights: false }, { ...contribution, confirmNoRestricted: undefined },
        { ...contribution, studentId: '200000000000000000000002' }, { ...contribution, academicYear: '23/24' }]) {
        assert.equal((await call('/community', { auth: student, method: 'POST', body })).status, 400);
    }
    // CSRF is required for every change.
    assert.equal((await call(`/community/${R}/vote`, { auth: student, method: 'PUT', body: { helpful: true }, token: null })).status, 403);
    assert.equal((await call(`/community/${R}/vote`, { auth: student, method: 'PUT', body: { helpful: true } })).status, 200);
    assert.equal((await call(`/community/${R}/reports`, { auth: student, method: 'POST', body: { reason: 'COPYRIGHT' } })).status, 201);
    assert.equal((await call(`/community/${R}/reports`, { auth: student, method: 'POST', body: { reason: 'SPAM' } })).status, 400);
    assert.equal((await call('/community/not-an-id', { auth: student })).status, 400);

    // Coordinators moderate but cannot use the student library.
    assert.equal((await call('/community-moderation?view=HIDDEN', { auth: coordinator })).status, 200);
    assert.equal((await call(`/community-moderation/${R}`, { auth: coordinator })).status, 200);
    assert.equal((await call(`/community-moderation/${R}/actions`, { auth: coordinator, method: 'POST', body: { action: 'HIDE', note: 'Review' } })).status, 200);
    assert.equal((await call(`/community-moderation/${R}/actions`, { auth: coordinator, method: 'POST', body: { action: 'DELETE_ALL' } })).status, 400);
    assert.equal((await call('/community', { auth: coordinator })).status, 403);
    const acted = calls.find(c => c.name === 'moderation.act');
    assert.equal(acted.args[0].id, '100000000000000000000004', 'moderator identity comes from the session');

    // Advisors and administrators have no access to either.
    for (const auth of [advisor, admin]) {
        assert.equal((await call('/community', { auth })).status, 403);
        assert.equal((await call('/community-moderation', { auth })).status, 403);
    }
});
