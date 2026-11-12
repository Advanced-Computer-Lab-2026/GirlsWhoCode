import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkAdvisingScheduleReady } from '../src/services/advisingReadyForReviewCore.js';

const studentId = '2cd119d5c77178a40fc2d218';
const termId = '8503c1cbd25f94ae77aea117';
const stamp = new Date('2026-11-11T21:48:06.292Z');

function harness({ validationError, validationOverrides = {}, updated = { _id: 'schedule-id', state: 'READY_FOR_STUDENT_REVIEW', version: 0 }, matchedCount = 1 } = {}) {
  const calls = [];
  const session = {
    withTransaction: async work => {
      calls.push('transaction:start');
      try { await work(); calls.push('transaction:commit'); }
      catch (error) { calls.push('transaction:abort'); throw error; }
    },
    endSession: async () => { calls.push('session:end'); },
  };
  const validate = async args => {
    calls.push('validate');
    assert.equal(args.session, session);
    if (validationError) throw validationError;
    return { scheduleId: 'schedule-id', updatedAt: stamp, valid: true, courseAssignmentCount: 1,
      issueCount: 0, issues: [], ...validationOverrides };
  };
  const schedules = {
    findOneAndUpdate: async (filter, changes, options) => {
      calls.push('schedule:update');
      assert.deepEqual(filter, { _id: 'schedule-id', studentId, academicTermId: termId,
        scheduleType: 'ADVISING', state: 'DRAFT', updatedAt: stamp });
      assert.deepEqual(changes, { $set: { state: 'READY_FOR_STUDENT_REVIEW' } });
      assert.equal(options.session, session);
      return updated;
    },
  };
  const students = {
    updateOne: async (filter, changes, options) => {
      calls.push('student:update');
      assert.deepEqual(filter, { _id: studentId, studentType: 'ADVISING' });
      assert.deepEqual(changes, { $set: { workflowStatus: 'ready_for_student_review',
        blockingStep: 'STUDENT_REVIEW_REQUIRED', workflowLastUpdatedAt: stamp } });
      assert.equal(options.session, session);
      return { matchedCount };
    },
  };
  const run = createMarkAdvisingScheduleReady({ startSession: async () => session, validate, schedules, students, now: () => stamp });
  return { calls, run: (actor = 'coordinator') => run({ studentId, termId, actor, userId: 'staff-id' }) };
}

test('Req 80: valid draft atomically updates schedule and student workflow', async () => {
  const h = harness();
  const result = await h.run();
  assert.equal(result.state, 'READY_FOR_STUDENT_REVIEW');
  assert.equal(result.workflowStatus, 'ready_for_student_review');
  assert.deepEqual(h.calls, ['transaction:start','validate','schedule:update','student:update','transaction:commit','session:end']);
});

test('Req 80: repeated ready transition is rejected and student workflow is not updated', async () => {
  const h = harness({ validationError: Object.assign(new Error('Only DRAFT'), { status: 409, code: 'DRAFT_NOT_EDITABLE' }) });
  await assert.rejects(h.run(), e => e.status === 409 && e.code === 'DRAFT_NOT_EDITABLE');
  assert.deepEqual(h.calls, ['transaction:start','validate','transaction:abort','session:end']);
});

test('Req 80: different advisor is denied before any writes', async () => {
  const h = harness({ validationError: Object.assign(new Error('Assigned advisor required'), { status: 403, code: 'ASSIGNED_ADVISOR_REQUIRED' }) });
  await assert.rejects(h.run('advisor'), e => e.status === 403);
  assert.deepEqual(h.calls, ['transaction:start','validate','transaction:abort','session:end']);
});

test('Req 80: validation errors prevent all writes', async () => {
  const h = harness({ validationOverrides: { valid: false, issueCount: 1, issues: [{ code: 'TIMETABLE_CLASH' }] } });
  await assert.rejects(h.run(), e => e.status === 409 && e.code === 'DRAFT_VALIDATION_FAILED');
  assert.deepEqual(h.calls, ['transaction:start','validate','transaction:abort','session:end']);
});

test('Req 80: empty schedule prevents all writes', async () => {
  const h = harness({ validationOverrides: { courseAssignmentCount: 0 } });
  await assert.rejects(h.run(), e => e.code === 'EMPTY_SCHEDULE');
  assert.deepEqual(h.calls, ['transaction:start','validate','transaction:abort','session:end']);
});

test('Req 80: concurrent modification fails without student update', async () => {
  const h = harness({ updated: null });
  await assert.rejects(h.run(), e => e.status === 409 && e.code === 'DRAFT_CHANGED');
  assert.deepEqual(h.calls, ['transaction:start','validate','schedule:update','transaction:abort','session:end']);
});

test('Req 80: missing student update aborts transaction', async () => {
  const h = harness({ matchedCount: 0 });
  await assert.rejects(h.run(), e => e.status === 409 && e.code === 'STUDENT_CHANGED');
  assert.deepEqual(h.calls, ['transaction:start','validate','schedule:update','student:update','transaction:abort','session:end']);
});
