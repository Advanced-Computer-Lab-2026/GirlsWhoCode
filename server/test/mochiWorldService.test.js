import assert from 'node:assert/strict';
import test from 'node:test';
import { createMochiWorldService } from '../src/features/mochi-world/service.js';
import { createClock, createFakeAcademic, createMemoryStore } from './helpers/mochiWorldMemoryStore.js';

// Uses an in-memory store and fake academic context: no database is touched.
const S1 = { id: 'u00000000000000000000001', studentId: 'b00000000000000000000001', actor: 'normal_student' };
const S2 = { id: 'u00000000000000000000002', studentId: 'b00000000000000000000002', actor: 'advising_student' };
const C1 = 'c00000000000000000000001';
const C2 = 'c00000000000000000000002';
const NOT_REGISTERED = 'c00000000000000000000099';
const courses = [{ courseOfferingId: C1, code: 'CSEN 701', name: 'Embedded Systems', creditHours: 4 },
    { courseOfferingId: C2, code: 'CSEN 702', name: 'Microprocessors', creditHours: 4 }];

function setup(start = '2026-12-09T08:00:00Z', academicOptions = { courses }) {
    const store = createMemoryStore();
    const clock = createClock(start);
    const service = createMochiWorldService({ store, clock, academic: createFakeAcademic(academicOptions) });
    return { store, clock, service };
}
let seq = 0;
const rid = () => `request-${String(seq += 1).padStart(6, '0')}`;
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

test('goals: creation, validation against registered courses, editing, deletion and isolation', async () => {
    const { service } = setup();
    await rejects(service.createGoal(S1, { title: 'X', courseOfferingId: NOT_REGISTERED, period: 'WEEKLY', targetMinutes: 60 }),
        'MOCHI_WORLD_COURSE_NOT_REGISTERED');
    const general = await service.createGoal(S1, { title: 'Read daily', courseOfferingId: null, period: 'DAILY', targetMinutes: 60 });
    const course = await service.createGoal(S1, { title: 'Embedded', courseOfferingId: C1, period: 'WEEKLY', targetMinutes: 300 });
    assert.equal(course.courseCode, 'CSEN 701');
    assert.equal(general.progressMinutes, 0);
    await rejects(service.updateGoal(S1, general.id, { targetMinutes: 900 }), 'MOCHI_WORLD_INVALID');
    const updated = await service.updateGoal(S1, course.id, { title: 'Embedded labs', targetMinutes: 240 });
    assert.equal(updated.title, 'Embedded labs');
    await rejects(service.updateGoal(S1, course.id, { courseOfferingId: NOT_REGISTERED }), 'MOCHI_WORLD_COURSE_NOT_REGISTERED');
    // Another student can neither see, edit nor delete these goals.
    assert.deepEqual(await service.listGoals(S2), []);
    await rejects(service.updateGoal(S2, course.id, { title: 'stolen' }), 'MOCHI_WORLD_NOT_FOUND');
    await rejects(service.deleteGoal(S2, course.id), 'MOCHI_WORLD_NOT_FOUND');
    assert.deepEqual(await service.deleteGoal(S1, general.id), { deleted: true });
    assert.equal((await service.listGoals(S1)).length, 1);
});

