import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { removeNonMandatoryCourseFromDraft } from '../src/services/advisingCourseRemovalService.js';

// Mocks only. This file neither connects to MongoDB nor changes real documents.
const studentId = '2cd119d5c77178a40fc22d18';
const termId = '8503c1cbd25f94ae77aea117';
const offeringId = '79a91789b08796495834f4bd';
const advisorId = '222222222222222222222222';
const slotA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const slotB = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const otherOfferingId = 'cccccccccccccccccccccccc';
const now = new Date('2026-01-01T00:00:00.000Z');

const q = value => ({
  select() { return this; }, session() { return this; },
  async lean() { return value; },
});
const a = (selectionType = 'NON_MANDATORY', assignedSlotIds = [], id = offeringId) =>
  ({ courseOfferingId: id, assignedSlotIds, selectionType });

function setup({
  role = 'coordinator', hasStudent = true, studentType = 'ADVISING',
  assignedAdvisorId = advisorId, state = 'DRAFT', hasDraft = true,
  assignments = [a()], hasOffering = true,
  slots = [], releaseMatchedCount = 1, scheduleModifiedCount = 1,
  releaseThrows = false, scheduleThrows = false,
} = {}) {
  const stats = { ended: false, transaction: false, slotUpdates: [], scheduleUpdates: [] };
  mock.method(mongoose, 'startSession', async () => ({
    async withTransaction(fn) { stats.transaction = true; return fn(); },
    async endSession() { stats.ended = true; },
  }));
  mock.method(Student, 'findById', () => q(hasStudent ? {
    _id: studentId, studentType, assignedAdvisorId,
  } : null));
  mock.method(Schedule, 'findOne', () => q(hasDraft ? {
    _id: 'dddddddddddddddddddddddd', state, updatedAt: now,
    courseAssignments: assignments,
  } : null));
  mock.method(CourseOffering, 'findOne', () => q(hasOffering ? {
    _id: offeringId, academicTermId: termId, slots,
  } : null));
  mock.method(CourseOffering, 'updateOne', (filter, update, options) => {
    stats.slotUpdates.push({ filter, update, options });
    if (releaseThrows) throw new Error('simulated capacity write failure');
    return { matchedCount: releaseMatchedCount, modifiedCount: releaseMatchedCount };
  });
  mock.method(Schedule, 'updateOne', (filter, update, options) => {
    stats.scheduleUpdates.push({ filter, update, options });
    if (scheduleThrows) throw new Error('simulated schedule write failure');
    return { modifiedCount: scheduleModifiedCount };
  });
  return {
    stats,
    run: (actor = role, userId = advisorId) => removeNonMandatoryCourseFromDraft({
      studentId, termId, offeringId, actor, userId,
    }),
  };
}
const seat = (id, assignedStudentCount = 4, maximumCapacity = 12) =>
  ({ _id: id, assignedStudentCount, maximumCapacity });

async function rejects(name, opts, code, expectedSlotWrites = 0, expectedScheduleWrites = 0) {
  await test(name, async () => {
    const { stats, run } = setup(opts);
    await assert.rejects(run(), e => e?.code === code, `Expected ${code}`);
    assert.equal(stats.slotUpdates.length, expectedSlotWrites, 'Unexpected capacity-write attempt');
    assert.equal(stats.scheduleUpdates.length, expectedScheduleWrites, 'Unexpected schedule-write attempt');
    assert.equal(stats.ended, true, 'Session must close');
  });
  mock.restoreAll();
}

