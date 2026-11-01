import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { removeAdvisingDraftSlotGroup } from '../src/services/advisingSlotRemovalService.js';

// Requirement 78: isolated service tests. No HTTP/CSRF or live database access.
const studentId = '2cd119d5c77178a40fc22d18';
const termId = '8503c1cbd25f94ae77aea117';
const offeringId = '111111111111111111111111';
const advisorId = '333333333333333333333333';
const otherId = '222222222222222222222222';
const lecture1 = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const lecture2 = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const tutorial = 'cccccccccccccccccccccccc';
const at = new Date('2026-11-01T12:00:00.000Z');
const query = value => ({select() { return this; }, session() { return this; }, async lean() { return value; }});
const slot = (_id, type, groupNumber, assignedStudentCount=3, maximumCapacity=40) => ({
  _id, type, groupNumber, assignedStudentCount, maximumCapacity,
});
const normalSlots = () => [slot(lecture1,'LECTURE',10),slot(lecture2,'LECTURE',10),slot(tutorial,'TUTORIAL',20)];
const assignment = ids => [{courseOfferingId:offeringId, assignedSlotIds:ids, selectionType:'MANDATORY'}];

function setup(options={}) {
  const opts = {
    actor:'coordinator', studentExists:true, studentType:'ADVISING', assignedAdvisorId:advisorId,
    termExists:true, scheduleExists:true, state:'DRAFT', scheduleDate:at,
    expectedUpdatedAt:at.toISOString(), assignments:assignment([lecture1,lecture2,tutorial]),
    offeringExists:true, slots:normalSlots(), componentType:'LECTURE',
    capacityMatched:1, scheduleMatched:1, capacityThrows:false, scheduleThrows:false,
    ...options,
  };
  const calls = {started:0, ended:0, capacity:[], schedule:[], transactions:0};
  mock.method(mongoose,'startSession',async () => {
    calls.started++;
    return {async withTransaction(fn) {calls.transactions++; return fn();}, async endSession() {calls.ended++;}};
  });
  mock.method(Student,'findById',() => query(opts.studentExists ? {
    _id:studentId,studentType:opts.studentType,assignedAdvisorId:opts.assignedAdvisorId,
  }:null));
  mock.method(AcademicTerm,'exists',() => ({session:async () => opts.termExists}));
  mock.method(Schedule,'findOne',() => query(opts.scheduleExists ? {
    _id:'ffffffffffffffffffffffff',state:opts.state,scheduleType:'ADVISING',updatedAt:opts.scheduleDate,
    courseAssignments:opts.assignments,
  }:null));
  mock.method(CourseOffering,'findOne',() => query(opts.offeringExists ? {
    _id:offeringId, academicTermId:termId, slots:opts.slots,
  }:null));
  mock.method(CourseOffering,'updateOne',async (...args) => {
    calls.capacity.push(args);
    if(opts.capacityThrows) throw new Error('simulated capacity write failure');
    return {matchedCount:opts.capacityMatched,modifiedCount:opts.capacityMatched};
  });
  mock.method(Schedule,'updateOne',async (...args) => {
    calls.schedule.push(args);
    if(opts.scheduleThrows) throw new Error('simulated schedule write failure');
    return {matchedCount:opts.scheduleMatched,modifiedCount:opts.scheduleMatched};
  });
  return {calls, run:(overrides={}) => removeAdvisingDraftSlotGroup({
    studentId,termId,offeringId,componentType:opts.componentType,
    expectedUpdatedAt:opts.expectedUpdatedAt,actor:opts.actor,userId:advisorId,...overrides,
  })};
}

async function rejects(title, options, errorCode, capacityAttempts=0, scheduleAttempts=0) {
  await test(title,async () => {
    const {run,calls}=setup(options);
    try {
      await assert.rejects(run(),err => err?.code===errorCode,`Expected ${errorCode}`);
      assert.equal(calls.capacity.length,capacityAttempts,'capacity write attempts');
      assert.equal(calls.schedule.length,scheduleAttempts,'schedule write attempts');
      assert.equal(calls.ended,1,'session was closed');
    } finally {mock.restoreAll();}
  });
}

await rejects('Reject stale timestamp with SCHEDULE_CHANGED (CSRF bypassed)',
  {expectedUpdatedAt:'2020-01-01T00:00:00.000Z'},'SCHEDULE_CHANGED');
