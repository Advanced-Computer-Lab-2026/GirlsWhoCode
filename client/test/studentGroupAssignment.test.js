import test from 'node:test';
import assert from 'node:assert/strict';
import { compatibilityIssues, contextKey, freezeOperation, outcomeForError, readAssignmentCriteria, recoverReceipt, runAssignmentBatch, templateFingerprint } from '../src/features/student-group-assignment/assignmentWorkflow.js';
const termId = 'b'.repeat(24), templateId = 'c'.repeat(24);
const context = { mode: 'assign', termId, major: 'CS', semester: '5' };
const term = { academicYear: '2026/2027', season: 'Winter' };
const group = { _id: templateId, academicTermId: termId, major: 'CS', semester: 5, studyGroupNumber: 2, publicationStatus: 'PUBLISHED', updatedAt: '2026-11-15', courseAssignments: [] };
const students = Array.from({ length: 3 }, (_, i) => ({ id: String(i + 1).repeat(24), fullName: `Student ${i + 1}`, studentNumber: `64-${i + 1}`, studentType: 'NORMAL', major: 'CS', currentSemester: 5 }));
const operation = (mode = 'assign') => freezeOperation({ ...context, mode }, term, group, students);
const success = async studentId => ({ studentId, academicTermId: termId, standardTemplateId: templateId, state: 'PROCESSED', version: 4, studyGroupNumber: 2 });
const httpError = status => Object.assign(new Error('Isolated failure'), { response: { status, data: { error: { message: 'Capacity exhausted' } } } });

