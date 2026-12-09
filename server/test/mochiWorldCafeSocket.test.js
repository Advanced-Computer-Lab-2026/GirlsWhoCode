import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import session from 'express-session';
import { io as connectClient } from 'socket.io-client';
import { createCafe } from '../src/features/mochi-world/cafe/cafe.js';
import { attachCafeSocket, SOCKET_PATH } from '../src/features/mochi-world/cafe/socket.js';
import { createSafetyService } from '../src/features/mochi-world/companion/safety.js';
import { createCompanionService } from '../src/features/mochi-world/companion/service.js';
import { createMochiWorldService } from '../src/features/mochi-world/service.js';
import { createVoiceService } from '../src/features/mochi-world/voice/voice.js';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { createClock, createMemoryStore } from './helpers/mochiWorldMemoryStore.js';
import { createPhase2MemoryStore } from './helpers/mochiWorldPhase2Memory.js';

// Real express-session, real Socket.IO handshake authentication through
// requireFeatureUser, real socket.io-client connections. Only User/Student
// lookups are mocked and all stores are in memory: no database is contacted.
const C1 = 'c00000000000000000000001';
const users = {};
const studentOf = {};
const define = (n, role, studentType, extra = {}) => {
    const id = `10000000000000000000000${n}`;
    users[id] = { _id: id, fullName: `Real Name ${n}`, gucEmail: `s${n}@example.invalid`, role, accountStatus: 'ACTIVE', ...extra };
    if (studentType) studentOf[id] = { _id: `20000000000000000000000${n}`, studentType, studentNumber: `secret-${n}` };
    return id;
};
const A = define(1, 'STUDENT', 'NORMAL');
const B = define(2, 'STUDENT', 'ADVISING');
const C = define(3, 'STUDENT', 'NORMAL');
const D = define(4, 'STUDENT', 'NORMAL');
const E = define(5, 'STUDENT', 'NORMAL');
const ADVISOR = define(6, 'ADVISOR', null, { advisorMembership: { isActive: true } });
const INACTIVE = define(7, 'STUDENT', 'NORMAL', { accountStatus: 'INACTIVE' });
const registeredInC1 = new Set([studentOf[A]._id, studentOf[C]._id]);