await rejects('Reject missing student',{studentExists:false},'STUDENT_NOT_FOUND');
await rejects('Reject normal student',{studentType:'NORMAL'},'STUDENT_NOT_FOUND');
await rejects('Reject unassigned advisor',{actor:'advisor',assignedAdvisorId:otherId},'ASSIGNED_ADVISOR_REQUIRED');
await rejects('Reject missing academic term',{termExists:false},'ACADEMIC_TERM_NOT_FOUND');
await rejects('Reject missing draft',{scheduleExists:false},'ADVISING_DRAFT_REQUIRED');
await rejects('Reject READY schedule',{state:'READY_FOR_STUDENT_REVIEW'},'DRAFT_NOT_EDITABLE');
await rejects('Reject PROCESSED schedule',{state:'PROCESSED'},'DRAFT_NOT_EDITABLE');
await rejects('Reject offering not selected',{assignments:[]},'COURSE_NOT_IN_DRAFT');
await rejects('Reject duplicated course assignment',
  {assignments:[...assignment([lecture1]),...assignment([lecture2])]},'COURSE_NOT_IN_DRAFT');
await rejects('Reject unavailable offering',{offeringExists:false},'INVALID_DRAFT_REFERENCE');
await rejects('Reject absent component (duplicate removal)',{componentType:'LAB'},'COMPONENT_NOT_ASSIGNED');
await rejects('Reject unknown assigned slot',{assignments:assignment([otherId])},'INVALID_DRAFT_REFERENCE');
await rejects('Reject duplicated assigned slot',{assignments:assignment([lecture1,lecture1])},'INVALID_DRAFT_REFERENCE');
await rejects('Reject incomplete group',{assignments:assignment([lecture1,tutorial])},'INVALID_DRAFT_REFERENCE');
await rejects('Reject mixed group numbers',{slots:[slot(lecture1,'LECTURE',10),slot(lecture2,'LECTURE',20),slot(tutorial,'TUTORIAL',30)]},'INVALID_DRAFT_REFERENCE');
await rejects('Reject zero reserved seats',{slots:[slot(lecture1,'LECTURE',10,0),slot(lecture2,'LECTURE',10),slot(tutorial,'TUTORIAL',20)]},'INCONSISTENT_CAPACITY');
await rejects('Reject oversubscribed group',{slots:[slot(lecture1,'LECTURE',10,41),slot(lecture2,'LECTURE',10),slot(tutorial,'TUTORIAL',20)]},'INCONSISTENT_CAPACITY');
await rejects('Reject capacity compare-and-swap race',{capacityMatched:0},'CAPACITY_CHANGED',1,0);
await rejects('Reject schedule compare-and-swap race',{scheduleMatched:0},'SCHEDULE_CHANGED',1,1);

await test('Removes all meetings from one lecture group, retains tutorial and course',async () => {
  const {run,calls}=setup();
  try {
    const result=await run();
    assert.deepEqual(result.removedSlotIds,[lecture1,lecture2]);
    assert.deepEqual(result.assignedSlotIds,[tutorial]);
    assert.equal(result.courseOfferingId,offeringId);
    assert.equal(calls.capacity.length,1);
    assert.equal(calls.schedule.length,1);
    const changes=calls.capacity[0][1].$inc;
    assert.deepEqual(Object.values(changes),[-1,-1]);
    assert.deepEqual(calls.schedule[0][1].$set['courseAssignments.$[course].assignedSlotIds'],[tutorial]);
    assert.equal(calls.ended,1);
  } finally {mock.restoreAll();}
});
await test('Mandatory course is retained after component removal',async () => {
  const {run,calls}=setup();
  try {
    await run();
    assert.equal(calls.schedule[0][1].$set['courseAssignments.$[course].assignedSlotIds'].length,1);
    assert.equal(calls.schedule[0][1].$pull,undefined);
  } finally {mock.restoreAll();}
});
await test('Assigned advisor is permitted',async () => {
  const {run,calls}=setup({actor:'advisor'});
  try {await run();assert.equal(calls.schedule.length,1);} finally {mock.restoreAll();}
});
await test('Unauthorized student role is denied before starting a transaction',async () => {
  const {run,calls}=setup({actor:'normal_student'});
  try {
    await assert.rejects(run(),err => err?.code==='FORBIDDEN');
    assert.equal(calls.started,0);
    assert.equal(calls.capacity.length,0);
    assert.equal(calls.schedule.length,0);
  } finally {mock.restoreAll();}
});
await test('Capacity update exception prevents schedule write',async () => {
  const {run,calls}=setup({capacityThrows:true});
  try {
    await assert.rejects(run(),/simulated capacity write failure/);
    assert.equal(calls.schedule.length,0);
    assert.equal(calls.ended,1);
  } finally {mock.restoreAll();}
});
await test('Schedule update exception propagates; real MongoDB transaction would roll back capacity',async () => {
  const {run,calls}=setup({scheduleThrows:true});
  try {
    await assert.rejects(run(),/simulated schedule write failure/);
    assert.equal(calls.capacity.length,1);
    assert.equal(calls.ended,1);
  } finally {mock.restoreAll();}
});
