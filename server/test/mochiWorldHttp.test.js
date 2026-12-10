import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { createMochiWorldRouter } from '../src/features/mochi-world/router.js';
import { createMochiWorldService } from '../src/features/mochi-world/service.js';
import { createLibraryService } from '../src/features/mochi-world/library/service.js';
import { memoryStore as libraryMemoryStore } from './helpers/mochiWorldLibraryMemory.js';
import { issueCsrfToken, requireCsrfToken } from '../src/middleware/csrfProtection.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { createClock, createFakeAcademic, createMemoryStore } from './helpers/mochiWorldMemoryStore.js';

// Real express-session, real CSRF middleware and real requireFeatureUser.
// Only the User/Student lookups are mocked; no database is contacted.
const accounts = {
    '100000000000000000000001': { role: 'STUDENT', student: { _id: '200000000000000000000001', studentType: 'NORMAL' } },
    '100000000000000000000002': { role: 'STUDENT', student: { _id: '200000000000000000000002', studentType: 'ADVISING' } },
    '100000000000000000000003': { role: 'ADVISOR', advisorMembership: { isActive: true } },
    '100000000000000000000004': { role: 'COORDINATOR' },
    '100000000000000000000005': { role: 'ADMINISTRATOR' },
    '100000000000000000000006': { role: 'STUDENT', accountStatus: 'INACTIVE', student: { _id: '200000000000000000000006', studentType: 'NORMAL' } },
};
const C1 = 'c00000000000000000000001';

