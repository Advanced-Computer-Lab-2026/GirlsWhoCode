import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Schedule } from '../src/models/Schedule.js';
import { changeAdvisingDraftSlotGroup } from '../src/services/advisingSlotChangeService.js';
import dns from 'node:dns';

dns.setServers(['8.8.8.8']);

// Runs only against an isolated, automatically-created database on the same cluster.
// Never points at, inserts into, or deletes any records in the normal app database.
if (process.env.RUN_REQ77_DB_TEST !== '1') {
  console.error('Set RUN_REQ77_DB_TEST=1 explicitly to enable this database integration test.');
  process.exit(1);
}
if (!process.env.MONGO_URI) throw new Error('MONGO_URI missing from server/.env');

const dbName = `acl_req77_${randomUUID().slice(0, 8)}`;
const oid = () => new mongoose.Types.ObjectId();
const slot = (groupNumber, assignedStudentCount, maximumCapacity, day, time, room) => ({
  _id: oid(), type: 'LECTURE', groupNumber, instructorIds: [], day,
  startTime: time, endTime: time === '08:00' ? '10:00' : '12:00', room,
  assignedStudentCount, maximumCapacity,
});

let connected = false;
try {
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 12000 });
  connected = true;
  console.log('Running Requirement 77 concurrent-seat test in isolated database:', dbName);

  const advisorId = oid();
  const term = await AcademicTerm.create({
    academicYear: '2098/2099', season: 'WINTER',
    registrationStartDate: new Date('2098-01-01'), registrationEndDate: new Date('2098-01-02'),
    termStartDate: new Date('2098-01-03'), termEndDate: new Date('2098-04-30'),
    teachingStartDate: new Date('2098-01-04'), teachingEndDate: new Date('2098-04-15'),
    advisingDeadline: new Date('2098-01-05'), wholeScheduleSwapDeadline: new Date('2098-01-06'),
  });
  const sourceA = slot(11, 1, 3, 1, '08:00', 'Room-A');
  const sourceB = slot(12, 1, 3, 2, '08:00', 'Room-B');
  const target = slot(20, 0, 1, 3, '10:00', 'Room-C');
  const offering = await CourseOffering.create({
    courseId: oid(), academicTermId: term._id, isPublished: true,
    slots: [sourceA, sourceB, target],
  });
  const students = await Student.create([1, 2].map(i => ({
    userId: oid(), studentNumber: `REQ77-${dbName}-${i}`,
    studentType: 'ADVISING', faculty: 'MET', major: 'CS', currentSemester: 7,
    enrollmentStatus: 'active', academicStanding: 'good_academic_standing',
    assignedAdvisorId: advisorId, workflowStatus: 'draft',
    workflowLastUpdatedAt: new Date(), completedHours: 100, gpa: 3.2,
  })));
  const schedules = await Schedule.create(students.map((student, i) => ({
    studentId: student._id, academicTermId: term._id, scheduleType: 'ADVISING', state: 'DRAFT',
    courseAssignments: [{ courseOfferingId: offering._id,
      assignedSlotIds: [i === 0 ? sourceA._id : sourceB._id], selectionType: 'NON_MANDATORY' }],
  })));
  const requestFor = (i) => ({
    studentId: String(students[i]._id), termId: String(term._id),
    offeringId: String(offering._id), componentType: 'LECTURE',
    newSlotIds: [String(target._id)],
    expectedUpdatedAt: schedules[i].updatedAt.toISOString(),
    actor: 'coordinator', userId: String(advisorId),
  });

  const outcomes = await Promise.allSettled([
    changeAdvisingDraftSlotGroup(requestFor(0)),
    changeAdvisingDraftSlotGroup(requestFor(1)),
  ]);
  const successes = outcomes.filter(x => x.status === 'fulfilled');
  const failures = outcomes.filter(x => x.status === 'rejected');
  console.log('Concurrent results:', outcomes.map(x => x.status === 'fulfilled'
    ? 'SUCCESS' : `REJECTED (${x.reason?.code ?? x.reason?.name ?? 'ERROR'})`));

  const persistedOffering = await CourseOffering.findById(offering._id).lean();
  const persistedSchedules = await Schedule.find({ academicTermId: term._id }).lean();
  const byId = new Map(persistedOffering.slots.map(s => [String(s._id), s]));
  const targetCount = byId.get(String(target._id)).assignedStudentCount;
  const oldCounts = [sourceA, sourceB].map(s => byId.get(String(s._id)).assignedStudentCount);
  const targetOwners = persistedSchedules.filter(s => s.courseAssignments[0].assignedSlotIds.some(sid => String(sid) === String(target._id))).length;
  console.log('Final capacity: target =', targetCount, '/ 1; original groups =', oldCounts);
  console.log('Schedules assigned to target:', targetOwners);

  assert.equal(successes.length, 1, 'Exactly one competing change must succeed');
  assert.equal(failures.length, 1, 'The competing change must fail');
  assert.equal(targetCount, 1, 'Last seat must not be oversubscribed');
  assert.equal(targetOwners, 1, 'Exactly one student must receive the last seat');
  assert.equal(oldCounts[0] + oldCounts[1], 1, 'Exactly one original reservation must remain');
  assert.ok(oldCounts.every(n => n === 0 || n === 1));
  console.log('PASS: Only one student obtained the final seat, with consistent schedules and seat counts.');
} catch (err) {
  console.error('FAIL:', err);
  process.exitCode = 1;
} finally {
  if (connected) {
    try {
      if (mongoose.connection.name === dbName) {
        await mongoose.connection.dropDatabase();
        console.log('Removed isolated test database:', dbName);
      } else {
        console.error('Database name changed; cleanup skipped for safety.');
        process.exitCode = 1;
      }
    } catch (cleanupErr) {
      console.error('Could not remove test database:', dbName, cleanupErr.message);
      process.exitCode = 1;
    }
    await mongoose.disconnect();
  }
}
