import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisingReopeningService } from '../src/services/advisingReopeningService.js';

const studentId = '507f1f77bcf86cd799439011';
const termId = '507f1f77bcf86cd799439012';
const userId = '507f1f77bcf86cd799439013';
const scheduleId = '507f1f77bcf86cd799439014';
const updatedAt = new Date('2026-10-01T00:00:00Z');
const processed = { _id: scheduleId, studentId, academicTermId: termId,
  scheduleType: 'ADVISING', state: 'PROCESSED', version: 1, updatedAt };
const student = { _id: studentId, studentType: 'ADVISING', assignedAdvisorId: userId };
const staff = { _id: userId, role: 'ADVISOR', advisorMembership: { isActive: true },
  accountStatus: 'ACTIVE', fullName: 'Advisor One', gucEmail: 'advisor@guc.edu.eg' };
const query = value => ({ session: () => ({ lean: async () => value }),
  select: () => ({ session: () => ({ lean: async () => value }) }) });
function harness({ state = 'PROCESSED', advisor = userId, user = staff, updateSchedule = true,
    matched = 1, failHistory = false } = {}) {
  const calls = [];
  const session = { withTransaction: async fn => { calls.push('begin'); try { await fn(); calls.push('commit'); }
    catch (e) { calls.push('abort'); throw e; } }, endSession: async () => calls.push('end') };
  const record = { ...processed, state };
  const service = createAdvisingReopeningService({
    startSession: async () => session,
    students: { findById: () => query({ ...student, assignedAdvisorId: advisor }),
      updateOne: async (_filter, update, options) => { calls.push('student-update');
        assert.equal(update.$set.workflowStatus, 'reopened');
        assert.equal(update.$set.blockingStep, 'ADVISOR_REVIEW_REQUIRED');
        assert.equal(options.session, session); return { matchedCount: matched }; } },
    schedules: { findOne: () => query(record),
      findOneAndUpdate: async (filter, update, options) => { calls.push('schedule-update');
        assert.equal(filter.state, 'PROCESSED'); assert.equal(filter.version, record.version);
        assert.equal(update.$set.state, 'DRAFT'); assert.equal(update.$inc.version, 1);
        assert.equal(options.session, session);
        return updateSchedule ? { ...record, state: 'DRAFT', version: record.version + 1 } : null; } },
    users: { findById: () => query(user) },
    record: async args => { calls.push('history'); assert.equal(args.action, 'REOPENED');
      assert.equal(args.reopeningReason, 'Correct slots'); assert.equal(args.schedule.version, 2);
      assert.equal(args.staff._id, userId); assert.equal(args.session, session);
      if (failHistory) throw new Error('history failed'); },
  });
  return { calls, service };
}
const input = { studentId, termId, actor: 'advisor', userId, reopeningReason: '  Correct slots  ' };
test('Req 82: actual service reopens and records history in same transaction', async () => {
  const { calls, service } = harness();
  const result = await service(input);
  assert.equal(result.state, 'DRAFT'); assert.equal(result.version, 2);
  assert.deepEqual(calls, ['begin', 'schedule-update', 'student-update', 'history', 'commit', 'end']);
});
test('Req 82: missing reason fails before session', async () => {
  const { calls, service } = harness(); await assert.rejects(service({ ...input, reopeningReason: ' ' }), { status: 400 });
  assert.deepEqual(calls, []);
});
test('Req 82: student actor rejected without a transaction', async () => {
  const { calls, service } = harness(); await assert.rejects(service({ ...input, actor: 'advising_student' }), { status: 403 });
  assert.deepEqual(calls, []);
});
test('Req 82: repeated reopening fails with no history record', async () => {
  const { calls, service } = harness({ state: 'DRAFT' });
  await assert.rejects(service(input), { code: 'SCHEDULE_NOT_PROCESSED' });
  assert.ok(!calls.includes('schedule-update')); assert.ok(calls.includes('abort'));
});
test('Req 82: different Advisor forbidden', async () => {
  const { calls, service } = harness({ advisor: 'other' });
  await assert.rejects(service(input), { code: 'ASSIGNED_ADVISOR_REQUIRED' });
  assert.ok(!calls.includes('schedule-update'));
});
test('Req 82: inactive staff rejected', async () => {
  const { calls, service } = harness({ user: { ...staff, accountStatus: 'INACTIVE' } });
  await assert.rejects(service(input), { status: 403 }); assert.ok(!calls.includes('schedule-update'));
});
test('Req 82: concurrent schedule change aborts', async () => {
  const { calls, service } = harness({ updateSchedule: false });
  await assert.rejects(service(input), { code: 'SCHEDULE_CHANGED' });
  assert.ok(!calls.includes('student-update')); assert.ok(calls.includes('abort'));
});
test('Req 82: vanished student aborts before history', async () => {
  const { calls, service } = harness({ matched: 0 });
  await assert.rejects(service(input), { code: 'STUDENT_CHANGED' });
  assert.ok(!calls.includes('history')); assert.ok(calls.includes('abort'));
});
test('Req 82: history insert failure aborts the transaction', async () => {
  const { calls, service } = harness({ failHistory: true });
  await assert.rejects(service(input), /history failed/);
  assert.ok(calls.includes('abort')); assert.ok(!calls.includes('commit'));
});
