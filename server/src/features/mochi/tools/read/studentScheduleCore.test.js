import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTerm, requireStudent, normalizeSchedule, sessionsFor, freePeriods, scheduleProvenance,
    scheduleCard, courseCard } from './studentScheduleCore.js';

const ids = { owner: '1'.repeat(24), student: '2'.repeat(24), term: '3'.repeat(24),
    schedule: '4'.repeat(24), offering: '5'.repeat(24) };
const identity = { id: ids.owner, studentId: ids.student, actor: 'advising_student' };
const term = { _id: ids.term, academicYear: '2026/2027', season: 'WINTER',
    termStartDate: '2026-10-01', termEndDate: '2026-12-07',
    teachingStartDate: '2026-10-01', teachingEndDate: '2026-12-07' };
const slot = (i, day, startMinute, endMinute) => ({ slotId: String(i).padStart(24, '0'),
    type: 'LECTURE', groupNumber: 1, day, startMinute, endMinute, room: 'H1' });
const view = () => ({ schedule: { id: ids.schedule, studentId: ids.student, termId: ids.term,
    scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW', version: 1,
    courses: [{ courseOfferingId: ids.offering, courseCode: 'CS101', courseName: 'Programming',
        creditHours: 3, selectionType: 'MANDATORY', slots: [slot(1, 1, 540, 600),
            slot(2, 1, 590, 630), slot(3, 1, 630, 660), slot(4, 1, 720, 780),
            slot(5, 7, 540, 600)] }] } });
const normalized = () => normalizeSchedule(view(), identity, ids.term);

