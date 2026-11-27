import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { decideMandatoryCourseRemoval } from '../src/services/mandatoryCourseRemovalDecisionService.js';
import { addEligibleCourseToDraft } from '../src/services/advisingCourseSelectionService.js';
import { getRequiredMandatoryCourses } from '../src/services/advisingMandatoryCourseSelectionService.js';

// Fully mocked services: NO Atlas connection and NO persistent database writes.
const ids = {
  student: '111111111111111111111111', term: '222222222222222222222222',
  advisor: '333333333333333333333333', coordinator: '444444444444444444444444',
  mandatoryCourse: '555555555555555555555555', mandatoryOffering: '666666666666666666666666',
  optionalCourse: '777777777777777777777777', optionalOffering: '888888888888888888888888',
  request: '999999999999999999999999', schedule: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  slot: 'bbbbbbbbbbbbbbbbbbbbbbbb',
};

function chain(value) {
  return {
    select() { return this; }, session() { return this; },
    populate() { return this; }, lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

function setup({ withAssignedCourse = true, decisionUpdateCount = 1, scheduleState = 'DRAFT' } = {}) {
  const student = {
    _id: ids.student, studentType: 'ADVISING', assignedAdvisorId: ids.advisor,
    faculty: 'MET', major: 'CS', currentSemester: 7, gpa: 3.2,
    courseRecords: [{ courseId: ids.mandatoryCourse, status: 'failed' }],
  };
  const mandatoryCourse = {
    _id: ids.mandatoryCourse, courseCode: 'CSEN501', name: 'Database I',
    creditHours: 6, courseType: 'CORE', prerequisites: [], offeringSeasons: ['WINTER'],
    curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }],
  };
  const optionalCourse = {
    _id: ids.optionalCourse, courseCode: 'DMET502', name: 'Computer Graphics',
    creditHours: 6, courseType: 'CORE', prerequisites: [], offeringSeasons: ['WINTER'],
    curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }],
  };
  const mandatoryOffering = {
    _id: ids.mandatoryOffering, academicTermId: ids.term, courseId: ids.mandatoryCourse,
    isPublished: true, slots: [{ _id: ids.slot, assignedStudentCount: 1, maximumCapacity: 15 }],
  };
  const optionalOffering = {
    _id: ids.optionalOffering, academicTermId: ids.term, courseId: optionalCourse,
    isPublished: true, eligibleGroups: [], slots: [],
  };
  const db = {
    schedule: {
      _id: ids.schedule, studentId: ids.student, academicTermId: ids.term,
      scheduleType: 'ADVISING', state: scheduleState, version: 1,
      updatedAt: new Date('2026-11-01T10:00:00.000Z'),
      courseAssignments: withAssignedCourse
        ? [{ courseOfferingId: ids.mandatoryOffering, assignedSlotIds: [ids.slot], selectionType: 'MANDATORY' }]
        : [],
    },
    request: {
      _id: ids.request, studentId: ids.student, academicTermId: ids.term,
      courseId: ids.mandatoryCourse, status: 'PENDING',
    },
    releasedSlots: 0, schedulesChanged: 0, optionalAdds: 0,
    requestWrites: 0,
  };
  mock.method(mongoose, 'startSession', async () => ({
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  }));
  mock.method(Student, 'findById', () => chain(student));
  mock.method(AcademicTerm, 'findById', () => chain({ _id: ids.term, season: 'WINTER' }));
  mock.method(Schedule, 'findOne', () => chain(db.schedule));
  mock.method(Course, 'find', () => chain([mandatoryCourse]));
  mock.method(MandatoryCourseRemovalRequest, 'findById', () => chain(db.request));
  mock.method(MandatoryCourseRemovalRequest, 'find', (filter) =>
    chain(filter.status === 'APPROVED' && db.request.status === 'APPROVED' ? [db.request] : []));
  mock.method(MandatoryCourseRemovalRequest, 'updateOne', async (filter, update) => {
    if (db.request.status !== filter.status || decisionUpdateCount !== 1) return { modifiedCount: 0 };
    db.request.status = update.$set.status;
    db.requestWrites++;
    return { modifiedCount: 1 };
  });
  mock.method(CourseOffering, 'find', (filter) => {
    if (filter.isPublished === true) {
      if (filter.courseId) {
        return chain(
          db.request.status !== 'APPROVED'
            ? [mandatoryOffering]
            : []
        );
      }
      return chain([
        { ...mandatoryOffering, courseId: mandatoryCourse },
        { ...optionalOffering, courseId: optionalCourse },
      ]);
    }
    if (filter._id?.$in) {
      const idsInQuery = filter._id.$in.map(String);
      if (filter.academicTermId) {
        return chain(idsInQuery.length === 0 ? [] : [mandatoryOffering]);
      }
      const matched = [mandatoryOffering, optionalOffering].filter(o => idsInQuery.includes(String(o._id)));
      // Requirement 71 reads populated courseId for credit-hour checking.
      return chain(matched.map(o => ({ ...o, courseId: o === mandatoryOffering
        ? { _id: mandatoryCourse._id, creditHours: mandatoryCourse.creditHours }
        : optionalCourse })));
    }
    return chain([]);
  });
  mock.method(CourseOffering, 'updateOne', async (filter) => {
    const slot = mandatoryOffering.slots[0];
    if (String(filter._id) !== ids.mandatoryOffering ||
        String(filter.slots?.$elemMatch?._id) !== ids.slot || slot.assignedStudentCount <= 0) {
      return { modifiedCount: 0 };
    }
    slot.assignedStudentCount--;
    db.releasedSlots++;
    return { modifiedCount: 1 };
  });
  mock.method(ExtraHoursRequest, 'find', () => chain([]));
  mock.method(Schedule, 'updateOne', async (filter, update) => {
    if (filter.version != null && filter.version !== db.schedule.version) return { modifiedCount: 0 };
    if (update.$set?.courseAssignments) {
      db.schedule.courseAssignments = update.$set.courseAssignments;
      if (update.$set.state) db.schedule.state = update.$set.state;
      db.schedule.version += update.$inc.version;
      db.schedulesChanged++;
      return { modifiedCount: 1 };
    }
    if (update.$push?.courseAssignments) {
      db.schedule.courseAssignments.push(update.$push.courseAssignments);
      db.optionalAdds++;
      return { modifiedCount: 1 };
    }
    return { modifiedCount: 0 };
  });
  return {
    db,
    approve: () => decideMandatoryCourseRemoval({ requestId: ids.request, decision: 'APPROVED', responseNote: 'Approved', coordinatorId: ids.coordinator }),
    reject: () => decideMandatoryCourseRemoval({ requestId: ids.request, decision: 'REJECTED', responseNote: 'Rejected', coordinatorId: ids.coordinator }),
    add: () => addEligibleCourseToDraft({ studentId: ids.student, termId: ids.term, offeringId: ids.optionalOffering, actor: 'coordinator', userId: ids.coordinator }),
    required: () => getRequiredMandatoryCourses({ student, termId: ids.term }),
  };
}