async function startCafe(t, { graceMs = 300, voiceConfig = null } = {}) {
    t.mock.method(User, 'findById', id => ({ select: () => ({ lean: async () => users[id] ?? null }) }));
    t.mock.method(Student, 'findOne', ({ userId }) => ({ select: () => ({ lean: async () => studentOf[String(userId)] ?? null }) }));
    const phase1Store = createMemoryStore();
    const clock = createClock('2026-12-09T08:00:00Z');
    const academic = {
        async registeredCourses(identity) {
            return { term: { id: 'a00000000000000000000001' },
                courses: registeredInC1.has(identity.studentId) ? [{ courseOfferingId: C1, code: 'CSEN 701', name: 'Embedded', creditHours: 4 }] : [] };
        },
        async timetable() { return { status: 'unavailable', slots: [] }; },
    };
    let cafe;
    const phase1 = createMochiWorldService({ store: phase1Store, clock, academic,
        onSessionChanged: (s, sess) => cafe?.sessionChanged(s, sess) });
    const p2 = createPhase2MemoryStore(phase1Store);
    const companions = createCompanionService({ store: p2, clock });
    const safety = createSafetyService({ store: p2, clock, onBlocksChanged: (a, b) => cafe?.blocksChanged(a, b) });
    let voice = null;
    cafe = createCafe({ phase1, companions, safety, academic, clock, reconnectGraceMs: graceMs,
        onTableLeft: event => voice?.tableLeft(event) });
    const kicks = [];
    if (voiceConfig) {
        voice = createVoiceService({ config: voiceConfig, cafe,
            roomService: { async removeParticipant(room, identity) { kicks.push({ room, identity }); } } });
    }

    const app = express();
    const sessionStore = new session.MemoryStore();
    const sessionMiddleware = session({ secret: 'isolated-mochi-world-cafe-test', resave: false, saveUninitialized: false, store: sessionStore });
    app.use(sessionMiddleware);
    app.post('/test/session/:id', (req, res) => { req.session.userId = req.params.id; res.json({ ok: true }); });
    // Mirrors index.js: the real logout destroys the session, then the cafe revokes it.
    app.post('/test/logout', (req, res) => {
        const sessionId = req.sessionID;
        req.session.destroy(() => { io.revokeSession(sessionId).then(() => res.json({ ok: true })); });
    });
    const httpServer = createServer(app);
    const io = attachCafeSocket({ httpServer, sessionMiddleware, cafe, safety, voice });
    httpServer.listen(0, '127.0.0.1');
    await once(httpServer, 'listening');
    const origin = `http://127.0.0.1:${httpServer.address().port}`;
    const sockets = [];
    t.after(async () => {
        sockets.forEach(s => s.disconnect());
        await new Promise(resolve => io.close(() => resolve()));
    });

    async function cookieFor(userId) {
        const response = await fetch(`${origin}/test/session/${userId}`, { method: 'POST' });
        return response.headers.get('set-cookie').split(';')[0];
    }
    function connect(cookie, { requestOrigin = origin } = {}) {
        const socket = connectClient(origin, { path: SOCKET_PATH, transports: ['websocket'], reconnection: false, forceNew: true,
            extraHeaders: { ...(cookie ? { cookie } : {}), origin: requestOrigin } });
        sockets.push(socket);
        return socket;
    }
    async function student(userId) {
        const cookie = await cookieFor(userId);
        const socket = connect(cookie);
        await once(socket, 'connect');
        return { socket, cookie, call: (event, payload = {}) => socket.timeout(3000).emitWithAck(event, payload) };
    }
    const logout = cookie => fetch(`${origin}/test/logout`, { method: 'POST', headers: { cookie } });
    return { student, connect, cookieFor, phase1Store, p2, cafe, phase1, kicks, logout, sessionStore };
}

const waitFor = (socket, event, predicate = () => true, ms = 3000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`timeout waiting for ${event}`)); }, ms);
    function handler(payload) {
        if (!predicate(payload)) return;
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
    }
    socket.on(event, handler);
});
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('cafe: unauthorised and cross-site connections are rejected', async t => {
    const { connect, cookieFor } = await startCafe(t);
    for (const cookie of [null, await cookieFor(ADVISOR), await cookieFor(INACTIVE)]) {
        const socket = connect(cookie);
        const [error] = await once(socket, 'connect_error');
        assert.match(error.message, /UNAUTHORIZED/);
    }
    const crossSite = connect(await cookieFor(A), { requestOrigin: 'https://attacker.example' });
    await once(crossSite, 'connect_error');
    assert.equal(crossSite.connected, false);
});

