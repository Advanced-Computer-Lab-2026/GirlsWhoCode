import assert from 'node:assert/strict';
import test from 'node:test';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Student } from '../models/Student.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { withdrawSwapRequest } from './swapRequestService.js';

test('Req 39 only updates the requester’s still-open, unexpired swap', async (t) => {
  let request = { status: 'OPEN', academicTermId: 'term' };
  let deadline = new Date('2099-12-31');
  let modifiedCount = 1;
  const query = (value) => ({ select() { return this; }, session() { return this; }, lean: async () => value });
  const session = {};
  t.mock.method(SwapRequest.db, 'transaction', async (callback) => callback(session));
  const workflowUpdate = t.mock.method(Student, 'updateOne', async (_filter, _update, options) => {
    assert.equal(options.session, session);
    return { matchedCount: 1 };
  });
  t.mock.method(Student, 'findById', () => query({ _id: 'student', studentType: 'NORMAL' }));
  t.mock.method(SwapRequest, 'findOne', (filter) => {
    assert.deepEqual(filter, { _id: 'request', requesterStudentId: 'student' });
    return query(request);
  });
  t.mock.method(AcademicTerm, 'findById', () => query({ wholeScheduleSwapDeadline: deadline }));
  const update = t.mock.method(SwapRequest, 'updateOne', async (filter) => {
    assert.deepEqual(filter, { _id: 'request', requesterStudentId: 'student', status: 'OPEN' });
    return { modifiedCount };
  });
  const input = { currentStudentId: 'student', requestId: 'request' };
  assert.equal((await withdrawSwapRequest(input)).status, 'WITHDRAWN');
  assert.equal(update.mock.calls[0].arguments[1].$set.status, 'WITHDRAWN');
  modifiedCount = 0;
  await assert.rejects(withdrawSwapRequest(input), { status: 409 });
  modifiedCount = 1;
  deadline = new Date('2000-01-01');
  await assert.rejects(withdrawSwapRequest(input), { status: 409 });
  assert.deepEqual(update.mock.calls[2].arguments[1].$set, { status: 'EXPIRED' });
  assert.deepEqual(workflowUpdate.mock.calls.map(({ arguments: [, { $set }] }) =>
    [$set.workflowStatus, $set.blockingStep]), [['swap_withdrawn', null], ['swap_expired', null]]);
  for (const status of ['COMPLETED', 'WITHDRAWN', 'EXPIRED']) {
    request = { status };
    await assert.rejects(withdrawSwapRequest(input), { status: 409 });
  }
  request = null;
  await assert.rejects(withdrawSwapRequest(input), { status: 404 });
  assert.equal(update.mock.callCount(), 3);
});