async function withFixture(options, callback) {
  const fixture = setup(options);
  try { await callback(fixture); } finally { mock.restoreAll(); }
}

test('69 -> 71: before approval the unselected mandatory course blocks optional addition', async () => {
  await withFixture({ withAssignedCourse: false }, async ({ add, db, required }) => {
    assert.equal((await required()).length, 1);
    await assert.rejects(add(), err => err.status === 409 && err.code === 'MANDATORY_COURSES_FIRST');
    assert.equal(db.optionalAdds, 0);
  });
});

test('69 -> 71: approved removal clears mandatory requirement and permits optional addition', async () => {
  await withFixture({ withAssignedCourse: false }, async ({ approve, required, add, db }) => {
    const result = await approve();
    assert.equal(result.status, 'APPROVED');
    assert.equal(result.removedFromDraft, false);
    assert.equal((await required()).length, 0);
    const added = await add();
    assert.equal(added.selectionType, 'NON_MANDATORY');
    assert.equal(db.optionalAdds, 1);
    assert.equal(db.schedule.courseAssignments.at(-1).courseOfferingId, ids.optionalOffering);
  });
});

test('69 approval removes already-assigned mandatory course and releases its reservation', async () => {
  await withFixture({}, async ({ approve, required, db }) => {
    const result = await approve();
    assert.equal(result.removedFromDraft, true);
    assert.equal(result.releasedSlotCount, 1);
    assert.equal(db.releasedSlots, 1);
    assert.equal(db.schedule.courseAssignments.length, 0);
    assert.equal(db.schedulesChanged, 1);
    assert.equal(db.request.status, 'APPROVED');
    assert.equal((await required()).length, 0);
  });
});

test('69 approval returns a ready unprocessed schedule to draft after removing the course', async () => {
  await withFixture({ scheduleState: 'READY_FOR_STUDENT_REVIEW' }, async ({ approve, db }) => {
    await approve();
    assert.equal(db.schedule.state, 'DRAFT');
    assert.equal(db.schedule.courseAssignments.length, 0);
  });
});

test('69 rejection keeps the mandatory requirement; Requirement 71 remains blocked if not selected', async () => {
  await withFixture({ withAssignedCourse: false }, async ({ reject, add, required, db }) => {
    const result = await reject();
    assert.equal(result.status, 'REJECTED');
    assert.equal(db.schedule.courseAssignments.length, 0);
    assert.equal((await required()).length, 1);
    await assert.rejects(add(), err => err.status === 409 && err.code === 'MANDATORY_COURSES_FIRST');
    assert.equal(db.optionalAdds, 0);
    assert.equal(db.releasedSlots, 0);
  });
});

test('69 rejection preserves assigned mandatory course and reserved seats', async () => {
  await withFixture({}, async ({ reject, db }) => {
    await reject();
    assert.equal(db.schedule.courseAssignments.length, 1);
    assert.equal(db.releasedSlots, 0);
    assert.equal(db.schedulesChanged, 0);
    assert.equal(db.request.status, 'REJECTED');
  });
});

test('already-decided removal request cannot be approved twice', async () => {
  await withFixture({ withAssignedCourse: false }, async ({ approve, db }) => {
    await approve();
    await assert.rejects(approve(), err => err.status === 409 && err.code === 'REQUEST_ALREADY_DECIDED');
    assert.equal(db.requestWrites, 1);
  });
});