test('cafe: two students see each other, movement syncs, invalid movement is rejected, no private data leaks', async t => {
    const { student } = await startCafe(t);
    const a = await student(A);
    const b = await student(B);
    const enteredA = await a.call('cafe:enter');
    assert.ok(enteredA.ok);
    const joined = waitFor(a.socket, 'cafe:participant:joined');
    const enteredB = await b.call('cafe:enter');
    const seenByA = await joined;
    const self = enteredA.data.snapshot.self;
    assert.equal(enteredB.data.snapshot.participants[0].participantId, self.participantId);
    // Only public companion data is shared.
    const serialized = JSON.stringify([enteredB.data, seenByA]);
    for (const secret of ['Real Name', 'example.invalid', 'secret-', '20000000000000000000000', '10000000000000000000000']) {
        assert.ok(!serialized.includes(secret), `leaked ${secret}`);
    }
    assert.deepEqual(Object.keys(seenByA).sort(), ['appearance', 'connected', 'equipped', 'facing', 'focus', 'name', 'participantId', 'tableId', 'x', 'y']);

    const moved = waitFor(b.socket, 'cafe:participant:moved', m => m.participantId === self.participantId);
    const step = await a.call('cafe:move', { x: self.x - 1, y: self.y });
    assert.ok(step.ok);
    assert.deepEqual(await moved, { participantId: self.participantId, x: self.x - 1, y: self.y, facing: 'left', tableId: null });

    const here = { x: self.x - 1, y: self.y };
    for (const bad of [{ x: here.x + 1, y: here.y - 1 }, { x: here.x, y: here.y - 2 }, { x: here.x + 0.5, y: here.y },
        { x: -1, y: 0 }, { x: here.x, y: 99 }, { x: '1', y: 2 }]) {
        const result = await a.call('cafe:move', bad);
        assert.equal(result.ok, false, `accepted ${JSON.stringify(bad)}`);
    }
    // Step down into the bottom wall and up into the counter: blocked tiles.
    assert.equal((await a.call('cafe:move', { x: here.x, y: here.y + 1 })).error.code, 'INVALID_MOVE');
    const wall = await a.call('cafe:move', { x: here.x, y: here.y - 1 });
    assert.equal(wall.ok, false);
    assert.deepEqual([(await a.call('cafe:enter')).data.snapshot.self.x, (await a.call('cafe:enter')).data.snapshot.self.y], [here.x, here.y], 'position unchanged after invalid moves');
});

test('cafe: table capacity holds under concurrent joins', async t => {
    const { student } = await startCafe(t);
    const all = await Promise.all([A, B, C, D, E].map(student));
    for (const s of all) assert.ok((await s.call('cafe:enter')).ok);
    const results = await Promise.all(all.map(s => s.call('table:join', { tableId: 'general-1' })));
    assert.equal(results.filter(r => r.ok).length, 4);
    assert.deepEqual(results.filter(r => !r.ok).map(r => r.error.code), ['TABLE_FULL']);
    const seats = results.filter(r => r.ok).map(r => `${r.data.seat.x},${r.data.seat.y}`);
    assert.equal(new Set(seats).size, 4, 'every member has a distinct seat');
});

test('cafe: course-restricted and invitation-only tables', async t => {
    const { student } = await startCafe(t);
    const [a, b, c] = await Promise.all([A, B, C].map(student));
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    const selfB = (await b.call('cafe:enter')).data.snapshot.self;
    await c.call('cafe:enter');
    assert.ok((await a.call('table:join', { tableId: 'flex-1' })).ok);
    assert.equal((await b.call('table:configure', { mode: 'OPEN' })).error.code, 'NOT_AT_TABLE');
    assert.equal((await a.call('table:configure', { mode: 'COURSE', courseOfferingId: 'c00000000000000000000099' })).error.code, 'TABLE_RESTRICTED');
    const configured = await a.call('table:configure', { mode: 'COURSE', courseOfferingId: C1 });
    assert.equal(configured.data.table.courseCode, 'CSEN 701');
    assert.equal((await b.call('table:join', { tableId: 'flex-1' })).error.code, 'TABLE_RESTRICTED');
    assert.ok((await c.call('table:join', { tableId: 'flex-1' })).ok);
    assert.equal((await a.call('table:configure', { mode: 'OPEN' })).error.code, 'TABLE_OCCUPIED');

    // Private table: only invited students may join.
    const host = await student(D);
    const selfD = (await host.call('cafe:enter')).data.snapshot.self;
    await host.call('table:join', { tableId: 'flex-2' });
    await host.call('table:configure', { mode: 'PRIVATE' });
    assert.equal((await b.call('table:join', { tableId: 'flex-2' })).error.code, 'TABLE_RESTRICTED');
    assert.equal((await b.call('table:invite', { participantId: selfA.participantId })).error.code, 'NOT_HOST');
    const invited = waitFor(b.socket, 'table:invited');
    assert.ok((await host.call('table:invite', { participantId: selfB.participantId })).ok);
    assert.equal((await invited).tableId, 'flex-2');
    assert.ok((await b.call('table:join', { tableId: 'flex-2' })).ok);
    assert.ok(selfD.participantId);
});