test('URL restores supported context, search, page and both modes; rejects malformed identifiers', () => {
  const criteria = readAssignmentCriteria(new URLSearchParams({ ...context, search: 'name@guc.edu.eg', page: 2, groupId: templateId }));
  assert.equal(criteria.termId, termId); assert.equal(criteria.page, 2); assert.equal(criteria.search, 'name@guc.edu.eg');
  assert.equal(readAssignmentCriteria(new URLSearchParams('mode=reassign')).mode, 'reassign');
  const invalid = readAssignmentCriteria(new URLSearchParams('termId=https://evil.test&groupId=no&semester=-1&page=NaN'));
  assert.equal(invalid.termId, ''); assert.equal(invalid.groupId, ''); assert.equal(invalid.semester, ''); assert.equal(invalid.page, 1);
});
test('context clears selection on mode, term, major or semester, but not search, page or group', () => {
  assert.equal(contextKey(context), contextKey({ ...context, search: 'new', page: 2, groupId: templateId }));
  for (const [field, value] of [['mode','reassign'],['termId','d'.repeat(24)],['major','DMET'],['semester','7']]) assert.notEqual(contextKey(context), contextKey({ ...context, [field]: value }));
});
test('known compatibility validates Normal type, major, semester, publication and term without inventing assignment eligibility', () => {
  assert.deepEqual(compatibilityIssues(students[0], group, context), []);
  for (const student of [{ ...students[0], studentType: 'ADVISING' }, { ...students[0], major: 'DMET' }, { ...students[0], currentSemester: 7 }]) assert.ok(compatibilityIssues(student, group, context).length);
  for (const template of [null, { ...group, publicationStatus: 'DRAFT' }, { ...group, academicTermId: 'd'.repeat(24) }, { ...group, major: 'DMET' }, { ...group, semester: 7 }]) assert.ok(compatibilityIssues(students[0], template, context).length);
  assert.deepEqual(compatibilityIssues({ ...students[0], workflowStatus: 'schedule_assigned' }, group, context), []);
});
test('confirmation snapshot is detached, deeply frozen and supports reassignment', () => {
  const input = structuredClone(students), snapshot = freezeOperation({ ...context, mode: 'reassign' }, term, group, input);
  input[0].fullName = 'Changed'; assert.equal(snapshot.students[0].fullName, 'Student 1');
  assert.throws(() => { snapshot.students[0].id = students[1].id; }, TypeError);
  assert.equal(snapshot.mode, 'reassign'); assert.equal(snapshot.termId, termId); assert.equal(snapshot.templateId, templateId);
  assert.notEqual(templateFingerprint(group), templateFingerprint({ ...group, updatedAt: 'new' }));
});
test('empty, duplicate, excessive and incompatible selections cannot freeze an operation', () => {
  for (const selected of [[], [students[0], students[0]], Array.from({length:101},(_,i)=>({...students[0], id:String(i)})), [{...students[0], major:'DMET'}]]) assert.throws(() => freezeOperation(context, term, group, selected));
});
test('HTTP rejection is confirmed failure; timeout, 5xx and interrupted responses require verification', () => {
  for (const status of [400,401,403,404,409,422,429]) assert.equal(outcomeForError(httpError(status)), 'failed');
  for (const error of [httpError(408),httpError(500),httpError(503),new Error('timeout'), {code:'ERR_CANCELED'}]) assert.equal(outcomeForError(error), 'uncertain');
});
test('all-success runs sequentially, with a persisted sending marker before each mutation', async () => {
  const journal=[], calls=[]; let active=0, max=0;
  const result = await runAssignmentBatch(operation(), { publish: async results => journal.push(results), assign: async id => { assert.equal(journal.at(-1).find(result=>result.student.id===id).status,'sending'); calls.push(id); max=Math.max(max,++active); await new Promise(resolve=>setTimeout(resolve,2)); active--; return success(id); } });
  assert.equal(max,1); assert.deepEqual(calls, students.map(student=>student.id)); assert.deepEqual(result.results.map(result=>result.status), ['success','success','success']); assert.equal(journal.length,6);
});
test('partial failure keeps accurate individual outcomes and continues only after confirmed rejections', async () => {
  const result=await runAssignmentBatch(operation(), { publish:()=>{}, assign:async id=>{ if(id===students[1].id) throw httpError(409); return success(id); } });
  assert.deepEqual(result.results.map(result=>result.status), ['success','failed','success']); assert.equal(result.results[1].message,'Capacity exhausted');
});
test('all confirmed failures are never labelled success', async () => {
  const result=await runAssignmentBatch(operation(), { publish:()=>{}, assign:async()=>{throw httpError(422);} });
  assert.ok(result.results.every(result=>result.status==='failed'));
});
test('uncertain outcome stops subsequent mutations, with no automatic retry', async () => {
  const calls=[];
  const result=await runAssignmentBatch(operation(), { publish:()=>{}, assign:async id=>{calls.push(id); if(id===students[1].id) throw new Error('network timeout after possible commit'); return success(id);} });
  assert.deepEqual(result.results.map(result=>result.status), ['success','uncertain','not_attempted']); assert.equal(calls.length,2); assert.equal(new Set(calls).size,2);
});
test('mismatched successful response is uncertain and halts the sequence', async () => {
  let calls=0; const result=await runAssignmentBatch(operation(), { publish:()=>{}, assign:async()=>{calls++; return {...await success(students[0].id), standardTemplateId:'d'.repeat(24)};} });
  assert.equal(calls,1); assert.equal(result.results[0].status,'uncertain'); assert.equal(result.results[1].status,'not_attempted');
});
test('authorization failure stops the remainder of a batch', async () => {
  let calls=0; const result=await runAssignmentBatch(operation(), { publish:()=>{}, assign:async()=>{calls++; throw httpError(403);} });
  assert.equal(calls,1); assert.deepEqual(result.results.map(result=>result.status), ['failed','not_attempted','not_attempted']);
});
test('receipt storage failure prevents sending and further requests', async () => {
  let calls=0; const result=await runAssignmentBatch(operation(), { publish:()=>{throw new Error('storage full');}, assign:async()=>{calls++;} });
  assert.equal(calls,0); assert.equal(result.receiptProblem,true); assert.ok(result.results.every(result=>result.status==='not_attempted'));
});
test('leaving the page lets the sent request settle and prevents subsequent requests', async () => {
  let mounted=true,calls=0; const result=await runAssignmentBatch(operation(), { publish:()=>{}, shouldContinue:()=>mounted, assign:async id=>{calls++; mounted=false; return success(id);} });
  assert.equal(calls,1); assert.deepEqual(result.results.map(result=>result.status), ['success','not_attempted','not_attempted']);
});
test('reload restores a receipt without resending, marks sending uncertain and waiting not attempted', () => {
  const receipt={snapshot:operation(),inProgress:true,results:students.map((student,index)=>({student,status:['success','sending','pending'][index],message:'Stored'}))};
  const recovered=recoverReceipt(JSON.parse(JSON.stringify(receipt)));
  assert.equal(recovered.interrupted,true); assert.equal(recovered.inProgress,false); assert.deepEqual(recovered.results.map(result=>result.status),['success','uncertain','not_attempted']);
});
test('malformed stored receipts are ignored safely', () => {
  for(const receipt of [null,{}, {snapshot:{operationId:'x',students:[]},results:[]}, {snapshot:operation(),results:[{student:null,status:'success'}]}]) assert.equal(recoverReceipt(receipt),null);
});
