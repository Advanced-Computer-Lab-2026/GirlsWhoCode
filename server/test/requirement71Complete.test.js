import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Course } from '../src/models/Course.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { addEligibleCourseToDraft } from '../src/services/advisingCourseSelectionService.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

// Mock-only tests: no connection to Atlas, no real data changes.
const studentId = '2cd119d5c77178a40fc22d18';
const termId = '8503c1cbd25f94ae77aea117';
const offeringId = '79a91789b08796495834f4bd';
const courseId = 'a91461639bee422b67351f37';
const selectedId = '111111111111111111111111';
const advisorId = '222222222222222222222222';
const requestId = '333333333333333333333333';

function query(result) {
  const obj = {
    select() { return this; }, session() { return this; }, populate() { return this; },
    async lean() { return typeof result === 'function' ? result() : result; },
  };
  return obj;
}

function setup({
  actor = 'coordinator', userId = advisorId, studentType = 'ADVISING',
  assignedAdvisorId = advisorId, hasStudent = true, hasDraft = true,
  state = 'DRAFT', existing = [], publish = true, eligible = true,
  extraApproval = null, existingHours = 0, updateCount = 1,
} = {}) {
  const writes = [];
  const stats = { ended: false, writes, readsExtraHours: 0, transactionStarted: false };
  mock.method(mongoose, 'startSession', async () => ({
    async withTransaction(fn) { stats.transactionStarted = true; return fn(); },
    async endSession() { stats.ended = true; },
  }));
  const student = hasStudent ? {
    _id: studentId, studentType, assignedAdvisorId, currentSemester: 7,
    gpa: 3.2, faculty: 'MET', major: 'CS', courseRecords: [],
  } : null;
  const draft = hasDraft ? {
    _id: '444444444444444444444444', state, updatedAt: new Date('2026-01-01'),
    courseAssignments: existing.map(id => ({ courseOfferingId: id })),
  } : null;
  const newCourse = {
    _id: courseId, courseCode: 'DMET502', name: 'Computer Graphics', creditHours: 6,
    courseType: 'NORMAL', offeringSeasons: ['WINTER'], prerequisites: [],
    curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }],
  };
  const offering = { _id: offeringId, courseId: newCourse, academicTermId: termId,
    isPublished: publish && eligible, eligibleGroups: [] };
  mock.method(Student, 'findById', () => query(student));
  mock.method(Schedule, 'findOne', () => query(draft));
  mock.method(AcademicTerm, 'findById', () => query({ _id: termId, season: 'WINTER' }));
  mock.method(MandatoryCourseRemovalRequest, 'find', () => query([]));
  mock.method(Course, 'find', () => query([]));
  mock.method(CourseOffering, 'find', filter => {
    if ('isPublished' in filter) return query(eligible && publish ? [offering] : []);
    return query(existing.map(id => ({ _id: id, courseId: { _id: selectedId, creditHours: existingHours / existing.length } })));
  });
  mock.method(ExtraHoursRequest, 'find', () => {
    stats.readsExtraHours += 1;
    return query(extraApproval ? [extraApproval] : []);
  });
  mock.method(Schedule, 'updateOne', (filter, update) => {
    writes.push({ filter, update });
    return { modifiedCount: updateCount };
  });
  return {
    stats,
    async add(overrides = {}) { return addEligibleCourseToDraft({ studentId, termId, offeringId, actor, userId, ...overrides }); },
  };
}

async function rejectCase(name, options, expectedStatus, expectedCode) {
  await test(name, async () => {
    const { add, stats } = setup(options);
    try {
      await assert.rejects(add(), e => {
        assert.equal(e.status, expectedStatus);
        assert.equal(e.code, expectedCode);
        return true;
      });
      if (expectedCode === 'SCHEDULE_CHANGED') {
  assert.equal(
    stats.writes.length,
    1,
    'A stale update should be attempted but modify no documents'
  );
} else {
  assert.equal(
    stats.writes.length,
    0,
    'Rejected actions must not attempt an update'
  );
}
      assert.equal(stats.ended, true, 'session must close');
    } finally { mock.restoreAll(); }
  });
}