test('cafe: disconnect shows the avatar as away, reconnect resumes it, and the grace period removes it', async t => {
    const { student, connect } = await startCafe(t, { graceMs: 400 });
    const a = await student(A);
    const b = await student(B);
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    await b.call('cafe:enter');
    assert.ok((await a.call('cafe:move', { x: selfA.x - 1, y: selfA.y })).ok);
    const away = waitFor(b.socket, 'cafe:participant:updated', p => p.participantId === selfA.participantId && !p.connected);
    a.socket.disconnect();
    await away;
    const again = connect(a.cookie);
    await once(again, 'connect');
    const resumed = await again.timeout(3000).emitWithAck('cafe:enter', {});
    assert.equal(resumed.data.resumed, true);
    assert.equal(resumed.data.snapshot.self.participantId, selfA.participantId);
    assert.equal(resumed.data.snapshot.self.x, selfA.x - 1, 'position survives reconnect');
    const left = waitFor(b.socket, 'cafe:participant:left', p => p.participantId === selfA.participantId, 3000);
    again.disconnect();
    await left;
});

test('cafe: shared focus reuses Phase 1 sessions without duplicate timers or credit', async t => {
    const { student, phase1Store } = await startCafe(t);
    const [a, b, c] = await Promise.all([A, B, C].map(student));
    for (const s of [a, b, c]) await s.call('cafe:enter');
    await a.call('table:join', { tableId: 'flex-1' });
    await a.call('table:configure', { mode: 'COURSE', courseOfferingId: C1 });
    await c.call('table:join', { tableId: 'flex-1' });
    const focusSeen = waitFor(b.socket, 'cafe:participant:updated', p => p.focus?.state === 'ACTIVE' && p.focus.shared);
    const started = await a.call('table:focus:start', { plannedMinutes: 30 });
    assert.ok(started.ok, JSON.stringify(started.error));
    await focusSeen;
    const joinedC = await c.call('table:focus:join');
    assert.equal(joinedC.data.sharedSessionId, started.data.sharedSessionId);
    assert.equal(joinedC.data.session.courseOfferingId, C1, 'course table attributes the course');
    const repeat = await c.call('table:focus:join');
    assert.equal(repeat.data.session.id, joinedC.data.session.id, 'joining twice reuses the same Phase 1 session');
    assert.equal((await b.call('table:focus:join')).error.code, 'NOT_AT_TABLE');
    const sessions = phase1Store._state.sessions;
    assert.equal(sessions.length, 2);
    assert.ok(sessions.every(s => s.sharedSessionId === started.data.sharedSessionId && s.state === 'ACTIVE'));
    assert.equal((await a.call('table:focus:start', { plannedMinutes: 25 })).error.code, 'SHARED_SESSION_ACTIVE');
});

test('cafe: block hides students from each other, report is stored, events are rate limited', async t => {
    const { student, p2 } = await startCafe(t);
    const a = await student(A);
    const b = await student(B);
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    const selfB = (await b.call('cafe:enter')).data.snapshot.self;
    assert.equal((await b.call('safety:report', { participantId: selfB.participantId, reason: 'SPAM' })).error.code, 'MOCHI_WORLD_INVALID');
    assert.ok((await b.call('safety:report', { participantId: selfA.participantId, reason: 'HARASSMENT', details: 'test' })).ok);
    assert.equal(p2._state.reports.length, 1);
    assert.equal(p2._state.reports[0].reportedStudentId, studentOf[A]._id);

    const refreshed = waitFor(b.socket, 'cafe:state');
    assert.ok((await b.call('safety:block', { participantId: selfA.participantId })).ok);
    assert.equal((await refreshed).participants.length, 0, 'blocked student hidden');
    let leaked = false;
    b.socket.on('cafe:participant:moved', m => { if (m.participantId === selfA.participantId) leaked = true; });
    assert.ok((await a.call('cafe:move', { x: selfA.x - 1, y: selfA.y })).ok);
    await delay(150);
    assert.equal(leaked, false);
    assert.equal((await a.call('cafe:enter')).data.snapshot.participants.length, 0, 'block applies both ways');

    const burst = await Promise.all(Array.from({ length: 30 }, (_, i) =>
        a.call('cafe:move', { x: selfA.x - (i % 2 ? 1 : 2), y: selfA.y })));
    assert.ok(burst.some(r => r.error?.code === 'RATE_LIMITED'));
});