test('mochi-world HTTP: authentication, stakeholder authorisation, CSRF and cross-student isolation', async (t) => {
    t.mock.method(User, 'findById', id => ({ select: () => ({ lean: async () => accounts[id]
        ? { _id: id, fullName: 'Test', gucEmail: 'test@example.invalid', role: accounts[id].role,
            accountStatus: accounts[id].accountStatus ?? 'ACTIVE', advisorMembership: accounts[id].advisorMembership }
        : null }) }));
    t.mock.method(Student, 'findOne', ({ userId }) => ({ select: () => ({ lean: async () => accounts[String(userId)]?.student ?? null }) }));

    const store = createMemoryStore();
    const service = createMochiWorldService({ store, clock: createClock('2026-12-09T08:00:00Z'),
        academic: createFakeAcademic({ courses: [{ courseOfferingId: C1, code: 'CSEN 701', name: 'Embedded', creditHours: 4 }] }) });

    const app = express();
    app.use(express.json());
    app.use(session({ secret: 'isolated-mochi-world-http-test-session', resave: false, saveUninitialized: false }));
    app.post('/test/session/:id', (req, res, next) => { req.session.userId = req.params.id; issueCsrfToken(req, res, next); });
    // Mirrors the global CSRF guard in src/index.js.
    app.use((req, res, next) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : requireCsrfToken(req, res, next)));
    // AI provider deliberately unconfigured: the library must still work.
    const library = createLibraryService({ store: libraryMemoryStore(), academic: createFakeAcademic({ courses: [] }),
        providerFactory: () => { throw new Error('Mochi Copilot is disabled.'); } });
    app.use('/api/mochi-world', createMochiWorldRouter({ service, library }));
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;

    async function signIn(id) {
        const response = await fetch(`${origin}/test/session/${id}`, { method: 'POST' });
        return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
    }
    async function call(path, { auth, method = 'GET', body, token = auth?.token } = {}) {
        const headers = {};
        if (auth) headers.cookie = auth.cookie;
        if (method !== 'GET') {
            headers['Content-Type'] = 'application/json';
            headers.Origin = origin;
            if (token) headers['X-CSRF-Token'] = token;
        }
        const response = await fetch(`${origin}/api/mochi-world${path}`, { method, headers,
            body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, json: await response.json().catch(() => null) };
    }

    // Unauthenticated and inactive accounts.
    assert.equal((await call('/goals')).status, 401);
    assert.equal((await call('/goals', { auth: await signIn('100000000000000000000006') })).status, 401);

    // Staff stakeholders cannot use the student feature.
    for (const id of ['100000000000000000000003', '100000000000000000000004', '100000000000000000000005']) {
        const staff = await signIn(id);
        assert.equal((await call('/goals', { auth: staff })).status, 403);
        assert.equal((await call('/stats', { auth: staff })).status, 403);
    }

    const normal = await signIn('100000000000000000000001');
    const advising = await signIn('100000000000000000000002');

    // CSRF is required for writes.
    assert.equal((await call('/goals', { auth: normal, method: 'POST', token: null,
        body: { title: 'x', courseOfferingId: null, period: 'DAILY', targetMinutes: 30 } })).status, 403);

    // Validation: a client cannot inject a studentId, durations are bounded.
    const injected = await call('/goals', { auth: normal, method: 'POST',
        body: { title: 'x', courseOfferingId: null, period: 'DAILY', targetMinutes: 30, studentId: '200000000000000000000002' } });
    assert.equal(injected.status, 400);
    assert.equal((await call('/goals', { auth: normal, method: 'POST',
        body: { title: 'x', courseOfferingId: null, period: 'DAILY', targetMinutes: 721 } })).status, 400);
    assert.equal((await call('/sessions', { auth: normal, method: 'POST',
        body: { requestId: 'request-0001', plannedMinutes: 999 } })).status, 400);
    assert.equal((await call('/goals', { auth: normal, method: 'POST',
        body: { title: 'x', courseOfferingId: 'c00000000000000000000099', period: 'DAILY', targetMinutes: 30 } })).status, 422);

    // Both Normal and Advising students can use the feature.
    const goal = await call('/goals', { auth: normal, method: 'POST',
        body: { title: 'Embedded', courseOfferingId: C1, period: 'WEEKLY', targetMinutes: 120 } });
    assert.equal(goal.status, 201);
    assert.equal(goal.json.data.courseCode, 'CSEN 701');
    assert.equal((await call('/goals', { auth: advising })).json.data.length, 0);

    const started = await call('/sessions', { auth: normal, method: 'POST', body: { requestId: 'request-0002', plannedMinutes: 30 } });
    assert.equal(started.status, 201);
    const sessionId = started.json.data.session.id;
    const conflict = await call('/sessions', { auth: normal, method: 'POST', body: { requestId: 'request-0003', plannedMinutes: 30 } });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.error.code, 'MOCHI_WORLD_SESSION_ACTIVE');

    // Cross-student access: another student's identifiers resolve to 404.
    assert.equal((await call(`/goals/${goal.json.data.id}`, { auth: advising, method: 'PATCH', body: { title: 'mine' } })).status, 404);
    assert.equal((await call(`/goals/${goal.json.data.id}`, { auth: advising, method: 'DELETE' })).status, 404);
    assert.equal((await call(`/sessions/${sessionId}/pause`, { auth: advising, method: 'POST', body: { expectedVersion: 0 } })).status, 404);
    assert.equal((await call('/sessions/active', { auth: advising })).json.data.session, null);

    const paused = await call(`/sessions/${sessionId}/pause`, { auth: normal, method: 'POST', body: { expectedVersion: 0 } });
    assert.equal(paused.status, 200);
    assert.equal(paused.json.data.session.state, 'PAUSED');
    const stale = await call(`/sessions/${sessionId}/resume`, { auth: normal, method: 'POST', body: { expectedVersion: 0 } });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error.details.session.state, 'PAUSED');
    assert.equal((await call('/sessions/not-an-id/pause', { auth: normal, method: 'POST', body: { expectedVersion: 0 } })).status, 400);

    const stats = await call('/stats', { auth: normal });
    assert.equal(stats.status, 200);
    assert.equal(stats.json.data.timeZone, 'Africa/Cairo');
    assert.equal((await call('/suggestions', { auth: normal })).json.data.timetableVerified, false);

    // ---- Phase 3: library over HTTP ----
    const text = 'Paging divides memory into fixed-size pages. '.repeat(10);
    assert.equal((await call('/library', { auth: normal, method: 'POST', token: null,
        body: { title: 'x', sourceType: 'PASTE', text } })).status, 403, 'CSRF enforced');
    assert.equal((await call('/library', { auth: normal, method: 'POST',
        body: { title: 'x', sourceType: 'PASTE', text, studentId: '200000000000000000000002' } })).status, 400, 'no foreign owner field');
    assert.equal((await call('/library', { auth: normal, method: 'POST',
        body: { title: 'x', sourceType: 'FILE', fileName: 'a.exe', mimeType: 'application/x-msdownload', text } })).status, 415);
    const material = await call('/library', { auth: normal, method: 'POST', body: { title: 'Paging', sourceType: 'PASTE', text } });
    assert.equal(material.status, 201);
    const materialId = material.json.data.id;
    assert.equal((await call('/library', { auth: advising })).json.data.length, 0);
    assert.equal((await call(`/library/${materialId}`, { auth: advising })).status, 404);
    assert.equal((await call(`/library/${materialId}`, { auth: advising, method: 'DELETE' })).status, 404);
    const generated = await call(`/library/${materialId}/generate`, { auth: normal, method: 'POST', body: { kind: 'SUMMARY' } });
    assert.equal(generated.status, 503);
    assert.equal(generated.json.code ?? generated.json.error?.code, 'MOCHI_WORLD_AI_NOT_CONFIGURED');
    assert.equal((await call(`/library/${materialId}`, { auth: normal, method: 'PATCH', body: { title: 'Paging basics' } })).json.data.title, 'Paging basics');
    assert.equal((await call(`/library/${materialId}`, { auth: normal, method: 'DELETE' })).status, 200);
});
