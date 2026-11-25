import test from 'node:test';
import assert from 'node:assert/strict';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { getStudentScheduleView } from '../src/services/studentScheduleService.js';

const studentId = '111111111111111111111111';
const academicTermId = '222222222222222222222222';

function fixture(t, studentType, state, scheduleType) {
    const slots = ['LECTURE', 'TUTORIAL', 'LAB'].map((type, index) => ({
        _id: String(index + 3).repeat(24), type, groupNumber: 1,
        day: index + 1, startTime: '09:00', endTime: '10:00', room: `Room ${index + 1}`,
    }));
    const schedule = { _id: '999999999999999999999999', academicTermId, scheduleType,
        state, version: 1, courseAssignments: [{ selectionType: 'MANDATORY',
            assignedSlotIds: slots.map(slot => slot._id), courseOfferingId: {
                _id: '888888888888888888888888', academicTermId, slots,
                courseId: { courseCode: 'TEST 101', name: 'Test course', creditHours: 4 },
            } }],
    };
    t.mock.method(Student, 'findById', () => ({select: () => ({lean: async () => ({_id:studentId, studentType, studentNumber:'TEST'})})}));
    t.mock.method(Schedule, 'findOne', query => {
        assert.deepEqual(query, {studentId, academicTermId});
        return {populate: () => ({lean: async () => schedule})};
    });
    return schedule;
}

for (const actor of ['normal_student', 'advising_student', 'advisor', 'coordinator', 'administrator']) {
    for (const state of ['DRAFT', 'READY_FOR_STUDENT_REVIEW', 'PROCESSED']) {
        test(`${actor}: ${state} state visibility in the actual schedule-view service`, async t => {
            const normal = actor === 'normal_student';
            fixture(t, normal ? 'NORMAL' : 'ADVISING', state, normal ? 'STANDARD' : 'ADVISING');
            const args = {actor, currentStudentId:studentId, studentId, academicTermId};
            const hidden = normal ? state !== 'PROCESSED' : actor === 'advising_student' && state === 'DRAFT';
            if (hidden) {
                await assert.rejects(getStudentScheduleView(args), {code:'SCHEDULE_NOT_VISIBLE'});
            } else {
                const result = await getStudentScheduleView(args);
                assert.equal(result.schedule.state, state);
                assert.equal(result.schedule.studentId, studentId);
                assert.equal(result.schedule.termId, academicTermId);
                assert.deepEqual(result.schedule.daysOff, [4,5,6,7]);
                assert.deepEqual(result.schedule.courses[0].slots.map(slot => slot.type), ['LECTURE','TUTORIAL','LAB']);
                assert.equal(result.schedule.courses[0].courseName, 'Test course');
                assert.equal(result.schedule.courses[0].slots[0].startMinute, 540);
            }
        });
    }
}

for (const actor of ['normal_student','advising_student']) {
    test(`${actor} cannot access another student's schedule`, async t => {
        fixture(t, actor === 'normal_student' ? 'NORMAL' : 'ADVISING', 'PROCESSED', actor === 'normal_student' ? 'STANDARD' : 'ADVISING');
        await assert.rejects(getStudentScheduleView({actor, currentStudentId:'different-student',studentId,academicTermId}), {code:'FORBIDDEN'});
    });
}

test('wrong schedule type is hidden from a normal student', async t => {
    fixture(t, 'NORMAL', 'PROCESSED', 'ADVISING');
    await assert.rejects(getStudentScheduleView({actor:'normal_student',currentStudentId:studentId,studentId,academicTermId}), {code:'SCHEDULE_NOT_VISIBLE'});
});

test('read-only schedule viewing does not persist changes', async t => {
    fixture(t, 'ADVISING', 'DRAFT', 'ADVISING');
    const save = t.mock.method(Schedule.prototype, 'save', () => { throw new Error('Unexpected write'); });
    await getStudentScheduleView({actor:'administrator',studentId,academicTermId});
    assert.equal(save.mock.callCount(), 0);
});

test('weekly view and available-slot API preserve identical raw Monday/Friday weekdays',async t=>{
  const {serializeAvailableSlots}=await import('../src/services/advisingAvailableSlotsPolicy.js');
  const document=fixture(t,'ADVISING','DRAFT','ADVISING');
  document.courseAssignments[0].courseOfferingId.slots[2].day=5;
  const raw=document.courseAssignments[0].courseOfferingId.slots;
  const before=structuredClone(raw);
  const weekly=await getStudentScheduleView({actor:'advisor',studentId,academicTermId});
  const available=serializeAvailableSlots(raw.map(slot=>({...slot,maximumCapacity:40,assignedStudentCount:0})));
  assert.deepEqual(weekly.schedule.courses[0].slots.map(slot=>slot.day),[1,2,5]);
  assert.deepEqual(available.map(slot=>slot.day),[1,2,5]);assert.deepEqual(raw,before);
});

// Coordinator directory can display Normal academic records without widening Advisor or student access.
test('coordinator can read a Normal Student standard schedule with session details', async t => {
    fixture(t, 'NORMAL', 'PROCESSED', 'STANDARD');
    const result = await getStudentScheduleView({actor:'coordinator',studentId,academicTermId});
    assert.equal(result.schedule.scheduleType, 'STANDARD');
    assert.deepEqual(result.schedule.courses[0].slots.map(s => s.type), ['LECTURE','TUTORIAL','LAB']);
});

test('advisor cannot read a Normal Student standard schedule', async t => {
    fixture(t, 'NORMAL', 'PROCESSED', 'STANDARD');
    await assert.rejects(getStudentScheduleView({actor:'advisor',studentId,academicTermId}), {code:'SCHEDULE_NOT_FOUND'});
});

test('coordinator cannot view an Advising schedule on a Normal Student profile', async t => {
    fixture(t, 'NORMAL', 'PROCESSED', 'ADVISING');
    await assert.rejects(getStudentScheduleView({actor:'coordinator',studentId,academicTermId}), {code:'SCHEDULE_NOT_FOUND'});
});

test('coordinator does not expose an unprocessed Normal Student standard schedule', async t => {
    fixture(t, 'NORMAL', 'DRAFT', 'STANDARD');
    await assert.rejects(getStudentScheduleView({actor:'coordinator',studentId,academicTermId}), {code:'SCHEDULE_NOT_VISIBLE'});
});