// ---------------- Phase 3 ----------------
const VOICE = Object.freeze({ url: 'wss://voice.example.invalid', apiKey: 'test-key', apiSecret: 'test-secret-that-is-at-least-32-characters-long',
    apiHost: 'https://voice.example.invalid' });

test('voice: only current table members get a microphone-only, short-lived token; unavailable voice is reported', async t => {
    const { TokenVerifier } = await import('livekit-server-sdk');
    const off = await startCafe(t);
    const lone = await off.student(A);
    await lone.call('cafe:enter');
    await lone.call('table:join', { tableId: 'general-1' });
    assert.equal((await lone.call('table:voice:token', { tableId: 'general-1' })).error.code, 'VOICE_NOT_CONFIGURED');
    assert.equal((await lone.call('cafe:move', { x: 1, y: 1 })).ok, true, 'cafe works without voice');

    const { student } = await startCafe(t, { voiceConfig: VOICE });
    const a = await student(A);
    const b = await student(B);
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    await b.call('cafe:enter');
    assert.equal((await a.call('table:voice:token', { tableId: 'general-1' })).error.code, 'VOICE_NOT_ALLOWED');
    await a.call('table:join', { tableId: 'general-1' });
    assert.equal((await a.call('table:voice:token', { tableId: 'general-2' })).error.code, 'VOICE_NOT_ALLOWED', 'other tables refused');
    const issued = await a.call('table:voice:token', { tableId: 'general-1' });
    assert.ok(issued.ok);
    assert.ok(!JSON.stringify(issued.data).includes(VOICE.apiSecret), 'secret never sent');
    const claims = await new TokenVerifier(VOICE.apiKey, VOICE.apiSecret).verify(issued.data.token);
    assert.equal(claims.sub, selfA.participantId, 'identity is the opaque participant id');
    assert.equal(claims.video.room, issued.data.room);
    assert.deepEqual(claims.video.canPublishSources.map(String).map(s => s.toLowerCase()), ['microphone']);
    assert.equal(claims.video.roomRecord, false);
    assert.equal(claims.video.canPublishData, false);
    assert.ok(claims.exp - claims.nbf <= 60 || claims.exp - Math.floor(Date.now() / 1000) <= 60, 'expires within a minute');
    assert.equal((await b.call('table:voice:token', { tableId: 'general-1' })).error.code, 'VOICE_NOT_ALLOWED');
});

test('voice: leaving a table revokes voice and rotates the room; blocking removes the blocked student', async t => {
    const { student, kicks } = await startCafe(t, { voiceConfig: VOICE });
    const a = await student(A);
    const c = await student(C);
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    const selfC = (await c.call('cafe:enter')).data.snapshot.self;
    await a.call('table:join', { tableId: 'general-1' });
    await c.call('table:join', { tableId: 'general-1' });
    const roomBefore = (await c.call('table:voice:token', { tableId: 'general-1' })).data.room;
    const rotated = waitFor(a.socket, 'table:updated', tb => tb.id === 'general-1' && tb.seatsTaken === 1);
    await c.call('table:leave');
    const table = await rotated;
    assert.deepEqual(kicks.at(-1), { room: roomBefore, identity: selfC.participantId });
    const roomAfter = (await a.call('table:voice:token', { tableId: 'general-1' })).data.room;
    assert.notEqual(roomAfter, roomBefore, 'former member cannot reuse the old room');
    assert.ok(table.voiceRoomVersion > 1);
    assert.equal((await c.call('table:voice:token', { tableId: 'general-1' })).error.code, 'VOICE_NOT_ALLOWED');
    await c.call('table:join', { tableId: 'general-2' });
    assert.ok((await c.call('table:voice:token', { tableId: 'general-2' })).ok, 'new table, new room');
    assert.ok(selfA.participantId);
});

