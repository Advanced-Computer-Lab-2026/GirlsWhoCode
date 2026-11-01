import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { changeAdvisingDraftSlotGroup } from '../src/services/advisingSlotChangeService.js';

// Requirement 77 service-level tests. In-memory mocks only; no Atlas connection.
const studentId = '2cd119d5c77178a40fc22d18';
const termId = '8503c1cbd25f94ae77aea117';
const offeringId = '111111111111111111111111';
const otherId = '222222222222222222222222';
const advisorId = '333333333333333333333333';
const oldId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const newId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const anotherId = 'cccccccccccccccccccccccc';
const retainedId = 'dddddddddddddddddddddddd';
const otherSlotId = 'eeeeeeeeeeeeeeeeeeeeeeee';
const at = new Date('2026-11-01T12:00:00.000Z');
const q = value => ({ select() { return this; }, session() { return this; }, async lean() { return value; } });
const slot = (_id, type, groupNumber, day, startTime, endTime, assignedStudentCount = 3, maximumCapacity = 40) => ({
  _id, type, groupNumber, day, startTime, endTime, assignedStudentCount, maximumCapacity,
  room: `room-${_id}`, instructorIds: [],
});
const defaults = () => [
  slot(oldId, 'LECTURE', 30, 1, '08:00', '10:00'),
  slot(newId, 'LECTURE', 10, 5, '08:00', '10:00', 0),
  slot(retainedId, 'TUTORIAL', 30, 2, '10:00', '12:00'),
];
function setup(opts = {}) {
  const o = { actor: 'coordinator', studentType: 'ADVISING', assignedAdvisorId: advisorId, studentExists: true,
    termExists: true, draftExists: true, state: 'DRAFT', expectedUpdatedAt: at.toISOString(),
    assignments: [{ courseOfferingId: offeringId, assignedSlotIds: [oldId, retainedId], selectionType: 'MANDATORY' }],
    hasOffering: true, published: true, slots: defaults(), newSlotIds: [newId], componentType: 'LECTURE',
    otherOffering: null, capacityMatch: 1, scheduleMatch: 1, capacityThrows: false, scheduleThrows: false, ...opts };
  const stats = { capacityWrites: [], scheduleWrites: [], ended: false, transaction: false };
  mock.method(mongoose, 'startSession', async () => ({
    async withTransaction(fn) { stats.transaction = true; return fn(); },
    async endSession() { stats.ended = true; },
  }));
  mock.method(Student, 'findById', () => q(o.studentExists ? { _id: studentId, studentType: o.studentType, assignedAdvisorId: o.assignedAdvisorId } : null));
  mock.method(AcademicTerm, 'exists', () => ({ session: async () => o.termExists }));
  const schedule = o.draftExists ? { _id: 'ffffffffffffffffffffffff', state: o.state, updatedAt: at,
    courseAssignments: o.assignments } : null;
  mock.method(Schedule, 'findOne', () => q(schedule));
  const offering = o.hasOffering ? { _id: offeringId, academicTermId: termId, isPublished: o.published, slots: o.slots } : null;
  mock.method(CourseOffering, 'findOne', filter => q(String(filter._id) === otherId ? o.otherOffering : offering));
  mock.method(CourseOffering, 'find', () => q([offering, o.otherOffering].filter(Boolean)));
  mock.method(CourseOffering, 'updateOne', async (filter, update, options) => {
    stats.capacityWrites.push({ filter, update, options });
    if (o.capacityThrows) throw new Error('simulated capacity update failure');
    return { matchedCount: o.capacityMatch, modifiedCount: o.capacityMatch };
  });
  mock.method(Schedule, 'updateOne', async (filter, update, options) => {
    stats.scheduleWrites.push({ filter, update, options });
    if (o.scheduleThrows) throw new Error('simulated schedule update failure');
    return { matchedCount: o.scheduleMatch, modifiedCount: o.scheduleMatch };
  });
  return { stats, run: (overrides={}) => changeAdvisingDraftSlotGroup({
    studentId, termId, offeringId, componentType:o.componentType, newSlotIds:o.newSlotIds,
    expectedUpdatedAt:o.expectedUpdatedAt, actor:o.actor, userId:advisorId, ...overrides,
  }) };
}
async function rejection(title, options, code, capacityAttempts=0, scheduleAttempts=0) {
  await test(title, async () => {
    const { stats, run } = setup(options);
    try {
      await assert.rejects(run(), error => error?.code === code, `Expected ${code}`);
      assert.equal(stats.capacityWrites.length, capacityAttempts, 'capacity update attempts');
      assert.equal(stats.scheduleWrites.length, scheduleAttempts, 'schedule update attempts');
      assert.equal(stats.ended, true, 'session closed');
    } finally { mock.restoreAll(); }
  });
}

