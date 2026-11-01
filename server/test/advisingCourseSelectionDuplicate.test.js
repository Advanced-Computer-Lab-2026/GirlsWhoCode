import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { addEligibleCourseToDraft } from '../src/services/advisingCourseSelectionService.js';

// This tests the real Requirement 71 service with in-memory database stubs.
// It never opens a MongoDB connection or changes a student's schedule.
test('Req 71: adding a course already in the draft returns 409 without writing', async () => {
  const offeringId = '79a91789b08796495834f4bd';
  const studentId = '2cd119d5c77178a40fc22d18';
  const termId = '8503c1cbd25f94ae77aea117';
  let ended = false;
  let attemptedWrite = false;

  const session = {
    async withTransaction(callback) { await callback(); },
    async endSession() { ended = true; },
  };
  const student = { _id: studentId, studentType: 'ADVISING' };
  const schedule = {
    _id: '4aed70889928fe2635322b76', state: 'DRAFT',
    courseAssignments: [{ courseOfferingId: new mongoose.Types.ObjectId(offeringId) }],
  };
  const studentQuery = {
    select() { return this; }, session() { return this; },
    async lean() { return student; },
  };
  const scheduleQuery = {
    session() { return this; }, async lean() { return schedule; },
  };

  mock.method(mongoose, 'startSession', async () => session);
  mock.method(Student, 'findById', () => studentQuery);
  mock.method(Schedule, 'findOne', () => scheduleQuery);
  mock.method(Schedule, 'updateOne', () => { attemptedWrite = true; throw Error('Unexpected write'); });
  try {
    await assert.rejects(
      addEligibleCourseToDraft({
        studentId, termId, offeringId,
        actor: 'coordinator', userId: 'test-coordinator',
      }),
      (error) => {
        assert.equal(error.status, 409);
        assert.equal(error.code, 'COURSE_ALREADY_SELECTED');
        return true;
      },
    );
    assert.equal(attemptedWrite, false, 'duplicate attempt must not write to the schedule');
    assert.equal(ended, true, 'MongoDB session must be closed');
  } finally {
    mock.restoreAll();
  }
});