test('term resolution is inclusive of the last Cairo calendar day', async () => {
    const result = await resolveTerm(undefined, { listTerms: async () => [term], now: () => new Date('2026-12-07T19:00:00Z') });
    assert.equal(result.id, ids.term);
});
test('no active or overlapping active terms require clarification', async () => {
    for (const terms of [[], [term, { ...term, _id: '9'.repeat(24) }]]) {
        await assert.rejects(resolveTerm(undefined, { listTerms: async () => terms, now: () => new Date('2026-12-07') }),
            { code: 'TERM_SELECTION_REQUIRED' });
    }
});
test('explicit terms must exist', async () => {
    await assert.rejects(resolveTerm(ids.term, { getTerm: async () => null }), { code: 'NOT_FOUND' });
    assert.equal((await resolveTerm(ids.term, { getTerm: async () => term })).id, ids.term);
});
test('current authenticated student identity must still match actor and record', async () => {
    assert.deepEqual(await requireStudent(identity, async () => identity), identity);
    for (const actual of [null, { ...identity, studentId: '9'.repeat(24) }, { ...identity, actor: 'normal_student' }]) {
        await assert.rejects(requireStudent(identity, async () => actual), { code: 'FORBIDDEN' });
    }
    await assert.rejects(requireStudent({ ...identity, actor: 'advisor' }, async () => identity), { code: 'FORBIDDEN' });
});
test('advising review-ready and processed schedules visible, drafts and mismatched records hidden', () => {
    assert.equal(normalized().state, 'READY_FOR_STUDENT_REVIEW');
    const processed = view(); processed.schedule.state = 'PROCESSED';
    assert.equal(normalizeSchedule(processed, identity, ids.term).state, 'PROCESSED');
    const draft = view(); draft.schedule.state = 'DRAFT';
    assert.throws(() => normalizeSchedule(draft, identity, ids.term), { code: 'SCHEDULE_NOT_VISIBLE' });
    assert.throws(() => normalizeSchedule(view(), { ...identity, studentId: '9'.repeat(24) }, ids.term), { code: 'SCHEDULE_NOT_VISIBLE' });
    assert.throws(() => normalizeSchedule(view(), identity, '9'.repeat(24)), { code: 'SCHEDULE_NOT_VISIBLE' });
});
test('normal students can only see processed standard schedules', () => {
    const normal = { ...identity, actor: 'normal_student' };
    const record = view(); record.schedule.scheduleType = 'STANDARD';
    assert.throws(() => normalizeSchedule(record, normal, ids.term), { code: 'SCHEDULE_NOT_VISIBLE' });
    record.schedule.state = 'PROCESSED';
    assert.equal(normalizeSchedule(record, normal, ids.term).scheduleType, 'STANDARD');
    assert.throws(() => normalizeSchedule(view(), normal, ids.term), { code: 'SCHEDULE_NOT_VISIBLE' });
});
test('real slot IDs and Monday=1 / Sunday=7 are preserved', () => {
    const rows = sessionsFor(normalized());
    assert.equal(rows[0].dayName, 'Monday');
    assert.equal(rows[0].startTime, '09:00');
    assert.equal(rows[0].slotId, slot(1, 1, 540, 600).slotId);
    assert.equal(rows.at(-1).dayName, 'Sunday');
});
test('merge overlapping and touching sessions before finding gaps', () => {
    const result = freePeriods(normalized());
    assert.equal(result.status, 'available');
    assert.deepEqual(result.intervals, [{ day: 1, dayName: 'Monday', startMinute: 660, endMinute: 720,
        startTime: '11:00', endTime: '12:00', durationMinutes: 60 }]);
    assert.deepEqual(result.daysWithoutScheduledClasses, ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
});
test('empty or partially assigned schedule is not verified free time', () => {
    const empty = normalized(); empty.courses = [];
    assert.equal(freePeriods(empty).status, 'unavailable');
    const incomplete = normalized(); incomplete.courses.push({ ...incomplete.courses[0], slots: [] });
    assert.deepEqual(freePeriods(incomplete).intervals, []);
    assert.equal(freePeriods(incomplete).status, 'unavailable');
});
test('malformed session fails closed', () => {
    const bad = view(); bad.schedule.courses[0].slots[0].endMinute = 1;
    assert.throws(() => normalizeSchedule(bad, identity, ids.term), { code: 'SCHEDULE_DATA_INCONSISTENT' });
});
test('provenance is record-specific and invalidated by changed slot, version or actor', () => {
    const schedule = normalized();
    const ref = scheduleProvenance(identity, schedule, term).references[0];
    assert.equal(ref.recordId, ids.schedule);
    assert.ok(ref.permission.length <= 100);
    assert.notEqual(ref.permission, scheduleProvenance(identity, { ...schedule, version: 2 }, term).references[0].permission);
    const changed = normalized(); changed.courses[0].slots[0].startMinute++;
    assert.notEqual(ref.permission, scheduleProvenance(identity, changed, term).references[0].permission);
    assert.notEqual(ref.permission, scheduleProvenance({ ...identity, actor: 'normal_student' }, schedule, term).references[0].permission);
});
test('cards contain only approved logical navigation targets and safe term IDs', () => {
    const dtoTerm = { id: ids.term };
    const [card] = scheduleCard(normalized(), dtoTerm);
    assert.deepEqual(card.navigation, { target: 'MY_SCHEDULE', params: { termId: ids.term } });
    assert.equal(card.data.sessions[0].course, 'CS101');
    const [courses] = courseCard([{ code: 'CS101', name: 'Programming', creditHours: 3 }], dtoTerm);
    assert.equal(courses.navigation.target, 'MY_COURSES');
    assert.equal(courses.data.courses[0].credits, 3);
});

test('schedule card accommodates a fourteen-session week without truncating it', () => {
    const raw = view();
    raw.schedule.courses[0].slots = Array.from({ length: 14 }, (_, i) => slot(i + 1, i % 7 + 1, i < 7 ? 480 : 600, i < 7 ? 540 : 660));
    const schedule = normalizeSchedule(raw, identity, ids.term);
    assert.equal(scheduleCard(schedule, { id: ids.term })[0].data.sessions.length, 14);
});
