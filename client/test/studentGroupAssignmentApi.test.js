import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
let vite, http, api, workflow;
const termId='b'.repeat(24), templateId='c'.repeat(24), studentId='1'.repeat(24);
const student={id:studentId,studentNumber:'64-1',fullName:'Nour',studentType:'NORMAL',major:'CS',currentSemester:5};
const template={_id:templateId,academicTermId:termId,publicationStatus:'PUBLISHED',major:'CS',semester:5,studyGroupNumber:2};
let calls=[], templateList=[template], freshStudent=student, missing=false;
let status, availability;
test.before(async()=>{
 vite=await createServer({root,configFile:`${root}vite.config.js`,logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
 ({default:http}=await vite.ssrLoadModule('/src/api/http.js'));
 api=await vite.ssrLoadModule('/src/features/student-group-assignment/assignmentApi.js');
 workflow=await vite.ssrLoadModule('/src/features/student-group-assignment/assignmentWorkflow.js');
 http.defaults.adapter=async config=>{calls.push(config); let data;
 if(config.url==='/standard-schedule-templates') data={data:missing?[]:templateList,meta:{totalPages:1}};
 else if(config.url==='/students/standard-schedule-availability') data={data:availability};
 else if(config.url==='/students/standard-schedule-status') data={data:status ? [status] : []};
 else if(config.url===`/students/${studentId}`) data={data:freshStudent};
 else if(config.url==='/students') data={data:[student],meta:{total:1,page:1}};
 else if(config.url==='/students/options') data={data:{majors:[],semesters:[]}};
 else throw new Error('Unexpected API in read-only test');
 return {data,status:200,headers:{},config,statusText:'OK'}; };
});
test.after(async()=>{await vite?.close();});
test.beforeEach(()=>{calls=[];templateList=[template];freshStudent=student;missing=false;status={studentId,type:null};availability={matching:3,assign:1,reassign:1,blocked:1};});
const snapshot=()=>workflow.freezeOperation({mode:'assign',termId,major:'CS',semester:'5'},{academicYear:'2026/2027',season:'Winter'},template,[student]);
test('discovery sends supported search, major, semester and page plus Normal type only',async()=>{
 await api.loadAssignmentStudents(JSON.stringify({search:'nour@guc.edu.eg',major:'CS',currentSemester:'5',page:2}));
 assert.deepEqual(calls[0].params,{search:'nour@guc.edu.eg',major:'CS',currentSemester:'5',page:2,studentType:'NORMAL',pageSize:10});
 assert.ok(!('faculty' in calls[0].params)); assert.ok(!('workflowStatus' in calls[0].params));
});
test('availability requests aggregate term counts without a destination or a student list', async () => {
 const key = JSON.stringify(['assign', termId, 'CS', '5']);
 assert.deepEqual(await api.loadAssignmentAvailability(key), availability);
 assert.equal(calls.length, 1);
 assert.equal(calls[0].method, 'get');
 assert.deepEqual(calls[0].params, { termId, major: 'CS', semester: '5' });
 availability = { matching: 3, assign: 0, reassign: 0, blocked: 0 };
 await assert.rejects(api.loadAssignmentAvailability(key), /could not be read/);
});

test('group readiness sends the selected template to availability and keeps roster filters in contract', async () => {
 availability = { matching: 3, assign: 1, reassign: 0, blocked: 1, sameGroup: 1 };
 const key = JSON.stringify(['reassign', termId, 'CS', '5', templateId]);
 assert.deepEqual(await api.loadAssignmentGroupAvailability(key), availability);
 assert.deepEqual(calls[0].params, { termId, major: 'CS', semester: '5', groupId: templateId });
 await api.loadAssignmentStudents(JSON.stringify({termId, groupId: templateId, mode: 'reassign', major:'CS', currentSemester:'5', page:1}));
 assert.equal(calls[1].url, '/students');
 assert.ok(!('groupId' in calls[1].params) && !('mode' in calls[1].params) && !('termId' in calls[1].params));
 assert.equal(calls[2].params.termId, termId);
});

test('preflight fetches latest template and student identities without mutation',async()=>{
 assert.deepEqual((await api.preflightAssignment(snapshot())).students[0].termAssignment,status);
 assert.deepEqual(calls.map(call=>call.method),['get','get','get']);
});
test('preflight blocks missing or changed templates',async()=>{
 const operation=snapshot();missing=true;await assert.rejects(api.preflightAssignment(operation),/changed|available/);
 missing=false;templateList=[{...template,publicationStatus:'DRAFT'}];await assert.rejects(api.preflightAssignment(operation),/changed|available/);
});
test('fresh student type, major and semester are validated immediately before proceeding',async()=>{
 for(const changes of [{studentType:'ADVISING'},{major:'DMET'},{currentSemester:7}]){freshStudent={...student,...changes};await assert.rejects(api.preflightAssignment(snapshot()),/64-1/);}
});
test('assignment timeout aborts once and never automatically retries a possibly committed request',async t=>{
 const previous=http.defaults.adapter;let sends=0;
 http.defaults.adapter=async config=>{
  if(config.url==='/auth/csrf-token')return {data:{data:{csrfToken:'fixture-token'}},status:200,headers:{},config,statusText:'OK'};
  assert.equal(config.method,'patch');sends++;
  return new Promise((resolve,reject)=>{config.signal.addEventListener('abort',()=>reject(new Error('Interrupted response after possible commit')),{once:true});});
 };
 t.mock.timers.enable({apis:['setTimeout']});
 try{
  const pending=api.sendAssignment(studentId,termId,templateId);
  await new Promise(resolve=>setImmediate(resolve));
  const rejected=assert.rejects(pending);
  t.mock.timers.tick(45000);await rejected;
  assert.equal(sends,1);
 }finally{t.mock.timers.reset();http.defaults.adapter=previous;}
});

test('assignment sends one PATCH with the selected student, term and template', async t => {
 const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
 Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
 t.after(() => {
  if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
  else delete globalThis.window;
 });
 const previous = http.defaults.adapter;
 const schedule = { studentId, academicTermId: termId, standardTemplateId: templateId, state: 'PROCESSED' };
 http.defaults.adapter = async config => {
  calls.push(config);
  const data = config.url === '/auth/csrf-token' ? { csrfToken: 'fixture-token' } : schedule;
  return { data: { data }, status: 200, headers: {}, config };
 };
 try {
  assert.deepEqual(await api.sendAssignment(studentId, termId, templateId), schedule);
  const writes = calls.filter(call => call.method !== 'get');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'patch');
  assert.equal(writes[0].url, `/students/${studentId}/standard-schedule`);
  assert.deepEqual(JSON.parse(writes[0].data), { termId, templateId });
 } finally {
  http.defaults.adapter = previous;
 }
});

test('preflight blocks wrong operation, same group and stale reassignment revision', async () => {
 const reassign = { ...snapshot(), mode: 'reassign' };
 await assert.rejects(api.preflightAssignment(reassign), /no standard schedule/);
 status = { studentId, type: 'STANDARD', templateId, groupNumber: 2, revision: 'schedule:1' };
 await assert.rejects(api.preflightAssignment(snapshot()), /already has a standard schedule/);
 await assert.rejects(api.preflightAssignment(reassign), /already in the selected group/);
 status = { ...status, templateId: 'a'.repeat(24), groupNumber: 1 };
 const review = await api.preflightAssignment(reassign);
 assert.equal(review.students[0].termAssignment.groupNumber, 1);
 status = { ...status, revision: 'schedule:2' };
 await assert.rejects(api.preflightAssignment(review, undefined, { verifyRevision: true }), /current schedule changed/);
 status = { ...status, type: 'ADVISING' };
 await assert.rejects(api.preflightAssignment(reassign), /non-standard schedule/);
});

test('directory joins term status without adding unsupported directory filters', async () => {
 const result = await api.loadAssignmentStudents(JSON.stringify({ termId, major: 'CS' }));
 assert.equal(result.data[0].termAssignment.type, null);
 assert.equal(calls[0].params.termId, undefined);
 assert.deepEqual(calls[1].params, { termId, studentIds: studentId });
});
