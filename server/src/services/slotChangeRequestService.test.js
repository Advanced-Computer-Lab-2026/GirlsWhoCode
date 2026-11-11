import assert from 'node:assert/strict';
import test from 'node:test';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { listSlotChangeRequests, submitSlotChangeRequest, withdrawSlotChangeRequest } from './slotChangeRequestService.js';

const input = {
  termId: '111111111111111111111111',
  courseOfferingId: '222222222222222222222222',
  currentSlotId: '333333333333333333333333',
  preferenceNote: 'Wednesday, if available',
};

test('Req 40 checks the owned review-ready schedule and derives the component from the assigned slot', async (t) => {
  const session = {};
  t.mock.method(Student, 'findOne', () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ assignedAdvisorId: null }) }));
  const query = (value) => ({
    select() { return this; },
    session(actual) {
      assert.equal(actual, session);
      return this;
    },
    lean: async () => value,
  });
  let schedule = { _id: 'schedule' };
  let deadline = new Date('2099-12-31');
  t.mock.method(Schedule.db, 'transaction', async (callback) => callback(session));
  t.mock.method(AcademicTerm, 'findById', () => query({ advisingDeadline: deadline }));
  t.mock.method(Schedule, 'findOneAndUpdate', (filter, _update, options) => {
    assert.equal(options.session, session);
    assert.deepEqual(filter, {
      studentId: 'student', academicTermId: input.termId, scheduleType: 'ADVISING',
      state: 'READY_FOR_STUDENT_REVIEW',
      courseAssignments: { $elemMatch: { courseOfferingId: input.courseOfferingId, assignedSlotIds: input.currentSlotId } },
    });
    return query(schedule);
  });
  t.mock.method(CourseOffering, 'findOne', () => query({ slots: [{ _id: input.currentSlotId, type: 'LAB' }] }));
  const create = t.mock.method(SlotChangeRequest, 'create', async ([record], options) => {
    assert.equal(options.session, session);
    assert.equal(record.componentType, 'LAB');
    assert.equal(record.scheduleId, 'schedule');
    assert.equal(record.preferenceNote, input.preferenceNote);
    return [{ _id: 'request', status: 'PENDING' }];
  });
  assert.deepEqual(await submitSlotChangeRequest('student', input), { id: 'request', status: 'PENDING' });
  schedule = null;
  await assert.rejects(submitSlotChangeRequest('student', input), { code: 'SLOT_NOT_AVAILABLE' });
  deadline = new Date('2000-01-01');
  await assert.rejects(submitSlotChangeRequest('student', input), { code: 'ADVISING_CLOSED' });
  assert.equal(create.mock.callCount(), 1);
});

test('Req 42 only withdraws a pending request owned by the signed-in student', async (t) => {
  t.mock.method(Schedule.db, 'transaction', async callback => callback({}));
  t.mock.method(Student, 'findOne', () => ({ select() { return this; }, session() { return this; }, lean: async () => ({ assignedAdvisorId: null }) }));
  let modifiedCount = 1;
  let owned = true;
  t.mock.method(SlotChangeRequest, 'updateOne', async (filter, { $set }) => {
    assert.deepEqual(filter, { _id: 'request', studentId: 'student', status: 'PENDING' });
    assert.equal($set.status, 'WITHDRAWN');
    assert.ok($set.withdrawnAt instanceof Date);
    return { modifiedCount };
  });
  t.mock.method(SlotChangeRequest, 'exists', () => ({ session: async () => owned }));
  assert.equal((await withdrawSlotChangeRequest('student', 'request')).status, 'WITHDRAWN');
  modifiedCount = 0;
  await assert.rejects(withdrawSlotChangeRequest('student', 'request'), { status: 409 });
  owned = false;
  await assert.rejects(withdrawSlotChangeRequest('student', 'request'), { status: 404 });
});

test('Req 41 scopes history to the student and returns the approved replacement and response', async (t) => {
  const query = (value) => ({
    select() { return this; },
    sort() { return this; },
    populate() { return this; },
    lean: async () => value,
  });
  t.mock.method(Schedule, 'findOne', (filter) => {
    assert.deepEqual(filter, { studentId: 'student', academicTermId: input.termId, scheduleType: 'ADVISING' });
    return query({ _id: 'schedule' });
  });
  t.mock.method(SlotChangeRequest, 'find', (filter) => {
    assert.deepEqual(filter, { studentId: 'student', scheduleId: 'schedule' });
    return query([{
      _id: 'request', status: 'APPROVED', componentType: 'LAB',
      currentSlotId: 'old', replacementSlotId: 'new', responseNote: 'Approved.',
      respondedByUserId: { fullName: 'Staff Member' },
      courseOfferingId: {
        courseId: { courseCode: 'CS1' },
        slots: [{ _id: 'new', groupNumber: 4, day: 3, startTime: '10:00', endTime: '11:30' }],
      },
    }]);
  });
  const [request] = await listSlotChangeRequests('student', input.termId);
  assert.equal(request.responseNote, 'Approved.');
  assert.equal(request.responderName, 'Staff Member');
  assert.deepEqual(request.replacementSlot, { id: 'new', groupNumber: 4, day: 3, startTime: '10:00', endTime: '11:30' });
});
