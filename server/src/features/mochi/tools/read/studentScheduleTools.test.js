import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolRegistry } from '../../agent/toolRegistry.js';
import { toolResultSchema } from '../../toolContracts.js';
import { provenanceSchema } from '../../history/schemas.js';
import { studentScheduleTools as readTools } from './studentScheduleTools.js';
import { createStudentScheduleTools } from './studentScheduleTools.js';

const id = n => String(n).repeat(24);
const context = { id: id(1), actor: 'advising_student', studentId: id(2), conversationId: id(3) };
const term = { _id: id(4), academicYear: '2026/2027', season: 'WINTER', termStartDate: '2026-10-01',
    termEndDate: '2027-01-15', teachingStartDate: '2026-10-01', teachingEndDate: '2027-01-15' };
const course = { courseOfferingId: id(5), courseCode: 'CS101', courseName: 'Programming', creditHours: 3,
    selectionType: 'MANDATORY', slots: [ { slotId: id(6), type: 'LECTURE', groupNumber: 1,
        day: 1, startMinute: 540, endMinute: 600, room: 'H1' }, { slotId: id(7), type: 'LAB',
        groupNumber: 1, day: 1, startMinute: 660, endMinute: 720, room: 'L1' } ] };
function fixture(actor = 'advising_student') {
    const auth = { ...context, actor };
    let identity = { id: auth.id, studentId: auth.studentId, actor };
    let record = { id: id(8), studentId: auth.studentId, termId: id(4), version: 1,
        scheduleType: actor === 'normal_student' ? 'STANDARD' : 'ADVISING',
        state: actor === 'normal_student' ? 'PROCESSED' : 'READY_FOR_STUDENT_REVIEW',
        courses: [structuredClone(course)] };
    const runtime = createStudentScheduleTools({
        resolveIdentity: async () => identity,
        getTerm: async termId => termId === id(4) ? term : null,
        listTerms: async () => [term],
        now: () => new Date('2026-12-07'),
        readSchedule: async input => {
            assert.equal(input.studentId, auth.studentId);
            assert.equal(input.currentStudentId, auth.studentId);
            assert.equal(input.academicTermId, id(4));
            if (!record) throw Object.assign(new Error('not found'), { code: 'SCHEDULE_NOT_FOUND' });
            return { schedule: structuredClone(record) };
        },
        readRegistered: async () => ({ courses: [{ courseId: id(9), courseOfferingId: id(5),
            code: 'CS101', name: 'Programming', creditHours: 3 }], totalRegisteredCreditHours: 3, scheduleState: record.state }),
        findSchedule: async recordId => recordId === record?.id ? { studentId: record.studentId, academicTermId: record.termId } : null,
    });
    const registry = createToolRegistry(runtime.tools);
    return { runtime, registry, auth, execute: (name, args = {}, ctx = auth) =>
        registry.execute({ name, arguments: JSON.stringify(args) }, ctx),
        setIdentity: value => { identity = value; }, setRecord: value => { record = value; },
        getRecord: () => record };
}
test('student schedule tool array registers exactly the three Req. 133 tools for both student roles', () => {
    const registry = createToolRegistry(readTools);
    const expected = ['get_my_schedule', 'get_my_registered_courses', 'get_my_free_periods'];
    for (const role of ['normal_student', 'advising_student']) {
        assert.deepEqual(registry.listForActor(role).map(t => t.function.name), expected);
    }
    for (const role of ['advisor', 'coordinator', 'administrator']) assert.deepEqual(registry.listForActor(role), []);
});
for (const actor of ['normal_student', 'advising_student']) {
    test(`${actor}: all read tools return validated records, cards, provenance and no pending actions`, async () => {
        const f = fixture(actor);
        const schedule = await f.execute('get_my_schedule');
        const courses = await f.execute('get_my_registered_courses');
        const periods = await f.execute('get_my_free_periods');
        for (const result of [schedule, courses, periods]) {
            assert.equal(result.success, true);
            assert.ok(toolResultSchema.safeParse(result).success);
            assert.ok(provenanceSchema.safeParse(result.data.provenance).success);
            assert.equal(result.pendingAction, null);
            assert.equal(result.data.scheduleId, id(8));
        }
        assert.equal(schedule.data.sessions[0].slotId, id(6));
        assert.equal(courses.data.courses[0].courseId, id(9));
        assert.equal(courses.data.totalRegisteredCreditHours, 3);
        assert.equal(periods.data.intervals[0].durationMinutes, 60);
    });
}
test('reject malformed inputs, unknown terms, other students and staff', async () => {
    const f = fixture();
    for (const args of [{ studentId: id(9) }, { termId: 'bad' }]) {
        assert.equal((await f.execute('get_my_schedule', args)).error.code, 'VALIDATION_ERROR');
    }
    assert.equal((await f.execute('get_my_schedule', { termId: id(9) })).error.code, 'NOT_FOUND');
    assert.equal((await f.execute('get_my_schedule', {}, { ...context, studentId: id(9) })).error.code, 'FORBIDDEN');
    assert.equal((await f.execute('get_my_schedule', {}, { ...context, actor: 'advisor' })).error.code, 'FORBIDDEN');
});
test('all tools hide drafts and missing schedules', async () => {
    const f = fixture();
    f.getRecord().state = 'DRAFT';
    for (const tool of readTools) assert.equal((await f.execute(tool.name)).success, false);
    f.setRecord(null);
    for (const tool of readTools) assert.equal((await f.execute(tool.name)).error.code, 'SCHEDULE_NOT_FOUND');
});
test('history permission fails closed after role changes, reopening or timetable modification', async () => {
    const f = fixture();
    const { data } = await f.execute('get_my_schedule');
    const request = { ownerId: context.id, conversationId: context.conversationId, reference: data.provenance.references[0] };
    assert.equal(await f.runtime.revalidatePermission(request), true);
    f.getRecord().version++;
    assert.equal(await f.runtime.revalidatePermission(request), false);
    f.getRecord().version--;
    f.getRecord().state = 'DRAFT';
    assert.equal(await f.runtime.revalidatePermission(request), false);
    f.getRecord().state = 'READY_FOR_STUDENT_REVIEW';
    f.setIdentity(null);
    assert.equal(await f.runtime.revalidatePermission(request), false);
});