await rejects('Missing student → 404', { hasStudent: false }, 'STUDENT_NOT_FOUND');
await rejects('Normal student → 404', { studentType: 'NORMAL' }, 'STUDENT_NOT_FOUND');
await rejects('Missing draft → 409', { hasDraft: false }, 'ADVISING_DRAFT_REQUIRED');
await rejects('READY draft → 409', { state: 'READY_FOR_STUDENT_REVIEW' }, 'DRAFT_NOT_EDITABLE');
await rejects('PROCESSED draft → 409', { state: 'PROCESSED' }, 'DRAFT_NOT_EDITABLE');
await rejects('Course not in draft → 404', { assignments: [a('NON_MANDATORY', [], otherOfferingId)] }, 'COURSE_NOT_IN_DRAFT');
await rejects('Duplicate assignment in draft → 409', { assignments: [a(), a()] }, 'INVALID_DRAFT_REFERENCE');
await rejects('Mandatory course cannot be removed → 409', { assignments: [a('MANDATORY')] }, 'MANDATORY_COURSE');
await rejects('Unknown selection type cannot be removed → 409', { assignments: [a('BACHELOR_PROJECT')] }, 'MANDATORY_COURSE');
await rejects('Duplicate assigned slot IDs → 409', { assignments: [a('NON_MANDATORY', [slotA, slotA])] }, 'INVALID_DRAFT_REFERENCE');
await rejects('Offering missing when slots reserved → 409', { assignments: [a('NON_MANDATORY', [slotA])], hasOffering: false }, 'INVALID_DRAFT_REFERENCE');
await rejects('Assigned slot missing from offering → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [] }, 'INVALID_DRAFT_REFERENCE');
await rejects('Capacity of zero cannot be decremented → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA, 0)] }, 'INCONSISTENT_CAPACITY');
await rejects('Negative capacity cannot be decremented → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA, -1)] }, 'INCONSISTENT_CAPACITY');
await rejects('Count above capacity is rejected → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA, 13)] }, 'INCONSISTENT_CAPACITY');
await rejects('Noninteger count is rejected → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA, 2.5)] }, 'INCONSISTENT_CAPACITY');
await rejects('Slot capacity changed → 409', { assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA)], releaseMatchedCount: 0 }, 'CAPACITY_CHANGED', 1, 0);
await rejects('Draft changed during removal → 409', { scheduleModifiedCount: 0 }, 'SCHEDULE_CHANGED', 0, 1);

await test('Unauthorized role → 403 with no writes', async () => {
  const { stats, run } = setup();
  await assert.rejects(run('student'), e => e?.code === 'FORBIDDEN');
  assert.equal(stats.slotUpdates.length, 0);
  assert.equal(stats.scheduleUpdates.length, 0);
  assert.equal(stats.ended, true);
});
mock.restoreAll();

await test('Unassigned advisor → 403 under current policy', async () => {
  const { stats, run } = setup();
  await assert.rejects(run('advisor', 'eeeeeeeeeeeeeeeeeeeeeeee'), e => e?.code === 'ASSIGNED_ADVISOR_REQUIRED');
  assert.equal(stats.scheduleUpdates.length, 0);
  assert.equal(stats.ended, true);
});
mock.restoreAll();

await test('Assigned advisor may remove a course without slots', async () => {
  const { stats, run } = setup({ assignments: [a(), a('MANDATORY', [], otherOfferingId)] });
  const result = await run('advisor');
  assert.equal(result.courseOfferingId, offeringId);
  assert.equal(result.releasedSlotCount, 0);
  assert.equal(stats.slotUpdates.length, 0);
  assert.equal(stats.scheduleUpdates.length, 1);
  assert.deepEqual(stats.scheduleUpdates[0].update.$pull.courseAssignments, { courseOfferingId: offeringId });
  assert.equal(stats.scheduleUpdates[0].filter.state, 'DRAFT');
  assert.equal(stats.ended, true);
});
mock.restoreAll();

await test('Coordinator may remove a course and release multiple reserved slots', async () => {
  const { stats, run } = setup({ assignments: [a('NON_MANDATORY', [slotA, slotB])], slots: [seat(slotA), seat(slotB)] });
  const result = await run('coordinator');
  assert.equal(result.releasedSlotCount, 2);
  assert.equal(stats.slotUpdates.length, 1);
  const change = stats.slotUpdates[0];
  assert.equal(Object.keys(change.update.$inc).length, 2);
  assert.deepEqual(Object.values(change.update.$inc), [-1, -1]);
  assert.equal(change.options.arrayFilters.length, 2);
  assert.equal(stats.scheduleUpdates.length, 1);
  assert.equal(stats.ended, true);
});
mock.restoreAll();

await test('Capacity write failure prevents a schedule write', async () => {
  const { stats, run } = setup({ assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA)], releaseThrows: true });
  await assert.rejects(run(), /simulated capacity write failure/);
  assert.equal(stats.scheduleUpdates.length, 0);
  assert.equal(stats.ended, true);
});
mock.restoreAll();

await test('Schedule write error is propagated (transaction controls rollback)', async () => {
  const { stats, run } = setup({ assignments: [a('NON_MANDATORY', [slotA])], slots: [seat(slotA)], scheduleThrows: true });
  await assert.rejects(run(), /simulated schedule write failure/);
  assert.equal(stats.slotUpdates.length, 1);
  assert.equal(stats.scheduleUpdates.length, 1);
  assert.equal(stats.ended, true);
});
mock.restoreAll();