test('sessions: concurrent starts from two tabs create exactly one open session', async () => {
    const { service, store } = setup();
    const results = await Promise.allSettled([
        service.startSession(S1, { requestId: rid(), plannedMinutes: 30 }),
        service.startSession(S1, { requestId: rid(), plannedMinutes: 45 }),
        service.startSession(S1, { requestId: rid(), plannedMinutes: 25 }),
    ]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.ok(results.filter(r => r.status === 'rejected').every(r => r.reason.code === 'MOCHI_WORLD_SESSION_ACTIVE'));
    assert.equal(store._state.sessions.length, 1);
    // A different student is unaffected.
    await service.startSession(S2, { requestId: rid(), plannedMinutes: 30 });
});

test('sessions: duplicate start requests are idempotent', async () => {
    const { service, store } = setup();
    const requestId = rid();
    const [a, b] = await Promise.all([
        service.startSession(S1, { requestId, plannedMinutes: 30 }),
        service.startSession(S1, { requestId, plannedMinutes: 30 }),
    ]);
    assert.equal(a.session.id, b.session.id);
    const again = await service.startSession(S1, { requestId, plannedMinutes: 30 });
    assert.equal(again.replayed, true);
    assert.equal(store._state.sessions.length, 1);
});

test('sessions: stale versions from another tab are rejected; duplicate completion never double credits', async () => {
    const { service, clock, store } = setup();
    const { session } = await service.startSession(S1, { requestId: rid(), plannedMinutes: 30, courseOfferingId: C1 });
    clock.advance(5);
    const pauses = await Promise.allSettled([
        service.actOnSession(S1, session.id, 'pause', { expectedVersion: 0 }),
        service.actOnSession(S1, session.id, 'pause', { expectedVersion: 0 }),
    ]);
    assert.equal(pauses.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(pauses.find(r => r.status === 'rejected').reason.code, 'MOCHI_WORLD_SESSION_CHANGED');
    clock.advance(10);
    const resumed = await service.actOnSession(S1, session.id, 'resume', { expectedVersion: 1 });
    clock.advance(25);
    const completions = await Promise.all([
        service.actOnSession(S1, session.id, 'complete', { expectedVersion: resumed.session.version }),
        service.actOnSession(S1, session.id, 'complete', { expectedVersion: resumed.session.version }),
    ]);
    assert.ok(completions.every(r => r.session.state === 'COMPLETED' && r.session.creditedFocusMinutes === 30));
    assert.equal(completions.filter(r => r.alreadyCompleted).length, 1);
    const repeat = await service.actOnSession(S1, session.id, 'complete', { expectedVersion: 0 });
    assert.equal(repeat.alreadyCompleted, true);
    assert.equal(store._state.milestones.size, 1, 'exactly one reward milestone');
    const stats = await service.stats(S1);
    assert.equal(stats.weekMinutes, 30);
    assert.equal(stats.lifetime.completedCount, 1);
    assert.equal(stats.lifetime.eligibleMinutes, 30);
});

test('sessions: refresh/reconnect returns the same server-computed state; history is private', async () => {
    const { service, clock } = setup();
    const { session } = await service.startSession(S1, { requestId: rid(), plannedMinutes: 60 });
    clock.advance(12);
    const reloaded = await service.activeSession(S1);
    assert.equal(reloaded.session.id, session.id);
    assert.equal(reloaded.session.focusMs, 12 * 60_000);
    assert.equal((await service.activeSession(S2)).session, null);
    await rejects(service.actOnSession(S2, session.id, 'pause', { expectedVersion: 0 }), 'MOCHI_WORLD_NOT_FOUND');
    const broke = await service.actOnSession(S1, session.id, 'break', { expectedVersion: 0, breakMinutes: 5 });
    clock.advance(5);
    await service.actOnSession(S1, session.id, 'resume', { expectedVersion: broke.session.version });
    clock.advance(3);
    const ended = await service.actOnSession(S1, session.id, 'end', { expectedVersion: 2 });
    assert.equal(ended.session.state, 'ENDED_EARLY');
    assert.equal(ended.session.creditedFocusMinutes, 15, 'break minutes excluded');
    assert.equal(ended.session.breakMs, 5 * 60_000);
    assert.equal((await service.history(S1, { limit: 20 })).sessions.length, 1);
    assert.equal((await service.history(S2, { limit: 20 })).sessions.length, 0);
});

test('sessions: excessively long unattended sessions expire, release the lock and grant no reward', async () => {
    const { service, clock, store } = setup();
    const { session } = await service.startSession(S1, { requestId: rid(), plannedMinutes: 180 });
    clock.advance(60 * 24);
    const active = await service.activeSession(S1);
    assert.equal(active.session, null);
    assert.equal(active.expired.state, 'EXPIRED');
    assert.equal(active.expired.creditedFocusMinutes, 180);
    assert.equal(store._state.milestones.size, 0);
    await rejects(service.actOnSession(S1, session.id, 'complete', { expectedVersion: 1 }), 'MOCHI_WORLD_SESSION_CLOSED');
    const next = await service.startSession(S1, { requestId: rid(), plannedMinutes: 30 });
    assert.equal(next.session.state, 'ACTIVE');
    await rejects(service.startSession(S1, { requestId: rid(), plannedMinutes: 30, courseOfferingId: NOT_REGISTERED }),
        'MOCHI_WORLD_SESSION_ACTIVE');
});

test('sessions: course attribution is validated and goal course is inherited', async () => {
    const { service } = setup();
    await rejects(service.startSession(S1, { requestId: rid(), plannedMinutes: 30, courseOfferingId: NOT_REGISTERED }),
        'MOCHI_WORLD_COURSE_NOT_REGISTERED');
    const goal = await service.createGoal(S1, { title: 'Micro', courseOfferingId: C2, period: 'WEEKLY', targetMinutes: 120 });
    await rejects(service.startSession(S1, { requestId: rid(), plannedMinutes: 30, goalId: goal.id, courseOfferingId: C1 }),
        'MOCHI_WORLD_GOAL_COURSE_MISMATCH');
    const { session } = await service.startSession(S1, { requestId: rid(), plannedMinutes: 30, goalId: goal.id });
    assert.equal(session.courseOfferingId, C2);
});

async function runSession(service, clock, identity, { minutes, courseOfferingId = null, endAt }) {
    clock.set(new Date(new Date(endAt).getTime() - minutes * 60_000));
    const { session } = await service.startSession(identity, { requestId: rid(), plannedMinutes: minutes, courseOfferingId });
    clock.set(endAt);
    return service.actOnSession(identity, session.id, 'complete', { expectedVersion: 0 });
}

test('statistics: course attribution, weekly totals, Cairo boundaries and goal progress', async () => {
    const { service, clock } = setup();
    const goal = await service.createGoal(S1, { title: 'Embedded', courseOfferingId: C1, period: 'WEEKLY', targetMinutes: 120 });
    const daily = await service.createGoal(S1, { title: 'Daily', courseOfferingId: null, period: 'DAILY', targetMinutes: 60 });
    // Sunday 23:59 Cairo (previous week) vs Monday 00:01 Cairo (this week).
    await runSession(service, clock, S1, { minutes: 30, courseOfferingId: C1, endAt: '2026-12-06T21:59:00Z' });
    await runSession(service, clock, S1, { minutes: 30, courseOfferingId: C1, endAt: '2026-12-06T22:31:00Z' });
    await runSession(service, clock, S1, { minutes: 45, courseOfferingId: C2, endAt: '2026-12-08T10:00:00Z' });
    await runSession(service, clock, S1, { minutes: 20, endAt: '2026-12-09T07:00:00Z' }); // today, general
    // An early-ended session with pauses counts only focus time.
    clock.set('2026-12-09T07:10:00Z');
    const { session } = await service.startSession(S1, { requestId: rid(), plannedMinutes: 60, courseOfferingId: C1 });
    clock.advance(10);
    await service.actOnSession(S1, session.id, 'pause', { expectedVersion: 0 });
    clock.advance(20);
    await service.actOnSession(S1, session.id, 'end', { expectedVersion: 1 });
    await runSession(service, clock, S2, { minutes: 60, courseOfferingId: C1, endAt: '2026-12-09T06:00:00Z' });

    clock.set('2026-12-09T08:00:00Z');
    const stats = await service.stats(S1);
    assert.equal(stats.weekMinutes, 30 + 45 + 20 + 10);
    assert.equal(stats.todayMinutes, 30);
    assert.equal(stats.weekCompletedSessions, 3);
    assert.deepEqual(stats.byCourse.map(c => [c.courseCode, c.minutes]), [['CSEN 702', 45], ['CSEN 701', 40], [null, 20]]);
    assert.equal(stats.byDay.find(d => d.date === '2026-12-07').minutes, 30);
    assert.equal(stats.lifetime.recordedMinutes, 30 + 30 + 45 + 20 + 10);
    assert.equal(stats.lifetime.eligibleMinutes, 30 + 30 + 45 + 20, 'early-ended time is recorded but not eligible');
    const goals = Object.fromEntries(stats.goals.map(g => [g.id, g]));
    assert.equal(goals[goal.id].progressMinutes, 40);
    assert.equal(goals[goal.id].remainingMinutes, 80);
    assert.equal(goals[daily.id].progressMinutes, 30);
    assert.equal(stats.remainingTargetMinutes, 80 + 30);
});

test('suggestions read the timetable only and accepted plans cannot overlap classes', async () => {
    const timetable = Object.freeze({ status: 'available', slots: Object.freeze([
        Object.freeze({ day: 3, startMinute: 600, endMinute: 690 }), Object.freeze({ day: 3, startMinute: 840, endMinute: 930 }),
    ]) });
    const { service, store } = setup('2026-12-09T06:00:00Z', { courses, timetable }); // Wed 08:00 Cairo
    assert.equal((await service.suggestions(S1)).status, 'NO_GOALS');
    await service.createGoal(S1, { title: 'Embedded', courseOfferingId: C1, period: 'WEEKLY', targetMinutes: 90 });
    const result = await service.suggestions(S1);
    const first = result.suggestions[0];
    assert.deepEqual([first.date, first.startMinute, first.endMinute], ['2026-12-09', 705, 750]);
    await rejects(service.acceptPlanItem(S1, { date: '2026-12-09', startMinute: 660, endMinute: 720 }), 'MOCHI_WORLD_PLAN_CONFLICT');
    const accepted = await service.acceptPlanItem(S1, { suggestionKey: first.key, date: first.date,
        startMinute: first.startMinute, endMinute: first.endMinute, goalId: first.goalId });
    await rejects(service.acceptPlanItem(S1, { suggestionKey: first.key, date: first.date,
        startMinute: first.startMinute, endMinute: first.endMinute }), 'MOCHI_WORLD_SUGGESTION_HANDLED');
    const second = (await service.suggestions(S1)).suggestions[0];
    assert.notEqual(second.key, first.key);
    await service.dismissSuggestion(S1, { suggestionKey: second.key, date: second.date,
        startMinute: second.startMinute, endMinute: second.endMinute });
    assert.ok(!(await service.suggestions(S1)).suggestions.some(s => s.key === second.key));
    assert.equal((await service.plan(S1)).length, 1);
    assert.equal((await service.plan(S2)).length, 0);
    await rejects(service.removePlanItem(S2, accepted.item.id), 'MOCHI_WORLD_NOT_FOUND');
    // Starting focus from the accepted plan item takes its goal and course.
    await rejects(service.startSession(S2, { requestId: 'from-plan-other', plannedMinutes: 45, planItemId: accepted.item.id }),
        'MOCHI_WORLD_NOT_FOUND');
    const { session } = await service.startSession(S1, { requestId: 'from-plan-0001', plannedMinutes: 45,
        planItemId: accepted.item.id, goalId: null, courseOfferingId: null });
    assert.deepEqual([session.planItemId, session.goalId, session.courseOfferingId], [accepted.item.id, first.goalId, C1]);
    assert.equal(timetable.slots.length, 2);
    assert.ok(store._state.writes.every(w => w.op === 'insert' || w.op === 'replace'));
});

test('history: compound cursor pages through sessions that ended in the same millisecond', async () => {
    const { service, clock } = setup();
    for (let i = 0; i < 5; i += 1) await runSession(service, clock, S1, { minutes: 20, endAt: '2026-12-09T07:00:00Z' });
    const seen = [];
    let cursor;
    do {
        const page = await service.history(S1, { cursor, limit: 2 });
        seen.push(...page.sessions.map(s => s.id));
        cursor = page.nextCursor ?? undefined;
    } while (cursor);
    assert.equal(seen.length, 5);
    assert.equal(new Set(seen).size, 5);
    await rejects(service.history(S1, { cursor: 'bm90LWEtY3Vyc29y', limit: 2 }), 'MOCHI_WORLD_INVALID');
});