test('voice: blocking a tablemate removes them from the table and its voice room', async t => {
    const { student, kicks } = await startCafe(t, { voiceConfig: VOICE });
    const a = await student(A);
    const c = await student(C);
    await a.call('cafe:enter');
    const selfC = (await c.call('cafe:enter')).data.snapshot.self;
    await a.call('table:join', { tableId: 'general-1' });
    await c.call('table:join', { tableId: 'general-1' });
    const room = (await c.call('table:voice:token', { tableId: 'general-1' })).data.room;
    const snapshot = waitFor(c.socket, 'cafe:state');
    await a.call('safety:block', { participantId: selfC.participantId });
    assert.equal((await snapshot).self.tableId, null, 'blocked student\'s own snapshot shows them unseated');
    await delay(150);
    assert.ok(kicks.some(k => k.identity === selfC.participantId && k.room === room), 'blocked student removed from voice');
    assert.equal((await c.call('table:voice:token', { tableId: 'general-1' })).error.code, 'VOICE_NOT_ALLOWED');
});

test('logout immediately ends the session sockets, removes the avatar and revokes voice; old cookie is refused', async t => {
    const { student, kicks, logout, connect } = await startCafe(t, { voiceConfig: VOICE });
    const a = await student(A);
    const b = await student(B);
    const selfA = (await a.call('cafe:enter')).data.snapshot.self;
    await b.call('cafe:enter');
    await a.call('table:join', { tableId: 'general-1' });
    const room = (await a.call('table:voice:token', { tableId: 'general-1' })).data.room;
    const ended = waitFor(a.socket, 'cafe:session-ended');
    const gone = waitFor(b.socket, 'cafe:participant:left', p => p.participantId === selfA.participantId);
    await logout(a.cookie);
    await ended;
    await gone; // no grace period after logout
    assert.ok(kicks.some(k => k.identity === selfA.participantId && k.room === room));
    const again = connect(a.cookie);
    const [error] = await once(again, 'connect_error');
    assert.match(error.message, /UNAUTHORIZED/);
});

test('a session destroyed elsewhere is detected on the next protected action', async t => {
    const { student, sessionStore } = await startCafe(t);
    const a = await student(A);
    await a.call('cafe:enter');
    const sid = decodeURIComponent(a.cookie.split('=')[1]).slice(2).split('.')[0];
    await new Promise(resolve => sessionStore.destroy(sid, resolve));
    const ended = waitFor(a.socket, 'cafe:session-ended');
    const result = await a.call('table:join', { tableId: 'general-1' }).catch(() => ({ ok: false }));
    assert.equal(result.ok, false);
    await ended;
});

test('shared focus count reflects only members whose linked Phase 1 session is open', async t => {
    const { student, phase1 } = await startCafe(t);
    const [a, b, c] = await Promise.all([A, B, C].map(student));
    for (const s of [a, b, c]) await s.call('cafe:enter');
    for (const s of [a, b, c]) await s.call('table:join', { tableId: 'general-1' });
    const started = await a.call('table:focus:start', { plannedMinutes: 30 });
    assert.ok(started.ok);
    const joined = await c.call('table:focus:join');
    const two = waitFor(b.socket, 'table:updated', tb => tb.sharedSession?.participants === 1);
    await phase1.actOnSession({ id: C, studentId: studentOf[C]._id, actor: 'normal_student' }, joined.data.session.id, 'end',
        { expectedVersion: joined.data.session.version });
    const table = await two;
    assert.equal(table.sharedSession.participants, 1, 'ended session no longer counted');
});