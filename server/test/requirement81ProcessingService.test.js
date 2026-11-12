import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisingProcessingService } from '../src/services/advisingProcessingService.js';

const studentId = '507f1f77bcf86cd799439011';
const termId = '507f1f77bcf86cd799439012';
const userId = '507f1f77bcf86cd799439013';
const scheduleId = '507f1f77bcf86cd799439014';
const updatedAt = new Date('2026-10-01T00:00:00Z');
const ready = { _id: scheduleId, studentId, academicTermId: termId,
  scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW', version: 0, updatedAt };
const staff = { _id: userId, role: 'ADVISOR', advisorMembership: { isActive: true },
  accountStatus: 'ACTIVE', fullName: 'Advisor One', gucEmail: 'advisor@guc.edu.eg' };
const validation = { scheduleId, valid: true, issueCount: 0, courseAssignmentCount: 1,
  updatedAt, issues: [] };
const query = value => ({ session: () => ({ lean: async () => value }),
  select: () => ({ session: () => ({ lean: async () => value }) }) });
function harness({ schedule = ready, validationResult = validation, pending = 0, extras = [], staffRecord = staff,
    updateSchedule = true, matched = 1, failHistory = false } = {}) {
  const calls = [];
  const session = { withTransaction: async fn => { calls.push('begin'); try { await fn(); calls.push('commit'); }
    catch(e) { calls.push('abort'); throw e; } }, endSession: async () => calls.push('end') };
  const service = createAdvisingProcessingService({
    startSession: async () => session,
    validate: async args => { calls.push('validate'); assert.deepEqual(args.allowedStates, ['READY_FOR_STUDENT_REVIEW']); return validationResult; },
    schedules: { findOne: () => query(schedule),
      findOneAndUpdate: async (filter, update, options) => {
        calls.push('schedule-update'); assert.equal(filter.state, 'READY_FOR_STUDENT_REVIEW');
        assert.equal(filter.version, schedule?.version); assert.equal(update.$inc.version, 1);
        assert.equal(options.session, session);
        return updateSchedule ? { ...schedule, state: 'PROCESSED', version: schedule.version + 1 } : null;
      } },
    students: { updateOne: async (_filter, _update, options) => {
      calls.push('student-update'); assert.equal(_update.$set.workflowStatus, 'processed');
      assert.equal(_update.$set.blockingStep, null); assert.equal(options.session, session);
      return { matchedCount: matched };
    } },
    users: { findById: () => query(staffRecord) },
    slotRequests: { countDocuments: () => ({ session: async () => pending }) },
    extraRequests: { find: () => query(extras) },
    record: async args => { calls.push('history'); assert.equal(args.action, 'PROCESSED');
      assert.equal(args.schedule.version, 1); assert.equal(args.staff._id, userId);
      assert.equal(args.session, session); if (failHistory) throw new Error('history failed'); },
  });
  return { service, calls };
}
const input = { studentId, termId, actor: 'advisor', userId };
test('Req 81: actual processing service writes schedule, Student and history in a single transaction', async () => {
  const { service, calls } = harness(); const result = await service(input);
  assert.equal(result.state, 'PROCESSED'); assert.equal(result.version, 1);
  assert.deepEqual(calls, ['begin', 'validate', 'schedule-update', 'student-update', 'history', 'commit', 'end']);
});
test('Req 81: unauthorized actor rejected before a transaction', async () => {
  const { service, calls } = harness();
  await assert.rejects(service({ ...input, actor: 'advising_student' }), { status: 403 });
  assert.deepEqual(calls, []);
});
test('Req 81: repeated processing fails without history', async () => {
  const { service, calls } = harness({ schedule: { ...ready, state: 'PROCESSED' } });
  await assert.rejects(service(input), { status: 409, code: 'SCHEDULE_NOT_READY' });
  assert.ok(!calls.includes('history')); assert.ok(calls.includes('abort'));
});
test('Req 81: pending slot request blocks all changes', async () => {
  const { service, calls } = harness({ pending: 1 });
  await assert.rejects(service(input), { status: 409, code: 'PENDING_SLOT_CHANGE_REQUESTS' });
  assert.ok(!calls.includes('schedule-update')); assert.ok(!calls.includes('history'));
});
test('Req 81: unapproved payment blocks all changes', async () => {
  const { service, calls } = harness({ extras: [{ requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING' }] });
  await assert.rejects(service(input), { code: 'PENDING_EXTRA_HOURS_APPROVAL' });
  assert.ok(!calls.includes('schedule-update'));
});
test('Req 81: wrong Advisor identity rejected', async () => {
  const { service, calls } = harness({ staffRecord: { ...staff, accountStatus: 'INACTIVE' } });
  await assert.rejects(service(input), { status: 403 }); assert.ok(!calls.includes('history'));
});
test('Req 81: concurrent schedule update aborts', async () => {
  const { service, calls } = harness({ updateSchedule: false });
  await assert.rejects(service(input), { status: 409, code: 'SCHEDULE_CHANGED' });
  assert.ok(!calls.includes('student-update')); assert.ok(calls.includes('abort'));
});
test('Req 81: missing student aborts before history', async () => {
  const { service, calls } = harness({ matched: 0 });
  await assert.rejects(service(input), { status: 409, code: 'STUDENT_CHANGED' });
  assert.ok(!calls.includes('history')); assert.ok(calls.includes('abort'));
});
test('Req 81: failure inserting history aborts transaction', async () => {
  const { service, calls } = harness({ failHistory: true });
  await assert.rejects(service(input), /history failed/);
  assert.ok(calls.includes('abort')); assert.ok(!calls.includes('commit'));
});
