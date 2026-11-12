import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisingProcessingService } from '../src/services/advisingProcessingService.js';
import { createAdvisingReopeningService } from '../src/services/advisingReopeningService.js';

const studentId = '507f1f77bcf86cd799439011';
const termId = '507f1f77bcf86cd799439012';
const userId = '507f1f77bcf86cd799439013';
const scheduleId = '507f1f77bcf86cd799439014';
const staff = { _id: userId, role: 'ADVISOR', accountStatus: 'ACTIVE',
  advisorMembership: { isActive: true }, fullName: 'Advisor', gucEmail: 'advisor@guc.edu.eg' };
const chain = item => ({ select: () => chain(item), session: () => ({ lean: async () => item }) });

function fixture() {
  let schedule = { _id: scheduleId, studentId, academicTermId: termId,
    scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW', version: 0,
    updatedAt: new Date('2026-10-01T12:00:00Z') };
  let student = { _id: studentId, studentType: 'ADVISING', assignedAdvisorId: userId,
    workflowStatus: 'ready_for_student_review', blockingStep: 'STUDENT_REVIEW_REQUIRED' };
  const history = [];
  let historyFailure = false;
  const transactions = [];
  const sessions = [];
  const startSession = async () => {
    const session = {
      withTransaction: async fn => {
        const originalSchedule = { ...schedule };
        const originalStudent = { ...student };
        const historyLength = history.length;
        try { await fn(); transactions.push('commit'); }
        catch (error) {
          schedule = originalSchedule;
          student = originalStudent;
          history.length = historyLength;
          transactions.push('abort');
          throw error;
        }
      },
      endSession: async () => {},
    };
    sessions.push(session);
    return session;
  };
  const schedules = {
    findOne: () => chain({ ...schedule }),
    findOneAndUpdate: async (filter, update, options) => {
      assert.ok(sessions.includes(options.session));
      if (schedule.state !== filter.state || schedule.version !== filter.version ||
          schedule.updatedAt.getTime() !== filter.updatedAt.getTime()) return null;
      schedule = { ...schedule, ...update.$set,
        version: schedule.version + (update.$inc?.version ?? 0),
        updatedAt: new Date(schedule.updatedAt.getTime() + 1000) };
      return { ...schedule };
    },
  };
  const students = {
    findById: () => chain({ ...student }),
    updateOne: async (_filter, update, options) => {
      assert.ok(sessions.includes(options.session));
      student = { ...student, ...update.$set };
      return { matchedCount: 1 };
    },
  };
  const record = async ({ studentId: id, schedule: result, action, staff: actor,
    reopeningReason, session }) => {
    assert.ok(sessions.includes(session));
    assert.equal(id, studentId);
    assert.equal(actor._id, userId);
    if (historyFailure) throw new Error('history unavailable');
    history.push({ action, version: result.version, reason: reopeningReason ?? null });
  };
  const common = { startSession, schedules, students, users: { findById: () => chain(staff) }, record };
  return {
    process: createAdvisingProcessingService({ ...common,
      validate: async () => ({ scheduleId, valid: true, issueCount: 0, courseAssignmentCount: 1, updatedAt: schedule.updatedAt }),
      slotRequests: { countDocuments: () => ({ session: async () => 0 }) },
      extraRequests: { find: () => chain([]) },
    }),
    reopen: createAdvisingReopeningService(common),
    get schedule() { return schedule; }, get student() { return student; }, history, transactions,
    failHistory: value => { historyFailure = value; },
  };
}
const args = { studentId, termId, actor: 'advisor', userId };

test('Reqs 81/82: processing version advances only on successful processing (0 → 1 → 1 → 2)', async () => {
  const f = fixture();
  assert.equal((await f.process(args)).version, 1);
  assert.equal(f.student.workflowStatus, 'processed');
  assert.equal(f.student.blockingStep, null);
  assert.equal((await f.reopen({ ...args, reopeningReason: ' Correct slots ' })).version, 1);
  assert.equal(f.schedule.state, 'DRAFT');
  assert.equal(f.student.workflowStatus, 'reopened');
  assert.equal(f.student.blockingStep, 'ADVISOR_REVIEW_REQUIRED');
  assert.deepEqual(f.history, [
    { action: 'PROCESSED', version: 1, reason: null },
    { action: 'REOPENED', version: 1, reason: 'Correct slots' },
  ]);
  // Revalidation/mark-ready belongs to Req 80; model its resulting state here.
  f.schedule.state = 'READY_FOR_STUDENT_REVIEW';
  assert.equal((await f.process(args)).version, 2);
  assert.deepEqual(f.history.map(h => [h.action, h.version]),
    [['PROCESSED', 1], ['REOPENED', 1], ['PROCESSED', 2]]);
});

test('Reqs 81/82: duplicate processing/reopening cannot append history', async () => {
  const f = fixture();
  await f.process(args);
  await assert.rejects(f.process(args));
  assert.equal(f.history.length, 1);
  await f.reopen({ ...args, reopeningReason: 'Correction' });
  await assert.rejects(f.reopen({ ...args, reopeningReason: 'Correction' }), { code: 'SCHEDULE_NOT_PROCESSED' });
  assert.equal(f.history.length, 2);
});

test('Reqs 81/82: history failures roll back schedule, student and history', async () => {
  const f = fixture();
  f.failHistory(true);
  await assert.rejects(f.process(args), /history unavailable/);
  assert.equal(f.schedule.state, 'READY_FOR_STUDENT_REVIEW');
  assert.equal(f.schedule.version, 0);
  assert.equal(f.student.workflowStatus, 'ready_for_student_review');
  assert.equal(f.history.length, 0);
  f.failHistory(false);
  await f.process(args);
  f.failHistory(true);
  await assert.rejects(f.reopen({ ...args, reopeningReason: 'Correction' }), /history unavailable/);
  assert.equal(f.schedule.state, 'PROCESSED');
  assert.equal(f.schedule.version, 1);
  assert.equal(f.student.workflowStatus, 'processed');
  assert.equal(f.history.length, 1);
  assert.equal(f.transactions.filter(x => x === 'abort').length, 2);
});
