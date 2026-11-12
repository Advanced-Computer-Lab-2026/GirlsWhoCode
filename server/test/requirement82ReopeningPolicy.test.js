import test from 'node:test';
import assert from 'node:assert/strict';
import { assertScheduleCanBeReopened, validateReopeningReason } from '../src/services/advisingReopeningPolicy.js';

const student = { studentType: 'ADVISING', assignedAdvisorId: 'advisor1' };
const processed = { state: 'PROCESSED', version: 1 };
test('Req 82: whitespace reason rejected', () => assert.throws(() => validateReopeningReason('  '), { code: 'REOPENING_REASON_REQUIRED' }));
test('Req 82: reason is trimmed and bounded', () => {
  assert.equal(validateReopeningReason('  Correction  '), 'Correction');
  assert.throws(() => validateReopeningReason('a'.repeat(2001)), { code: 'REOPENING_REASON_TOO_LONG' });
});
test('Req 82: processed schedule can be reopened by assigned Advisor', () => {
  assert.doesNotThrow(() => assertScheduleCanBeReopened(processed, student, 'advisor', 'advisor1'));
});
test('Req 82: Coordinator can reopen', () => assert.doesNotThrow(() => assertScheduleCanBeReopened(processed, student, 'coordinator', 'coordinator1')));
test('Req 82: unrelated Advisor forbidden', () => assert.throws(() => assertScheduleCanBeReopened(processed, student, 'advisor', 'other'), { status: 403 }));
test('Req 82: only processed schedules can be reopened', () => {
  for (const state of ['DRAFT', 'READY_FOR_STUDENT_REVIEW']) {
    assert.throws(() => assertScheduleCanBeReopened({ ...processed, state }, student, 'coordinator', 'coordinator1'), { code: 'SCHEDULE_NOT_PROCESSED' });
  }
});
test('Req 82: zero or invalid schedule version rejected', () => assert.throws(() => assertScheduleCanBeReopened({ ...processed, version: 0 }, student, 'coordinator', 'coordinator1'), { code: 'INVALID_SCHEDULE_VERSION' }));