await rejectCase('Duplicate selection: rejects 409 without writes', { existing: [offeringId] }, 409, 'COURSE_ALREADY_SELECTED');
await rejectCase('Missing student: rejects 404', { hasStudent: false }, 404, 'STUDENT_NOT_FOUND');
await rejectCase('Non-advising student: rejects 404', { studentType: 'NORMAL' }, 404, 'STUDENT_NOT_FOUND');
await rejectCase('Unauthorized role: rejects 403', { actor: 'student' }, 403, 'FORBIDDEN');
await rejectCase('Different advisor: rejects 403 under CURRENT policy', { actor: 'advisor', userId: '999999999999999999999999' }, 403, 'ASSIGNED_ADVISOR_REQUIRED');
await rejectCase('Missing draft: rejects 409', { hasDraft: false }, 409, 'ADVISING_DRAFT_REQUIRED');
await rejectCase('Ready-for-review draft: rejects 409', { state: 'READY_FOR_STUDENT_REVIEW' }, 409, 'DRAFT_NOT_EDITABLE');
await rejectCase('Processed draft: rejects 409', { state: 'PROCESSED' }, 409, 'DRAFT_NOT_EDITABLE');
await rejectCase('Unpublished course: rejects 409', { publish: false }, 409, 'COURSE_NOT_ELIGIBLE');
await rejectCase('Ineligible course: rejects 409', { eligible: false }, 409, 'COURSE_NOT_ELIGIBLE');
await rejectCase('Exceeds standard allowance without approval: rejects 409', { existing: [selectedId], existingHours: 24 }, 409, 'CREDIT_HOUR_LIMIT');
await rejectCase('Concurrent/stale draft update: rejects 409', { updateCount: 0 }, 409, 'SCHEDULE_CHANGED');

test('Success within allowance: adds non-mandatory course with no slots', async () => {
  const { add, stats } = setup();
  try {
    const result = await add();
    assert.equal(result.courseOfferingId, offeringId);
    assert.equal(result.selectionType, 'NON_MANDATORY');
    assert.equal(stats.writes.length, 1);
    const pushed = stats.writes[0].update.$push.courseAssignments;
    assert.equal(pushed.courseOfferingId, offeringId);
    assert.deepEqual(pushed.assignedSlotIds, []);
    assert.equal(pushed.addedByExtraHoursRequestId, null);
    assert.equal(stats.ended, true);
  } finally { mock.restoreAll(); }
});

test('Valid extra-hours approval: saves approval ID on selected course', async () => {
  const request = {
    _id: requestId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    settlementStatus: 'PAID', requestedHours: 2,
    requestedCourses: [{ courseId, requestedHours: 2 }],
  };
  const { add, stats } = setup({ existing: [selectedId], existingHours: 24, extraApproval: request });
  try {
    await add();
    assert.equal(stats.readsExtraHours, 1);
    assert.equal(String(stats.writes[0].update.$push.courseAssignments.addedByExtraHoursRequestId), requestId);
  } finally { mock.restoreAll(); }
});

const good = { _id: requestId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
  settlementStatus: 'PAID', requestedHours: 2, requestedCourses: [{ courseId, requestedHours: 2 }] };
const policyArgs = { requests: [good], courseId, courseCreditHours: 6,
  selectedHours: 30, standardAllowedHours: 28 };
for (const [name, mutate, permitted] of [
  ['valid paid approval', r => r, true],
  ['deferred settlement', r => ({ ...r, settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT' }), true],
  ['cancelled approval', r => ({ ...r, requestStatus: 'CANCELLED' }), false],
  ['unapproved request', r => ({ ...r, coordinatorDecision: 'PENDING' }), false],
  ['unpaid request', r => ({ ...r, settlementStatus: 'PAYMENT_PENDING' }), false],
  ['unrelated course', r => ({ ...r, requestedCourses: [{ courseId: selectedId, requestedHours: 2 }] }), false],
  ['insufficient approved hours', r => ({ ...r, requestedHours: 1 }), false],
]) {
  test(`Extra-hours policy: ${name}`, () => {
    const selected = selectExtraHoursAuthorization({ ...policyArgs, requests: [mutate(good)] });
    assert.equal(Boolean(selected), permitted);
  });
}
test('Extra-hours policy: used authorization cannot be used twice', () => {
  assert.equal(selectExtraHoursAuthorization({ ...policyArgs, alreadyUsedRequestIds: [requestId] }), null);
});
