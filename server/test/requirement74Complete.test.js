import mongoose from 'mongoose';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Student } from '../src/models/Student.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { createAdvisingDraft } from '../src/services/advisingDraftService.js';

const id = '507f1f77bcf86cd799439011';
const termId = '507f1f77bcf86cd799439012';
function query(result) { return { select() { return { lean: async () => result }; } }; }
function setup({ student = { _id:id, studentType:'ADVISING' }, term = { _id:termId }, existing = null, create } = {}) {
  const calls=[];
  const session = { withTransaction: (work) => work(), async endSession() {} };
  mock.method(mongoose, 'startSession', async () => session);
  mock.method(Student, 'updateOne', async (_student, update, options) => {
    assert.equal(options.session, session);
    calls.workflow = update.$set;
    return { matchedCount: 1 };
  });
  mock.method(Student,'findById', () => query(student));
  mock.method(AcademicTerm,'findById', () => query(term));
  mock.method(Schedule,'findOne', () => query(existing));
  mock.method(Schedule,'create', async ([data], options) => { assert.equal(options.session, session); calls.push(data); if (create) return create(data); return { _id: id, ...data, version:1 }; });
  return calls;
}
async function isolated(name, options, check) {
  await test(name, async () => {
    const calls=setup(options);
    try { await check(calls); } finally { mock.restoreAll(); }
  });
}
await isolated('Empty advising draft persists as DRAFT with no courses', {}, async calls => {
  const result=await createAdvisingDraft({studentId:id,termId});
  assert.equal(calls.length,1);
  assert.equal(calls[0].scheduleType,'ADVISING');
  assert.equal(calls[0].state,'DRAFT');
  assert.deepEqual(calls[0].courseAssignments,[]);
  assert.equal(result.state,'DRAFT');
  assert.equal(calls.workflow.workflowStatus, 'draft');
  assert.equal(calls.workflow.blockingStep, 'ADVISOR_REVIEW_REQUIRED');
  assert.ok(calls.workflow.workflowLastUpdatedAt instanceof Date);
  assert.deepEqual(result.courses,[]);
});
await isolated('Existing schedule is not overwritten or duplicated', {existing:{_id:id}}, async calls => {
  await assert.rejects(createAdvisingDraft({studentId:id,termId}), {code:'SCHEDULE_ALREADY_EXISTS',status:409});
  assert.equal(calls.length,0);
});
await isolated('Non-advising student cannot create advising draft', {student:{_id:id,studentType:'NORMAL'}}, async calls => {
  await assert.rejects(createAdvisingDraft({studentId:id,termId}), {code:'NOT_ADVISING_STUDENT',status:409});
  assert.equal(calls.length,0);
});
await isolated('Missing student is rejected without writes', {student:null}, async calls => {
  await assert.rejects(createAdvisingDraft({studentId:id,termId}), {code:'STUDENT_NOT_FOUND',status:404});
  assert.equal(calls.length,0);
});
await isolated('Missing academic term is rejected without writes', {term:null}, async calls => {
  await assert.rejects(createAdvisingDraft({studentId:id,termId}), {code:'TERM_NOT_FOUND',status:404});
  assert.equal(calls.length,0);
});
await isolated('Concurrent duplicate-key creation is converted to a conflict', {create:async()=>{throw Object.assign(new Error('duplicate'),{code:11000});}}, async calls => {
  await assert.rejects(createAdvisingDraft({studentId:id,termId}), {code:'SCHEDULE_ALREADY_EXISTS',status:409});
  assert.equal(calls.length,1);
});

test('Requirement 74 UI integration smoke checks (static; not a rendered UI test)', () => {
  // Ensure these paths are present in the user's actual project, not an isolated test-only directory.
  const panel=readFileSync(new URL('../../client/src/features/student-scheduling/DraftPersistencePanel.jsx',import.meta.url),'utf8');
  const page=readFileSync(new URL('../../client/src/pages/StaffStudentSchedulingPage.jsx',import.meta.url),'utf8');
  assert.match(panel,/getStudentSchedule\(studentId, termId\)/);
  assert.match(panel,/saved\.scheduleType !== 'ADVISING'/);
  assert.match(panel,/saved\.state !== 'DRAFT'/);
  assert.match(panel,/setFeedback\(\{\s*type: 'success'/);
  assert.doesNotMatch(panel, /(?:post|put|patch|delete)\s*\(/i, 'Verification panel must not write the schedule');
  assert.match(page,/visibleSchedule\.data\.state === 'DRAFT'/);
  assert.match(page,/<DraftPersistencePanel/);
  // Previous bug: callback refresh unmounted the panel, losing success feedback.
  const renderedPanel=page.match(/<DraftPersistencePanel\b[\s\S]*?\/>/)?.[0] ?? '';
  assert.doesNotMatch(renderedPanel,/onVerified\s*=/,'Do not remount the panel after verifying it');
});
