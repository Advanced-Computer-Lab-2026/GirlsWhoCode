import assert from 'node:assert/strict';
import test from 'node:test';
import { focusMs, LIMITS, newSession, settle, transition } from '../src/features/mochi-world/sessionPolicy.js';
import { generateSuggestions, mergeIntervals, subtractIntervals } from '../src/features/mochi-world/planner.js';
import { cairoDateKey, cairoDayRange, cairoWeekRange } from '../src/features/mochi-world/time.js';

const T0 = new Date('2026-12-09T08:00:00Z');
const at = minutes => new Date(T0.getTime() + minutes * 60_000);
const start = (plannedMinutes = 30) => newSession({ studentId: 's', plannedMinutes, now: T0, startRequestId: 'req-00001' });

test('focus time excludes paused and break time across repeated pause/resume', () => {
    let s = start(60);
    s = transition(s, 'pause', at(10));
    s = transition(s, 'resume', at(25));
    s = transition(s, 'break', at(35), { breakMinutes: 5 });
    s = transition(s, 'resume', at(41));
    for (let i = 0; i < 5; i += 1) {
        s = transition(s, 'pause', at(41 + i * 2));
        s = transition(s, 'resume', at(42 + i * 2));
    }
    // Focus: 10 + 10 + (51-41 - 5 one-minute pauses = 5) = 25 minutes at minute 51.
    assert.equal(focusMs(s, at(51)), 25 * 60_000);
    assert.equal(s.pausedMs, (15 + 5) * 60_000);
    assert.equal(s.breakMs, 6 * 60_000);
    assert.equal(s.interruptionCount, 7);
});

test('invalid transitions and durations are rejected', () => {
    assert.throws(() => newSession({ studentId: 's', plannedMinutes: 4, now: T0, startRequestId: 'x' }), { code: 'INVALID_DURATION' });
    assert.throws(() => newSession({ studentId: 's', plannedMinutes: 181, now: T0, startRequestId: 'x' }), { code: 'INVALID_DURATION' });
    assert.throws(() => newSession({ studentId: 's', plannedMinutes: 30.5, now: T0, startRequestId: 'x' }), { code: 'INVALID_DURATION' });
    const s = start();
    assert.throws(() => transition(s, 'resume', at(1)), { code: 'INVALID_TRANSITION' });
    assert.throws(() => transition(s, 'break', at(1), { breakMinutes: 31 }), { code: 'INVALID_DURATION' });
    const paused = transition(s, 'pause', at(1));
    assert.throws(() => transition(paused, 'pause', at(2)), { code: 'INVALID_TRANSITION' });
    assert.throws(() => transition(s, 'complete', at(10)), { code: 'SESSION_NOT_FINISHED' });
});

test('early end credits only recorded focus minutes and is not reward eligible', () => {
    let s = transition(start(30), 'pause', at(12.5));
    s = transition(s, 'end', at(20));
    assert.equal(s.state, 'ENDED_EARLY');
    assert.equal(s.creditedFocusMinutes, 12);
    assert.equal(s.rewardEligible, false);
    assert.equal(s.pausedMs, 7.5 * 60_000);
    assert.throws(() => transition(s, 'resume', at(21)), { code: 'SESSION_CLOSED' });
});

test('completion credits at most the planned time and ending after target completes', () => {
    const s = transition(start(30), 'complete', at(31));
    assert.equal(s.state, 'COMPLETED');
    assert.equal(s.creditedFocusMinutes, 30);
    assert.equal(s.rewardEligible, true);
    assert.equal(transition(start(30), 'end', at(30)).state, 'COMPLETED');
    assert.equal(transition(start(10), 'complete', at(10)).rewardEligible, false, 'short sessions are never reward eligible');
});

test('unattended sessions expire with bounded credit and no reward eligibility', () => {
    const running = settle(start(30), at(30 + LIMITS.COMPLETION_GRACE_MINUTES + 1));
    assert.equal(running.state, 'EXPIRED');
    assert.equal(running.creditedFocusMinutes, 30);
    assert.equal(running.rewardEligible, false);
    assert.equal(+running.endedAt, +at(30));
    // Twelve hours later the credit is still capped at the plan.
    assert.equal(settle(start(30), at(720)).creditedFocusMinutes, 30);
    const paused = settle(transition(start(30), 'pause', at(5)), at(5 + LIMITS.MAX_INTERRUPTION_MINUTES + 1));
    assert.equal(paused.state, 'EXPIRED');
    assert.equal(paused.creditedFocusMinutes, 5);
    assert.equal(paused.endReason, 'PAUSE_TIMEOUT');
    const withinGrace = start(30);
    assert.equal(settle(withinGrace, at(40)), withinGrace, 'nothing expires inside the grace period');
});

