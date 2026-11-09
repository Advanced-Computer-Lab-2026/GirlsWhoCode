import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';

import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { SlotChangeRequest } from '../src/models/SlotChangeRequest.js';

import {
  decideStaffSlotChangeRequest,
} from '../src/services/staffSlotChangeDecisionService.js';

if (process.env.RUN_REQ48_DB_TEST !== '1') {
  throw new Error(
    'Set RUN_REQ48_DB_TEST=1 to run this isolated database test.',
  );
}

if (!process.env.MONGO_URI) {
  throw new Error('MONGO_URI is missing from server/.env.');
}

const dbName = `acl_req48_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
const oid = () => new mongoose.Types.ObjectId();
const sid = (value) => String(value);

const termId = oid();
const offeringId = oid();
const advisorId = oid();

const studentIds = [oid(), oid()];
const scheduleIds = [oid(), oid()];
const requestIds = [oid(), oid()];

const oldIds = [oid(), oid()];
const targetId = oid();

let connected = false;

function meeting(
  _id,
  groupNumber,
  day,
  assignedStudentCount,
  maximumCapacity,
) {
  return {
    _id,
    type: 'LECTURE',
    groupNumber,
    instructorIds: [],
    day,
    startTime: '08:00',
    endTime: '10:00',
    room: `REQ48-Room-${groupNumber}`,
    assignedStudentCount,
    maximumCapacity,
  };
}

async function snapshot() {
  const [offering, schedules, requests, students] =
    await Promise.all([
      CourseOffering.findById(offeringId).lean(),

      Schedule.find({
        _id: { $in: scheduleIds },
      }).sort({ _id: 1 }).lean(),

      SlotChangeRequest.find({
        _id: { $in: requestIds },
      }).sort({ _id: 1 }).lean(),

      Student.find({
        _id: { $in: studentIds },
      }).sort({ _id: 1 }).lean(),
    ]);

  return { offering, schedules, requests, students };
}

try {
  await mongoose.connect(process.env.MONGO_URI, {
    dbName,
    serverSelectionTimeoutMS: 12000,
  });

  connected = true;

  assert.equal(mongoose.connection.name, dbName);
  console.log('Isolated Req 48 database:', dbName);

  await Promise.all([
    Student.init(),
    Schedule.init(),
    AcademicTerm.init(),
    CourseOffering.init(),
    SlotChangeRequest.init(),
  ]);

  await AcademicTerm.create({
    _id: termId,
    academicYear: '2098/2099',
    season: 'WINTER',
    registrationStartDate: new Date('2098-01-01'),
    registrationEndDate: new Date('2098-01-02'),
    termStartDate: new Date('2098-01-03'),
    termEndDate: new Date('2098-04-30'),
    teachingStartDate: new Date('2098-01-04'),
    teachingEndDate: new Date('2098-04-15'),
    advisingDeadline: new Date('2098-01-05'),
    wholeScheduleSwapDeadline: new Date('2098-01-06'),
  });

  await CourseOffering.create({
    _id: offeringId,
    courseId: oid(),
    academicTermId: termId,
    isPublished: true,
    slots: [
      meeting(oldIds[0], 1, 1, 1, 5),
      meeting(oldIds[1], 2, 2, 1, 5),
      meeting(targetId, 3, 3, 0, 1),
    ],
  });

  await Student.create(
    studentIds.map((_id, index) => ({
      _id,
      userId: oid(),
      studentNumber: `REQ48-${dbName}-${index}`,
      studentType: 'ADVISING',
      faculty: 'MET',
      major: 'CS',
      currentSemester: 7,
      enrollmentStatus: 'active',
      academicStanding: 'good_academic_standing',
      assignedAdvisorId: advisorId,
      workflowStatus: 'ready_for_student_review',
      workflowLastUpdatedAt: new Date(),
      completedHours: 100,
      gpa: 3.2,
    })),
  );

  const schedules = await Schedule.create(
    scheduleIds.map((_id, index) => ({
      _id,
      studentId: studentIds[index],
      academicTermId: termId,
      scheduleType: 'ADVISING',
      state: 'READY_FOR_STUDENT_REVIEW',
      courseAssignments: [{
        courseOfferingId: offeringId,
        assignedSlotIds: [oldIds[index]],
        selectionType: 'NON_MANDATORY',
      }],
    })),
  );

  const requests = await SlotChangeRequest.create(
    requestIds.map((_id, index) => ({
      _id,
      studentId: studentIds[index],
      scheduleId: scheduleIds[index],
      courseOfferingId: offeringId,
      componentType: 'LECTURE',
      currentSlotId: oldIds[index],
      status: 'PENDING',
    })),
  );

  const approve = (index) => ({
    actor: 'coordinator',
    staffUserId: sid(advisorId),
    requestId: sid(requestIds[index]),
    input: {
      decision: 'APPROVED',
      replacementSlotId: sid(targetId),
      expectedUpdatedAt:
        requests[index].updatedAt.toISOString(),
      expectedScheduleUpdatedAt:
        schedules[index].updatedAt.toISOString(),
    },
  });

  // Force a failure after the seat and schedule writes.
  const beforeRollback = await snapshot();
  const originalUpdate = SlotChangeRequest.updateOne;

  SlotChangeRequest.updateOne = () => {
    throw Object.assign(
      new Error('Intentional isolated rollback check.'),
      { code: 'TEST_ROLLBACK' },
    );
  };

  try {
    await assert.rejects(
      decideStaffSlotChangeRequest(approve(0)),
      { code: 'TEST_ROLLBACK' },
    );
  } finally {
    SlotChangeRequest.updateOne = originalUpdate;
  }

  assert.deepEqual(await snapshot(), beforeRollback);

  console.log(
    'PASS: Forced failure rolled back seats, schedule, request and student lock.',
  );

  // Both students compete for the same single remaining seat.
  const outcomes = await Promise.allSettled([
    decideStaffSlotChangeRequest(approve(0)),
    decideStaffSlotChangeRequest(approve(1)),
  ]);

  assert.equal(
    outcomes.filter(
      (item) => item.status === 'fulfilled',
    ).length,
    1,
  );

  const failure = outcomes.find(
    (item) => item.status === 'rejected',
  );

  assert.equal(failure.reason.status, 409);

  assert.ok(
    ['SLOT_FULL', 'CAPACITY_CHANGED']
      .includes(failure.reason.code),
  );

  const afterRace = await snapshot();

  const seats = new Map(
    afterRace.offering.slots.map(
      (slot) => [sid(slot._id), slot.assignedStudentCount],
    ),
  );

  assert.equal(seats.get(sid(targetId)), 1);

  assert.equal(
    seats.get(sid(oldIds[0])) +
      seats.get(sid(oldIds[1])),
    1,
  );

  assert.equal(
    afterRace.requests.filter(
      (request) => request.status === 'APPROVED',
    ).length,
    1,
  );

  assert.equal(
    afterRace.requests.filter(
      (request) => request.status === 'PENDING',
    ).length,
    1,
  );

  assert.equal(
    afterRace.schedules.filter((schedule) =>
      schedule.courseAssignments[0]
        .assignedSlotIds.some(
          (value) => sid(value) === sid(targetId),
        ),
    ).length,
    1,
  );

  assert.ok(
    afterRace.schedules.every(
      (schedule) =>
        schedule.state === 'READY_FOR_STUDENT_REVIEW',
    ),
  );

  console.log(
    'PASS: Two competing approvals assigned the final seat to exactly one student.',
  );

  // Replaying approval must not change seats or any other records.
  const winner = outcomes.findIndex(
    (item) => item.status === 'fulfilled',
  );

  await assert.rejects(
    decideStaffSlotChangeRequest(approve(winner)),
    { code: 'REQUEST_NOT_PENDING' },
  );

  assert.deepEqual(await snapshot(), afterRace);

  console.log(
    'PASS: Replaying approval did not change any records.',
  );

  // Reject the remaining request without changing seats.
  const pending = afterRace.requests.find(
    (request) => request.status === 'PENDING',
  );

  await decideStaffSlotChangeRequest({
    actor: 'coordinator',
    staffUserId: sid(advisorId),
    requestId: sid(pending._id),
    input: {
      decision: 'REJECTED',
      expectedUpdatedAt: pending.updatedAt.toISOString(),
    },
  });

  const final = await snapshot();

  assert.deepEqual(final.offering, afterRace.offering);

  assert.equal(
    final.requests.filter(
      (request) => request.status === 'REJECTED',
    ).length,
    1,
  );

  assert.equal(
    final.requests.filter(
      (request) => request.status === 'PENDING',
    ).length,
    0,
  );

  assert.ok(
    final.schedules.every(
      (schedule) =>
        schedule.state === 'READY_FOR_STUDENT_REVIEW',
    ),
  );

  console.log(
    'PASS: Rejection preserved seats; resolving all requests did not process schedules.',
  );

  console.log(
    'PASS: All Req 48 isolated database checks passed.',
  );
} catch (error) {
  console.error(
    'FAIL:',
    error.code ?? error.name,
    error.message,
  );

  process.exitCode = 1;
} finally {
  if (connected) {
    try {
      assert.equal(mongoose.connection.name, dbName);

      // Delete only this run's explicitly allocated fixture IDs.
      await SlotChangeRequest.deleteMany({
        _id: { $in: requestIds },
      });

      await Schedule.deleteMany({
        _id: { $in: scheduleIds },
      });

      await Student.deleteMany({
        _id: { $in: studentIds },
      });

      await CourseOffering.deleteMany({
        _id: offeringId,
      });

      await AcademicTerm.deleteMany({
        _id: termId,
      });

      console.log(
        "Removed this run's isolated test records.",
      );
    } catch (error) {
      console.error(
        'Fixture cleanup failed:',
        error.message,
      );

      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  }
}