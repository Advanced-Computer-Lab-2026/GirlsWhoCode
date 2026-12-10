import { randomBytes } from 'node:crypto';
import { StoreConflict, MAX_GOALS } from '../../src/features/mochi-world/store.js';

// In-memory implementation of the Mochi's World store contract with the same
// atomicity guarantees as the MongoDB store: a unique open lock per student,
// unique (studentId, startRequestId), compare-and-set by version, and unique
// suggestion/milestone keys. Each operation yields to the event loop first so
// concurrent requests genuinely interleave. Never touches a real database.
const newId = () => randomBytes(12).toString('hex');
const clone = value => structuredClone(value);
const tick = () => new Promise(resolve => setImmediate(resolve));
const same = (a, b) => String(a) === String(b);

export function createMemoryStore() {
    const goals = [];
    const sessions = [];
    const plans = [];
    const prefs = new Map();
    const milestones = new Map();
    const writes = [];

    return {
        _state: { goals, sessions, plans, prefs, milestones, writes },
        goals: {
            async list(studentId) { await tick(); return clone(goals.filter(g => same(g.studentId, studentId)).slice(0, MAX_GOALS)); },
            async get(studentId, id) { await tick(); return clone(goals.find(g => same(g._id, id) && same(g.studentId, studentId)) ?? null); },
            async count(studentId) { await tick(); return goals.filter(g => same(g.studentId, studentId)).length; },
            async create(doc) {
                await tick();
                const now = new Date();
                const row = { _id: newId(), ...clone(doc), createdAt: now, updatedAt: now };
                goals.push(row);
                return clone(row);
            },
            async update(studentId, id, patch) {
                await tick();
                const row = goals.find(g => same(g._id, id) && same(g.studentId, studentId));
                if (!row) return null;
                Object.assign(row, clone(patch), { updatedAt: new Date() });
                return clone(row);
            },
            async remove(studentId, id) {
                await tick();
                const index = goals.findIndex(g => same(g._id, id) && same(g.studentId, studentId));
                if (index < 0) return false;
                goals.splice(index, 1);
                return true;
            },
        },
        sessions: {
            async insertOpen(doc) {
                await tick();
                if (sessions.some(s => same(s.studentId, doc.studentId) && s.startRequestId === doc.startRequestId)) {
                    throw new StoreConflict('DUPLICATE_START');
                }
                if (sessions.some(s => s.openLock && same(s.openLock, doc.studentId))) throw new StoreConflict('OPEN_SESSION_EXISTS');
                const row = { _id: newId(), ...clone(doc), openLock: String(doc.studentId) };
                sessions.push(row);
                writes.push({ op: 'insert', id: row._id });
                return clone(row);
            },
            async findOpen(studentId) {
                await tick();
                return clone(sessions.find(s => s.openLock && same(s.openLock, studentId)) ?? null);
            },
            async findByStartRequest(studentId, requestId) {
                await tick();
                return clone(sessions.find(s => same(s.studentId, studentId) && s.startRequestId === requestId) ?? null);
            },
            async get(studentId, id) {
                await tick();
                return clone(sessions.find(s => same(s._id, id) && same(s.studentId, studentId)) ?? null);
            },
            async replace(studentId, id, expectedVersion, next) {
                await tick();
                const row = sessions.find(s => same(s._id, id) && same(s.studentId, studentId) && s.version === expectedVersion);
                if (!row) return null;
                const { _id, studentId: _s, openLock: _l, ...fields } = clone(next);
                Object.assign(row, fields, { version: expectedVersion + 1 });
                if (['COMPLETED', 'ENDED_EARLY', 'EXPIRED'].includes(row.state)) delete row.openLock;
                writes.push({ op: 'replace', id: row._id, state: row.state });
                return clone(row);
            },
            async history(studentId, { after, limit }) {
                await tick();
                return clone(sessions.filter(s => same(s.studentId, studentId) && s.endedAt && (!after
                    || s.endedAt < after.endedAt || (+s.endedAt === +after.endedAt && s._id < after.id)))
                    .sort((a, b) => b.endedAt - a.endedAt || b._id.localeCompare(a._id)).slice(0, limit));
            },
            async closedBetween(studentId, from, to) {
                await tick();
                return clone(sessions.filter(s => same(s.studentId, studentId) && s.endedAt
                    && s.endedAt >= from && s.endedAt < to && s.creditedFocusMinutes > 0));
            },
            async lifetime(studentId) {
                await tick();
                const closed = sessions.filter(s => same(s.studentId, studentId) && s.endedAt);
                return {
                    recordedMinutes: closed.reduce((sum, s) => sum + s.creditedFocusMinutes, 0),
                    eligibleMinutes: closed.filter(s => s.rewardEligible).reduce((sum, s) => sum + s.creditedFocusMinutes, 0),
                    completedCount: closed.filter(s => s.state === 'COMPLETED').length,
                };
            },
        },
        plans: {
            async between(studentId, fromKey, toKey) {
                await tick();
                return clone(plans.filter(p => same(p.studentId, studentId) && p.date >= fromKey && p.date < toKey)
                    .sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute));
            },
            async create(doc) {
                await tick();
                if (doc.suggestionKey && plans.some(p => same(p.studentId, doc.studentId) && p.suggestionKey === doc.suggestionKey)) {
                    throw new StoreConflict('SUGGESTION_ALREADY_HANDLED');
                }
                const row = { _id: newId(), ...clone(doc) };
                plans.push(row);
                return clone(row);
            },
            async get(studentId, id) {
                await tick();
                return clone(plans.find(p => same(p._id, id) && same(p.studentId, studentId)) ?? null);
            },
            async remove(studentId, id) {
                await tick();
                const index = plans.findIndex(p => same(p._id, id) && same(p.studentId, studentId));
                if (index < 0) return false;
                plans.splice(index, 1);
                return true;
            },
        },
        preferences: {
            async get(studentId) { await tick(); return clone(prefs.get(String(studentId)) ?? null); },
            async save(studentId, values) {
                await tick();
                const row = { preferredSessionMinutes: 45, breakMinutes: 10, bufferMinutes: 15, availability: [],
                    ...prefs.get(String(studentId)), ...clone(values), studentId: String(studentId) };
                prefs.set(String(studentId), row);
                return clone(row);
            },
        },
        milestones: {
            async record(doc) {
                await tick();
                if (milestones.has(doc.idempotencyKey)) return { created: false };
                milestones.set(doc.idempotencyKey, clone(doc));
                return { created: true };
            },
        },
    };
}

// Controllable clock for deterministic server-authoritative timing.
export function createClock(start) {
    let current = new Date(start).getTime();
    const clock = () => new Date(current);
    clock.advance = minutes => { current += minutes * 60_000; };
    clock.set = value => { current = new Date(value).getTime(); };
    return clock;
}

// Fake academic context: never reads or writes real schedules.
export function createFakeAcademic({ courses = [], timetable = { status: 'unavailable', reason: 'No visible schedule.', slots: [] } } = {}) {
    const term = { id: 'a00000000000000000000001', academicYear: '2026/2027', season: 'WINTER' };
    return {
        async registeredCourses() { return { term, courses: clone(courses) }; },
        async timetable() { return clone(timetable); },
    };
}