test('interval helpers merge overlaps and subtract blockers', () => {
    assert.deepEqual(mergeIntervals([{ start: 30, end: 60 }, { start: 0, end: 40 }, { start: 70, end: 80 }]),
        [{ start: 0, end: 60 }, { start: 70, end: 80 }]);
    assert.deepEqual(subtractIntervals([{ start: 0, end: 100 }], [{ start: 20, end: 30 }, { start: 90, end: 120 }]),
        [{ start: 0, end: 20 }, { start: 30, end: 90 }]);
});

test('Africa/Cairo day and week boundaries, including DST', () => {
    // December: UTC+2. Monday 2026-12-07 00:00 Cairo = 2026-12-06T22:00Z.
    const week = cairoWeekRange(T0);
    assert.equal(week.start.toISOString(), '2026-12-06T22:00:00.000Z');
    assert.equal(week.end.toISOString(), '2026-12-13T22:00:00.000Z');
    assert.equal(cairoDateKey(new Date('2026-12-06T21:59:00Z')), '2026-12-06');
    assert.equal(cairoDateKey(new Date('2026-12-06T22:00:00Z')), '2026-12-07');
    // July (Egyptian summer time, UTC+3).
    assert.equal(cairoDayRange(new Date('2026-07-01T12:00:00Z')).start.toISOString(), '2026-06-30T21:00:00.000Z');
});

const MON_0700 = new Date('2026-12-07T05:00:00Z'); // Monday 07:00 Cairo
const prefs = { preferredSessionMinutes: 45, breakMinutes: 10, bufferMinutes: 15, availability: [] };
const weekly = { goalId: 'g1', title: 'Study', period: 'WEEKLY', targetMinutes: 600, remainingMinutes: 600, courseOfferingId: null, courseCode: null };
const deepFreeze = value => { Object.values(value).forEach(v => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(value); };

test('planner respects overlapping slots, transition buffers and breaks without modifying the timetable', () => {
    const timetable = deepFreeze({ status: 'available', slots: [
        { day: 1, startMinute: 510, endMinute: 600 }, { day: 1, startMinute: 570, endMinute: 660 }, // overlap 08:30-11:00
        { day: 1, startMinute: 780, endMinute: 870 },
    ] });
    const snapshot = JSON.stringify(timetable);
    const result = generateSuggestions({ now: MON_0700, timetable, demands: [weekly], preferences: prefs });
    assert.equal(JSON.stringify(timetable), snapshot);
    const monday = result.suggestions.filter(s => s.date === '2026-12-07');
    assert.deepEqual(monday.map(s => [s.startMinute, s.endMinute]), [[675, 720], [730, 765]]);
    for (const s of monday) {
        for (const slot of timetable.slots) {
            assert.ok(s.endMinute <= slot.startMinute - 15 || s.startMinute >= slot.endMinute + 15, 'respects buffer');
        }
    }
    assert.ok(result.timetableVerified);
    assert.ok(monday.every(s => s.source === 'TIMETABLE_GAP'));
});

test('planner never treats missing timetable data as free time', () => {
    const result = generateSuggestions({ now: MON_0700, timetable: { status: 'unavailable', reason: 'none', slots: [] },
        demands: [weekly], preferences: prefs });
    assert.equal(result.suggestions.length, 0);
    assert.equal(result.status, 'INSUFFICIENT_TIME');
    assert.equal(result.timetableVerified, false);
    const declared = generateSuggestions({ now: MON_0700, timetable: { status: 'unavailable', slots: [] }, demands: [weekly],
        preferences: { ...prefs, availability: [{ day: 2, startMinute: 600, endMinute: 690 }] } });
    assert.ok(declared.suggestions.length > 0);
    assert.ok(declared.suggestions.every(s => s.source === 'DECLARED_AVAILABILITY' && s.day === 2));
});

test('planner reports insufficient time and skips times already past', () => {
    const tight = { status: 'available', slots: [{ day: 1, startMinute: 480, endMinute: 600 }, { day: 1, startMinute: 640, endMinute: 700 }] };
    const result = generateSuggestions({ now: MON_0700, timetable: tight, demands: [weekly], preferences: prefs });
    assert.equal(result.suggestions.length, 0, '40 minute gap minus two 15 minute buffers is too short');
    assert.equal(result.status, 'INSUFFICIENT_TIME');
    const late = generateSuggestions({ now: new Date('2026-12-07T09:30:00Z'), // 11:30 Cairo, inside the gap
        timetable: { status: 'available', slots: [{ day: 1, startMinute: 510, endMinute: 600 }, { day: 1, startMinute: 780, endMinute: 870 }] },
        demands: [weekly], preferences: prefs });
    assert.ok(late.suggestions.filter(s => s.date === '2026-12-07').every(s => s.startMinute >= 695));
    assert.equal(generateSuggestions({ now: MON_0700, timetable: tight, demands: [], preferences: prefs }).status, 'NO_GOALS');
});
