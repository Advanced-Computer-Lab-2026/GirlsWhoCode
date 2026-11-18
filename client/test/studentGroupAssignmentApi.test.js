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
test.before(async()=>{
 vite=await createServer({root,configFile:`${root}vite.config.js`,logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
 ({default:http}=await vite.ssrLoadModule('/src/api/http.js'));
 api=await vite.ssrLoadModule('/src/features/student-group-assignment/assignmentApi.js');
 workflow=await vite.ssrLoadModule('/src/features/student-group-assignment/assignmentWorkflow.js');
 http.defaults.adapter=async config=>{calls.push(config); let data;
 if(config.url==='/standard-schedule-templates') data={data:missing?[]:templateList,meta:{totalPages:1}};
 else if(config.url===`/students/${studentId}`) data={data:freshStudent};
 else if(config.url==='/students') data={data:[student],meta:{total:1,page:1}};
 else if(config.url==='/students/options') data={data:{majors:[],semesters:[]}};
 else throw new Error('Unexpected API in read-only test');
 return {data,status:200,headers:{},config,statusText:'OK'}; };
});
test.after(async()=>{await vite?.close();});
test.beforeEach(()=>{calls=[];templateList=[template];freshStudent=student;missing=false;});
const snapshot=()=>workflow.freezeOperation({mode:'assign',termId,major:'CS',semester:'5'},{academicYear:'2026/2027',season:'Winter'},template,[student]);
test('discovery sends supported search, major, semester and page plus Normal type only',async()=>{
 await api.loadAssignmentStudents(JSON.stringify({search:'nour@guc.edu.eg',major:'CS',currentSemester:'5',page:2}));
 assert.deepEqual(calls[0].params,{search:'nour@guc.edu.eg',major:'CS',currentSemester:'5',page:2,studentType:'NORMAL',pageSize:20});
 assert.ok(!('faculty' in calls[0].params)); assert.ok(!('workflowStatus' in calls[0].params));
});
test('preflight fetches latest template and student identities without mutation',async()=>{
 assert.equal(await api.preflightAssignment(snapshot()),true);
 assert.deepEqual(calls.map(call=>call.method),['get','get']);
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
