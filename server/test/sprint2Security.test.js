import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import session from 'express-session';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Schedule } from '../src/models/Schedule.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { Course } from '../src/models/Course.js';
import studentRoutes from '../src/routes/studentSchedules.js';
import { createAuthenticatedCourseOfferingsRouter } from '../src/routes/courseOfferingsRoutes.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';

const id='1'.repeat(24),term='2'.repeat(24),offering='3'.repeat(24),slot='4'.repeat(24),stamp='2026-01-01T00:00:00.000Z';
async function fixture(t,role){
  const query=value=>{const chain={select:()=>chain,populate:()=>chain,session:()=>chain,lean:async()=>value};return chain;};
  t.mock.method(User,'findById',()=>query({_id:id,role,accountStatus:'ACTIVE',advisorMembership:{isActive:true}}));
  t.mock.method(Student,'findOne',()=>query({_id:id,studentType:'NORMAL'}));
  t.mock.method(Student,'findById',()=>query({_id:id,studentType:'ADVISING',assignedAdvisorId:id}));
  t.mock.method(AcademicTerm,'findById',()=>query({_id:term}));
  const schedule={_id:id,studentId:id,academicTermId:term,scheduleType:'ADVISING',state:'DRAFT',updatedAt:stamp,
    courseAssignments:[{courseOfferingId:offering,assignedSlotIds:[],selectionType:'MANDATORY'}]};
  t.mock.method(Schedule,'findOne',()=>query(schedule));
  const slots=[{_id:slot,type:'LECTURE',groupNumber:1,day:1,startTime:'09:00',endTime:'10:00',room:'TEST',instructorIds:[id],maximumCapacity:1,assignedStudentCount:0}];
  t.mock.method(CourseOffering,'findOne',()=>query({_id:offering,academicTermId:term,courseId:id,isPublished:true,slots}));
  t.mock.method(CourseOffering,'find',()=>query([]));
  t.mock.method(Course,'findById',()=>query({_id:id,courseCode:'TEST101',name:'Test course'}));
  const tx={withTransaction:async fn=>fn(),endSession:async()=>{}};
  t.mock.method(mongoose,'startSession',async()=>tx);
  const capacity=t.mock.method(CourseOffering,'updateOne',async(filter,update,options)=>{
    assert.deepEqual(filter.slots,slots);assert.equal(filter.isPublished,true);assert.equal(options.session,tx);
    assert.deepEqual(update,{$inc:{'slots.$[seat0].assignedStudentCount':1}});return{matchedCount:1};
  });
  const assign=t.mock.method(Schedule,'updateOne',async(filter,update,options)=>{
    assert.equal(filter.state,'DRAFT');assert.equal(filter.updatedAt,stamp);assert.deepEqual(filter.courseAssignments,schedule.courseAssignments);
    assert.deepEqual(update,{$set:{'courseAssignments.$[course].assignedSlotIds':[slot]}});assert.equal(options.session,tx);return{matchedCount:1};
  });
  const store=new session.MemoryStore(),app=express();app.use(express.json());
  app.use(session({secret:'isolated-sprint2-test-session',store,resave:false,saveUninitialized:false}));
  app.get('/csrf',issueCsrfToken);
  let duplications=0;
  app.use('/api/course-offerings',createAuthenticatedCourseOfferingsRouter({service:{},preview:async()=>({copied:[],skipped:[],conflicts:[],informational:true}),duplicate:async()=>{duplications++;return{copied:[],skipped:[],conflicts:[]};}}));
  app.use('/api/students',studentRoutes);
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const issued=await fetch(`${base}/csrf`),cookie=issued.headers.get('set-cookie').split(';')[0],token=(await issued.json()).data.csrfToken;
  const sid=decodeURIComponent(cookie.split('=')[1]).slice(2).split('.')[0];
  const stored=await new Promise((resolve,reject)=>store.get(sid,(err,value)=>err?reject(err):resolve(value)));
  if(role){stored.userId=id;await new Promise((resolve,reject)=>store.set(sid,stored,err=>err?reject(err):resolve()));}
  return{capacity,assign,duplications:()=>duplications,request:(path,body,protection={})=>fetch(base+path,{method:body?'POST':'GET',
    headers:{Cookie:cookie,Origin:protection.origin??base,...(body?{'Content-Type':'application/json'}:{}),...(protection.token===false?{}:{'X-CSRF-Token':token})},
    ...(body?{body:JSON.stringify(body)}:{})})};
}
const duplicatePath='/api/course-offerings/duplicate';
const duplicateBody={sourceTermId:'5'.repeat(24),targetTermId:term,offeringIds:[offering]};
const assignPath=`/api/students/${id}/draft-slot-assignments/${offering}?termId=${term}`;
const assignBody={slotIds:[slot],expectedUpdatedAt:stamp};
for(const role of [null,'STUDENT','ADVISOR','COORDINATOR','ADMINISTRATOR'])test(`shared authentication and authorization protect Sprint 2 routes for ${role??'anonymous'}`,async t=>{
  const f=await fixture(t,role);
  const previewResponse=await f.request(`/api/course-offerings/duplication-preview?${new URLSearchParams({sourceTermId:duplicateBody.sourceTermId,targetTermId:term,offeringIds:offering})}`,undefined,{token:false});
  assert.equal(previewResponse.status,role==='ADMINISTRATOR'?200:role?403:401);
  if(role==='ADMINISTRATOR') assert.equal(previewResponse.headers.get('cache-control'),'no-store');
  assert.equal(f.duplications(),0);
  assert.equal((await f.request(duplicatePath,duplicateBody)).status,role==='ADMINISTRATOR'?200:role?403:401);
  assert.equal((await f.request(assignPath,assignBody)).status,['ADVISOR','COORDINATOR'].includes(role)?200:role?403:401);
  assert.equal(f.capacity.mock.callCount(),['ADVISOR','COORDINATOR'].includes(role)?1:0);
});
for(const [role,path,body] of [['ADMINISTRATOR',duplicatePath,duplicateBody],['ADVISOR',assignPath,assignBody]])test(`${role} mutation requires CSRF and trusted origin`,async t=>{
  const f=await fixture(t,role);
  for(const protection of [{token:false},{origin:'https://untrusted.invalid'}])assert.equal((await f.request(path,body,protection)).status,403);
  assert.equal(f.capacity.mock.callCount(),0);assert.equal(f.duplications(),0);
});
test('draft options are read-only and invalid assignment body never reserves seats',async t=>{
  const f=await fixture(t,'ADVISOR');
  const response=await f.request(`/api/students/${id}/draft-slot-assignments?termId=${term}`);
  assert.equal(response.status,200);assert.equal((await response.json()).data.courses[0].courseOfferingId,offering);
  assert.equal(f.capacity.mock.callCount(),0);
  assert.equal((await f.request(assignPath,{...assignBody,assignedStudentCount:0})).status,400);
  assert.equal(f.capacity.mock.callCount(),0);
});