await rejection('Missing student', { studentExists: false }, 'STUDENT_NOT_FOUND');
await rejection('Non-advising student', { studentType: 'NORMAL' }, 'STUDENT_NOT_FOUND');
await rejection('Advisor not assigned to student (current policy)', { actor: 'advisor', assignedAdvisorId: otherId }, 'ASSIGNED_ADVISOR_REQUIRED');
await rejection('Missing academic term', { termExists: false }, 'ACADEMIC_TERM_NOT_FOUND');
await rejection('Missing draft', { draftExists: false }, 'ADVISING_DRAFT_REQUIRED');
await rejection('READY schedule cannot be changed', { state: 'READY_FOR_STUDENT_REVIEW' }, 'DRAFT_NOT_EDITABLE');
await rejection('PROCESSED schedule cannot be changed', { state: 'PROCESSED' }, 'DRAFT_NOT_EDITABLE');
await rejection('Stale expectedUpdatedAt', { expectedUpdatedAt: new Date('2026-10-01').toISOString() }, 'SCHEDULE_CHANGED');
await rejection('Course not selected', { assignments: [] }, 'COURSE_NOT_IN_DRAFT');
await rejection('Duplicate course assignment', { assignments: [
  { courseOfferingId: offeringId, assignedSlotIds: [oldId] }, { courseOfferingId: offeringId, assignedSlotIds: [oldId] },
] }, 'COURSE_NOT_IN_DRAFT');
await rejection('Missing offering', { hasOffering: false }, 'INVALID_DRAFT_REFERENCE');
await rejection('Unpublished offering', { published: false }, 'OFFERING_UNPUBLISHED');
await rejection('Component not previously assigned', { componentType: 'LAB' }, 'COMPONENT_NOT_ASSIGNED');
await rejection('Current slot ID missing from offering', { assignments: [{courseOfferingId:offeringId,assignedSlotIds:[anotherId]}] }, 'INVALID_DRAFT_REFERENCE');
await rejection('Current group is incomplete', { slots: [...defaults(), slot(anotherId, 'LECTURE', 30, 3, '08:00', '10:00')] }, 'INVALID_DRAFT_REFERENCE');
await rejection('Duplicate target slot IDs', { newSlotIds: [newId,newId] }, 'DUPLICATE_SLOT');
await rejection('Empty replacement', { newSlotIds: [] }, 'INVALID_SLOT');
await rejection('Replacement from wrong component', { newSlotIds: [retainedId] }, 'INVALID_SLOT');
await rejection('Replacement contains unknown slot ID', { newSlotIds: [anotherId] }, 'INVALID_SLOT');
await rejection('Replacement is current group', { newSlotIds: [oldId] }, 'SAME_GROUP');
await rejection('Replacement group incomplete', { slots: [...defaults(), slot(anotherId,'LECTURE',10,4,'08:00','10:00')] }, 'INCOMPLETE_GROUP');
await rejection('Target group full', { slots: defaults().map(s=>s._id===newId?{...s,assignedStudentCount:40}:s) }, 'SLOT_FULL');
await rejection('Original seat count zero', { slots: defaults().map(s=>s._id===oldId?{...s,assignedStudentCount:0}:s) }, 'INCONSISTENT_CAPACITY');
await rejection('Invalid target capacity', { slots: defaults().map(s=>s._id===newId?{...s,assignedStudentCount:41}:s) }, 'INCONSISTENT_CAPACITY');
await rejection('Target meeting clashes with retained tutorial', { slots: defaults().map(s=>s._id===newId?{...s,day:2,startTime:'11:00',endTime:'13:00'}:s) }, 'TIMETABLE_CONFLICT');
await rejection('Capacity write loses race', {capacityMatch:0}, 'CAPACITY_CHANGED',1,0);
await rejection('Draft write loses race', {scheduleMatch:0}, 'SCHEDULE_CHANGED',1,1);

await test('Successful group change preserves tutorial and updates both seat groups', async () => {
  const { stats, run } = setup();
  try {
    const result = await run();
    assert.equal(result.componentType, 'LECTURE');
    assert.deepEqual(result.assignedSlotIds, [retainedId,newId]);
    assert.equal(stats.capacityWrites.length,1);
    assert.equal(stats.scheduleWrites.length,1);
    assert.equal(stats.capacityWrites[0].update.$inc['slots.$[seat0].assignedStudentCount'],-1);
    assert.equal(stats.capacityWrites[0].update.$inc['slots.$[seat1].assignedStudentCount'],1);
    assert.deepEqual(stats.scheduleWrites[0].update.$set['courseAssignments.$[course].assignedSlotIds'],[retainedId,newId]);
    assert.equal(stats.ended,true);
  } finally { mock.restoreAll(); }
});
await test('Assigned advisor may change slots under current policy', async () => {
  const { run, stats } = setup({actor:'advisor'});
  try { await run(); assert.equal(stats.scheduleWrites.length,1); }
  finally { mock.restoreAll(); }
});
await test('Unauthorized role rejected before starting session', async () => {
  const { run,stats } = setup({actor:'student'});
  try { await assert.rejects(run(),e=>e?.code==='FORBIDDEN'); assert.equal(stats.capacityWrites.length,0); }
  finally { mock.restoreAll(); }
});
await test('Capacity write error propagates and schedule write is not attempted', async () => {
  const {run,stats}=setup({capacityThrows:true});
  try { await assert.rejects(run(),/simulated capacity update failure/); assert.equal(stats.scheduleWrites.length,0); assert.equal(stats.ended,true); }
  finally { mock.restoreAll(); }
});
await test('Schedule write error propagates (MongoDB transaction must roll back)', async () => {
  const {run,stats}=setup({scheduleThrows:true});
  try { await assert.rejects(run(),/simulated schedule update failure/); assert.equal(stats.capacityWrites.length,1); assert.equal(stats.ended,true); }
  finally { mock.restoreAll(); }
});
