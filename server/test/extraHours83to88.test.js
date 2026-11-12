import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createExtraHoursService, authorizeExtraHours } from '../src/services/extraHoursService.js';
import { evaluateExtraHours, priceRequestedCourses, presentExtraHours, amountPiasters } from '../src/services/extraHoursPolicy.js';
import { createSchema, listSchema, decisionSchema, withdrawalSchema } from '../src/validation/extraHoursSchemas.js';
import { createExtraHoursRouter } from '../src/routes/extraHoursRoutes.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

const id = n => n.toString(16).padStart(24, '0');
const studentId = id(1), termId = id(2), advisorId = id(3), coordinatorId = id(4), courseId = id(5), otherCourseId = id(6), baseCourseId = id(7), studentUserId = id(8);
const advisor = { id: advisorId, actor: 'advisor' };
const coordinator = { id: coordinatorId, actor: 'coordinator' };
const studentActor = { id: studentUserId, actor: 'advising_student', studentId, studentType: 'ADVISING' };
const at = new Date('2026-11-01T12:00:00Z');
const clone = value => structuredClone(value);
const student = () => ({ _id: studentId, userId: studentUserId, studentNumber: '64-12345', studentType: 'ADVISING', assignedAdvisorId: advisorId,
  currentSemester: 8, gpa: 2, academicStanding: 'good_academic_standing', faculty: 'MET', major: 'CS', courseRecords: [], updatedAt: at });
const course = (_id = courseId, hours = 3) => ({ _id, creditHours: hours, name: `Course ${_id}`, courseCode: `CSEN${_id.slice(-2)}`, courseType: 'CORE',
  curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 5 }], prerequisites: [], offeringSeasons: ['WINTER'] });
const input = (hours = 3, selectedCourseId = courseId) => ({ studentId, termId, requestedCourses: [{ courseId: selectedCourseId, requestedHours: hours }] });

test('83 allowance limits, probation, absolute cap and unknown graduation evidence', () => {
  const run = (overrides = {}) => evaluateExtraHours({ student: student(), requestedCourses: [{ requestedHours: 3 }], projectedHours: 27, ...overrides });
  assert.equal(run().eligible, true);
  for (const [semester, allowance] of [[3,34],[4,34],[5,30],[6,30],[7,28],[8,24]]) {
    assert.equal(run({ student: { ...student(), currentSemester: semester }, requestedCourses: [], projectedHours: 0 }).checks.standardHours, allowance);
  }
  assert.equal(run({ student: { ...student(), gpa: 3.7 } }).code, 'PROBATION_EXTRA_HOURS_FORBIDDEN');
  assert.equal(run({ student: { ...student(), academicStanding: 'probation' } }).code, 'PROBATION_EXTRA_HOURS_FORBIDDEN');
  assert.equal(run({ projectedHours: 35 }).code, 'MAXIMUM_HOURS_EXCEEDED');
  assert.equal(run({ reservedHours: 8 }).code, 'MAXIMUM_HOURS_EXCEEDED');
  assert.equal(run({ requestedCourses: [{ requestedHours: 4 }], projectedHours: 28 }).code, 'GRADUATION_EXCEPTION_UNCONFIRMED');
  const accepted = run({ requestedCourses: [{ requestedHours: 4 }], projectedHours: 28, acceptedPlan: { _id: id(90) } });
  assert.equal(accepted.code, 'PLAN_APPLICABILITY_UNCONFIRMED');
  assert.equal(accepted.checks.graduationStatus, 'unconfirmed');
  assert.match(accepted.checks.policyNote, /no expiration period/i);
  assert.match(run().checks.policyNote, /TA confirmation/);
  assert.equal(run({ projectedHours: 28 }).code, 'INSUFFICIENT_REQUESTED_HOURS');
  assert.equal(run({ reservedHours: 1 }).eligible, false);
});

test('83 pricing derives repeated/new from persisted history, rejects completed and invalid hours', () => {
  const s = student();
  const courses = [course(), course(otherCourseId)];
  s.courseRecords = [{ courseId, status: 'failed' }];
  const priced = priceRequestedCourses(s, courses, [{ courseId, requestedHours: 2 }, { courseId: otherCourseId, requestedHours: 1 }]);
  assert.deepEqual(priced.map(item => [item.courseCategory, item.costPerHour, item.calculatedCost]), [['REPEATED',1000,2000],['NEW',800,800]]);
  s.courseRecords[0].status = 'unattended';
  assert.equal(priceRequestedCourses(s, courses, [{ courseId, requestedHours: 1 }])[0].courseCategory, 'REPEATED');
  s.courseRecords.push({ courseId, status: 'completed' });
  assert.throws(() => priceRequestedCourses(s, courses, [{ courseId, requestedHours: 1 }]), { code: 'COURSE_COMPLETED' });
  for (const hours of [0, -1, 4, NaN]) assert.throws(() => priceRequestedCourses(student(), courses, [{ courseId, requestedHours: hours }]));
});

test('API money mapping preserves DB EGP fields and maps every stored enum to lowercase', () => {
  const raw = { _id: id(10), studentId, academicTermId: termId, requestedByUserId: advisorId,
    requestedCourses: [{ courseId, requestedHours: 1.25, courseCategory: 'REPEATED', costPerHour: 1000, calculatedCost: 1250 }],
    approvedTotalCost: 1250, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'AWAITING_PAYMENT_CHOICE', settlementOption: null };
  const before = clone(raw), result = presentExtraHours(raw);
  assert.equal(result.requestedCourses[0].pricePerHourPiasters, 100000);
  assert.equal(result.requestedCourses[0].amountPiasters, 125000);
  assert.equal(result.approvedAmountPiasters, 125000);
  assert.equal(result.requestedCourses[0].courseCategory, 'repeated');
  assert.equal(result.currency, 'EGP');
  for (const value of ['SUBMITTED','WITHDRAWN','CANCELLED']) assert.equal(presentExtraHours({ ...raw, requestStatus: value }).requestStatus, value.toLowerCase());
  for (const value of ['PENDING','APPROVED','REJECTED']) assert.equal(presentExtraHours({ ...raw, coordinatorDecision: value }).coordinatorDecision, value.toLowerCase());
  for (const value of ['NOT_STARTED','AWAITING_PAYMENT_CHOICE','PAYMENT_PENDING','PAID','DEFERRED_TO_NEXT_INSTALLMENT','FAILED','CANCELLED','REFUNDED']) assert.equal(presentExtraHours({ ...raw, settlementStatus: value }).settlementStatus, value.toLowerCase());
  for (const value of ['WALLET','PAYMENT_GATEWAY','NEXT_UNIVERSITY_INSTALLMENT']) assert.equal(presentExtraHours({ ...raw, settlementOption: value }).settlementOption, value.toLowerCase());
  assert.equal(result.settlementOption, null);
  assert.deepEqual(raw, before);
  assert.equal(amountPiasters(0.01), 1);
  for (const value of [NaN, Infinity, -1, 0.001]) assert.throws(() => amountPiasters(value));
});

test('strict schemas reject forged prices/statuses, duplicates, malformed IDs and filters', () => {
  const valid = { params: {}, query: {}, body: input() };
  assert.equal(createSchema.safeParse(valid).success, true);
  assert.equal(createSchema.safeParse({ ...valid, body: { ...valid.body, costPerHour: 1 } }).success, false);
  assert.equal(createSchema.safeParse({ ...valid, body: { ...valid.body, requestedCourses: [...valid.body.requestedCourses, ...valid.body.requestedCourses] } }).success, false);
  assert.equal(createSchema.safeParse({ ...valid, body: { ...valid.body, studentId: 'bad' } }).success, false);
  for (const query of [{ page:'0' }, { page:['1'] }, { pageSize:'101' }, { decision:'APPROVED' }, { settlementStatus:'anything' }, { advisorId: { $ne: null } }, { unexpected:'yes' }]) assert.equal(listSchema.safeParse({ params:{},body:{},query }).success, false);
  assert.deepEqual(listSchema.parse({params:{},body:{},query:{}}).query, { page:1,pageSize:20 });
  assert.equal(decisionSchema.safeParse({params:{requestId:id(10)},query:{},body:{decision:'approved',responseNote:'  ',expectedUpdatedAt:at.toISOString()}}).success,false);
});

function matches(row, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = row[key];
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      if (Object.hasOwn(expected, '$exists')) return (actual !== undefined) === expected.$exists;
      if (Object.hasOwn(expected, '$ne')) return actual !== expected.$ne;
      if (expected.$in) return expected.$in.map(String).includes(String(actual));
      if (expected.$nin) return !expected.$nin.map(String).includes(String(actual));
    }
    if (expected === null) return actual == null;
    return actual instanceof Date || expected instanceof Date ? new Date(actual).getTime() === new Date(expected).getTime() : String(actual) === String(expected);
  });
}

// Serial transactions model successful commit/rollback, not Mongo's replica-set
// engine. Real concurrent database behavior remains an isolated manual check.
function fixture({ failNotification = null } = {}) {
  const state = { notifications: [], students:[student()], requests:[], plans:[], terms:[{_id:termId,academicYear:'2026/2027',season:'WINTER'}],
    users:[{_id:advisorId,fullName:'Advisor A'},{_id:studentUserId,fullName:'Student A'}],
    schedules:[{_id:id(20),studentId,academicTermId:termId,scheduleType:'ADVISING',state:'DRAFT',courseAssignments:[{courseOfferingId:id(30),assignedSlotIds:[]}]}],
    offerings:[{_id:id(30),academicTermId:termId,isPublished:true,courseId:course(baseCourseId,24)}, {_id:id(31),academicTermId:termId,isPublished:true,courseId:course()}, {_id:id(32),academicTermId:termId,isPublished:true,courseId:course(otherCourseId)}] };
  const stats = { transactions:0,ended:0,writes:[],filters:[] };
  function query(getter, collection) {
    let populate = false, skip = 0, limit = Infinity;
    const q = { select(){return q;}, session(){return q;}, sort(){return q;}, skip(value){skip=value;return q;},limit(value){limit=value;return q;},
      populate(){populate=true;return q;},async lean(){
        let value = clone(getter());
        if (Array.isArray(value)) value = value.slice(skip,skip+limit);
        if (populate && collection === 'requests') {
          const decorate = row => ({ ...row, studentId:{...state.students.find(s => s._id === row.studentId),userId:state.users.find(u=>u._id===studentUserId)}, requestedByUserId:state.users.find(u=>u._id===row.requestedByUserId) ?? row.requestedByUserId,
            academicTermId:state.terms.find(t=>t._id===row.academicTermId), requestedCourses:row.requestedCourses.map(c=>({...c,courseId:state.offerings.find(o=>o.courseId._id===c.courseId)?.courseId ?? c.courseId})) });
          value = Array.isArray(value) ? value.map(decorate) : value ? decorate(value) : null;
        }
        return value;
      } };
    return q;
  }
  const model = collection => ({
    findById: key => query(()=>state[collection].find(row=>row._id===key) ?? null,collection),
    findOne: filter => query(()=>state[collection].find(row=>matches(row,filter)) ?? null,collection),
    find: filter => {stats.filters.push({collection,filter});return query(()=>state[collection].filter(row=>matches(row,filter)),collection);},
    countDocuments: async filter => state[collection].filter(row=>matches(row,filter)).length,
    distinct: async key => [...new Set(state[collection].map(row=>row[key]))],
    create: async (rows, options) => {
      stats.writes.push({collection,kind:'create',options});
      const documents = rows.map(row=>({_id:id(100+state.requests.length),approvedTotalCost:null,submittedAt:new Date(),updatedAt:new Date(),...clone(row)}));
      state[collection].push(...documents);return documents;
    },
    updateOne: async (filter, update, options) => {
      stats.writes.push({collection,kind:'update',filter,update,options});
      const row = state[collection].find(r=>matches(r,filter));
      if(!row)return {matchedCount:0,modifiedCount:0};
      Object.assign(row,clone(update.$set ?? {}));
      if(update.$push?.statusHistory)row.statusHistory.push(...clone(update.$push.statusHistory.$each));
      if(collection==='requests')row.updatedAt=new Date(Math.max(Date.now(),new Date(row.updatedAt).getTime()+1));
      return {matchedCount:1,modifiedCount:1};
    },
  });
  let queue = Promise.resolve();
  const models = { ExtraHoursRequest:model('requests'), Student:model('students'), User:model('users'), AcademicTerm:model('terms'), CourseOffering:model('offerings'), Schedule:model('schedules'), GraduationPlan:model('plans') };
  const service = createExtraHoursService({models, notifyAction: async event => {
    assert.equal(event.type, 'EXTRA_HOURS_SUBMITTED'); assert.ok(event.session);
    assert.equal(state.requests.at(-1).coordinatorDecision, 'PENDING');
    if (failNotification === 'submission') throw new Error('notification failed');
    state.notifications.push({ type: event.type, key: event.eventKey, requestId: event.entityId });
  }, notifyStudent: async event => {
    assert.equal(event.type, 'EXTRA_HOURS_DECIDED'); assert.ok(event.session);
    assert.notEqual(state.requests.find(r => r._id === event.entityId).coordinatorDecision, 'PENDING');
    if (failNotification === 'decision') throw new Error('notification failed');
    state.notifications.push({ type: event.type, key: event.eventKey, requestId: event.entityId, studentId: event.studentId });
  }, startSession:async()=>({
    async withTransaction(work){
      const previous=queue;let release;queue=new Promise(resolve=>{release=resolve;});await previous;
      stats.transactions++;const before=clone(state);
      try{return await work();}catch(error){Object.assign(state,before);throw error;}finally{release();}
    },async endSession(){stats.ended++;},
  })});
  return {state,stats,models,service};
}

test('83 creates durable itemized request; reload, 87 approval, 88 own student visibility; schedule untouched', async()=>{
  const f=fixture(), originalSchedule=clone(f.state.schedules);
  const created=await f.service.create(input(),advisor);
  assert.equal(created.coordinatorDecision,'pending');assert.equal(created.totalAmountPiasters,240000);
  assert.equal(f.state.requests[0].requestedCourses[0].costPerHour,800);
  assert.equal((await f.service.detail(created.id,advisor)).id,created.id);
  await assert.rejects(f.service.detail(created.id,studentActor),{code:'REQUEST_NOT_FOUND'});
  const approved=await f.service.decide(created.id,{decision:'approved',responseNote:'Checked eligibility and charges.',expectedUpdatedAt:created.updatedAt.toISOString()},coordinator);
  assert.equal(approved.coordinatorDecision,'approved');assert.equal(approved.settlementStatus,'awaiting_payment_choice');
  assert.equal(approved.approvedAmountPiasters,240000);assert.equal(approved.history.length,3);
  assert.equal((await f.service.detail(created.id,studentActor)).id,created.id);
  assert.deepEqual(f.state.schedules,originalSchedule);
  assert.equal(f.stats.writes.some(w=>w.collection==='schedules'||w.collection==='offerings'),false);
  assert.equal(f.stats.ended,2);
  assert.equal(selectExtraHoursAuthorization({requests:f.state.requests,courseId,courseCreditHours:3,selectedHours:27,standardAllowedHours:24}),null);
});

test('83 assigned advisor and server-derived eligibility are enforced; no partial writes on failure',async()=>{
  const f=fixture();
  await assert.rejects(f.service.create(input(),{...advisor,id:id(99)}),{code:'ASSIGNED_ADVISOR_REQUIRED'});
  f.state.students[0].gpa=3.7;
  await assert.rejects(f.service.create(input(),advisor),{code:'PROBATION_EXTRA_HOURS_FORBIDDEN'});
  assert.equal(f.state.requests.length,0);assert.equal(f.stats.writes.length,0);
});

test('83 concurrent requests cannot independently consume the same three-hour budget',async()=>{
  const f=fixture();
  f.state.offerings[1].courseId.creditHours=2;f.state.offerings[2].courseId.creditHours=2;
  const results=await Promise.allSettled([f.service.create(input(2),advisor),f.service.create(input(2,otherCourseId),advisor)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(f.state.requests.length,1);assert.equal(f.stats.ended,2);
});

test('83 duplicate active course and invalid/unpublished/prerequisite courses are rejected',async()=>{
  const f=fixture();await f.service.create(input(),advisor);
  await assert.rejects(f.service.create(input(),advisor),{code:'COURSE_ALREADY_REQUESTED'});
  for(const change of [o=>{o.isPublished=false;},o=>{o.courseId.prerequisites=[id(99)];},o=>{o.courseId.creditHours=NaN;}]){
    const g=fixture();change(g.state.offerings[1]);await assert.rejects(g.service.create(input(),advisor));assert.equal(g.state.requests.length,0);
  }
});

test('83 closed/missing drafts are rejected and context has clear graduation evidence',async()=>{
  const f=fixture();const context=await f.service.context({studentId,termId},advisor);
  assert.equal(context.eligibility.checks.graduationEvidence,'no_accepted_plan');assert.equal(context.courses.length,3);
  f.state.plans.push({_id:id(90),studentId,status:'ACCEPTED',coordinatorDecision:'ACCEPTED'});
  assert.equal((await f.service.context({studentId,termId},advisor)).eligibility.checks.graduationEvidence,'accepted_plan_applicability_unconfirmed');
  for(const state of ['READY_FOR_STUDENT_REVIEW','PROCESSED']){f.state.schedules[0].state=state;await assert.rejects(f.service.create(input(),advisor),{code:'DRAFT_NOT_EDITABLE'});}
  f.state.schedules=[];await assert.rejects(f.service.create(input(),advisor),{code:'ADVISING_DRAFT_REQUIRED'});
});

test('84–86 exact student-number search and all filters combine with stable bounded pagination',async()=>{
  const f=fixture();await f.service.create(input(),advisor);
  const query={page:1,pageSize:20,studentNumber:'64-12345',advisorId,decision:'pending',settlementOption:'not_chosen',settlementStatus:'not_started'};
  const list=await f.service.list(query,coordinator);
  assert.equal(list.data.length,1);assert.equal(list.meta.total,1);
  const dbFilter=f.stats.filters.findLast(item=>item.collection==='requests').filter;
  assert.equal(dbFilter.requestedByUserId,advisorId);assert.equal(dbFilter.coordinatorDecision,'PENDING');assert.equal(dbFilter.settlementOption,null);assert.equal(dbFilter.settlementStatus,'NOT_STARTED');
  assert.equal((await f.service.list({...query,studentNumber:'no-such-student'},coordinator)).data.length,0);
  assert.equal((await f.service.list({...query,decision:'approved'},coordinator)).meta.total,0);
  assert.equal((await f.service.list({page:2,pageSize:1},coordinator)).data.length,0);
  assert.deepEqual((await f.service.options(coordinator)).advisors,[{id:advisorId,name:'Advisor A'}]);
});

test('87 rejection is recorded with note and never activates or settles; repeated decisions conflict',async()=>{
  const f=fixture(), created=await f.service.create(input(),advisor);
  const rejected=await f.service.decide(created.id,{decision:'rejected',responseNote:'Not approved.',expectedUpdatedAt:created.updatedAt.toISOString()},coordinator);
  assert.equal(rejected.responseNote,'Not approved.');assert.equal(rejected.settlementStatus,'not_started');assert.equal(rejected.approvedAmountPiasters,null);
  await assert.rejects(f.service.decide(created.id,{decision:'approved',responseNote:'Another decision',expectedUpdatedAt:created.updatedAt.toISOString()},coordinator),{code:'REQUEST_ALREADY_DECIDED'});
  assert.equal((await f.service.list({page:1,pageSize:20},studentActor)).data.length,0);
});

test('87 approval revalidates changed probation and prices and rejects stale versions',async()=>{
  for(const mode of ['probation','price','stale']){
    const f=fixture(),created=await f.service.create(input(),advisor),before=clone(f.state.requests);
    if(mode==='probation')f.state.students[0].gpa=3.7;
    if(mode==='price')f.state.students[0].courseRecords.push({courseId,status:'failed'});
    await assert.rejects(f.service.decide(created.id,{decision:'approved',responseNote:'Review',expectedUpdatedAt:mode==='stale'?at.toISOString():created.updatedAt.toISOString()},coordinator),{code:mode==='probation'?'PROBATION_EXTRA_HOURS_FORBIDDEN':mode==='price'?'REQUEST_PRICE_CHANGED':'REQUEST_CHANGED'});
    assert.deepEqual(f.state.requests,before);
  }
});

test('87 competing Coordinator decisions yield one winner and one conflict',async()=>{
  const f=fixture(),created=await f.service.create(input(),advisor);
  const results=await Promise.allSettled(['approved','rejected'].map(decision=>f.service.decide(created.id,{decision,responseNote:'Decision',expectedUpdatedAt:created.updatedAt.toISOString()},coordinator)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  assert.equal(f.state.requests[0].statusHistory.filter(item=>item.eventType==='COORDINATOR_DECISION').length,1);
});

test('transaction rollback restores student lock when request insertion fails',async()=>{
  const f=fixture(),before=clone(f.state.students);
  f.models.ExtraHoursRequest.create=async()=>{throw new Error('simulated insertion failure');};
  await assert.rejects(f.service.create(input(),advisor),/simulated insertion failure/);
  assert.deepEqual(f.state.students,before);assert.equal(f.state.requests.length,0);assert.equal(f.stats.ended,1);
});

test('88 wrong-student access and forged list filters cannot expose another student request',async()=>{
  const f=fixture(),created=await f.service.create(input(),advisor);
  await f.service.decide(created.id,{decision:'approved',responseNote:'Approved',expectedUpdatedAt:created.updatedAt.toISOString()},coordinator);
  const other={...studentActor,studentId:id(99)};
  await assert.rejects(f.service.detail(created.id,other),{code:'REQUEST_NOT_FOUND'});
  assert.equal((await f.service.list({page:1,pageSize:20,studentNumber:'64-12345'},other)).data.length,0);
  await assert.rejects(f.service.list({page:1,pageSize:20,decision:'pending'},studentActor),{code:'FORBIDDEN'});
  for(const actor of ['normal_student','administrator'])assert.throws(()=>authorizeExtraHours({actor},'detail'),{code:'FORBIDDEN'});
  assert.throws(()=>authorizeExtraHours(advisor,'decision'),{code:'FORBIDDEN'});
  assert.throws(()=>authorizeExtraHours(coordinator,'create'),{code:'FORBIDDEN'});
});

test('HTTP routes enforce session actor, strict validation and resource ownership using mocks',async t=>{
  const f=fixture(),app=express();app.use(express.json());
  const actors={advisor,coordinator,student:studentActor,admin:{actor:'administrator',id:id(50)}};
  app.use('/api/extra-hours-requests',createExtraHoursRouter({service:f.service,authentication(req,res,next){
    req.user=actors[req.get('test-actor')];if(!req.user)return res.status(401).json({error:{code:'UNAUTHENTICATED'}});next();
  }}));
  app.use((error,_req,res,_next)=>res.status(error.status??500).json({error:{code:error.code,message:error.message}}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>server.close());
  const root=`http://127.0.0.1:${server.address().port}/api/extra-hours-requests`;
  const call=(path='',actor='coordinator',method='GET',body)=>fetch(root+path,{method,headers:{...(actor?{'test-actor':actor}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await call('',null)).status,401);assert.equal((await call('','admin')).status,403);
  assert.equal((await call('','coordinator','POST',input())).status,403);
  assert.equal((await call('/invalid-request-id')).status,400);
  assert.equal((await call(`/${id(999)}`)).status,404);
  assert.equal((await call('/invalid-request-id/decision','coordinator','POST',{decision:'approved',responseNote:'Review',expectedUpdatedAt:at.toISOString()})).status,400);
  assert.equal((await call('','advisor','POST',{...input(),price:1})).status,400);
  const createdResponse=await call('','advisor','POST',input());assert.equal(createdResponse.status,201);
  const created=(await createdResponse.json()).data;
  assert.equal((await call(`/${created.id}`,'student')).status,404);
  assert.equal((await call('?decision=APPROVED')).status,400);
  assert.equal((await call(`/${created.id}/decision`,'coordinator','POST',{decision:'approved',responseNote:' ',expectedUpdatedAt:created.updatedAt})).status,400);
  assert.equal((await call(`/${created.id}/decision`,'coordinator','POST',{decision:'approved',responseNote:'Reviewed',expectedUpdatedAt:created.updatedAt})).status,200);
  assert.equal((await call(`/${created.id}`,'student')).status,200);
  assert.equal((await call('/filter-options?unexpected=1')).status,400);
});

test('legacy detail preserves partial snapshots and decisions without recomputing or writing', async () => {
  for (const eligibilitySnapshot of [undefined, { eligible: true, checks: { gpa: 2 } }, { eligible: true, checks: { reservedHours: 0, probation: false } }]) {
    const f = fixture();
    const created = await f.service.create(input(), advisor);
    Object.assign(f.state.requests[0], { eligibilitySnapshot, coordinatorDecision: 'APPROVED', settlementStatus: 'PAID', settlementOption: 'WALLET', approvedTotalCost: 2400 });
    // Today's data is deliberately incompatible with creation/approval. Detail
    // must read the persisted evidence without running loadContext/prepare.
    f.state.students[0].gpa = 3.7;
    f.state.schedules = [];
    const before = clone(f.state), writes = f.stats.writes.length;
    const detail = await f.service.detail(created.id, coordinator);
    assert.deepEqual(detail.eligibility, eligibilitySnapshot);
    assert.equal(detail.coordinatorDecision, 'approved');
    assert.equal(detail.settlementStatus, 'paid');
    assert.equal(detail.settlementOption, 'wallet');
    assert.equal(detail.approvedAmountPiasters, 240000);
    assert.equal(f.stats.writes.length, writes);
    assert.deepEqual(f.state, before);
  }
});

test('new snapshots survive model serialization, persistence, detail and approval with all checks intact', async () => {
  const { ExtraHoursRequest } = await import('../src/models/ExtraHoursRequest.js');
  for (const accepted of [false, true]) {
    const f = fixture();
    if (accepted) f.state.plans.push({ _id: id(90), studentId, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED' });
    const created = await f.service.create(input(), advisor);
    const snapshot = f.state.requests[0].eligibilitySnapshot;
    assert.deepEqual(snapshot.checks, {
      standardHours: 24, allowedHours: 24, probation: false,
      requestedHours: 3, reservedHours: 0, projectedHours: 27, absoluteMaximum: 34,
      acceptedPlanId: accepted ? id(90) : null,
      graduationEvidence: accepted ? 'accepted_plan_applicability_unconfirmed' : 'no_accepted_plan',
      graduationStatus: 'unconfirmed', policyNote: created.eligibility.checks.policyNote,
    });
    assert.equal(typeof snapshot.checks.policyNote, 'string');
    // Exercise the actual Mongoose Mixed subdocument without a DB connection.
    const document = new ExtraHoursRequest(f.state.requests[0]);
    await document.validate();
    assert.deepEqual(document.toObject().eligibilitySnapshot, snapshot);
    assert.deepEqual(created.eligibility, snapshot);
    assert.deepEqual((await f.service.detail(created.id, coordinator)).eligibility, snapshot);
    const approved = await f.service.decide(created.id, { decision: 'approved', responseNote: 'Reviewed.', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator);
    assert.deepEqual(approved.eligibility, f.state.requests[0].eligibilitySnapshot);
    assert.deepEqual(approved.eligibility, snapshot);
  }
});

test('nonzero reserved hours are persisted and returned without dropping zero/false values', async () => {
  const f = fixture();
  f.state.offerings[0].courseId.creditHours = 21;
  await f.service.create(input(1), advisor);
  const second = await f.service.create(input(2, otherCourseId), advisor);
  assert.equal(second.eligibility.checks.reservedHours, 1);
  assert.equal(second.eligibility.checks.requestedHours, 2);
  assert.equal(second.eligibility.checks.projectedHours, 27);
  assert.equal(second.eligibility.checks.probation, false);
  assert.deepEqual((await f.service.detail(second.id, coordinator)).eligibility, f.state.requests[1].eligibilitySnapshot);
});

test('88 includes owned approved history for every request/settlement status, without changing active authorization', async () => {
  const f = fixture();
  const created = await f.service.create(input(), advisor);
  const template = clone(f.state.requests[0]);
  const settlementStatuses = ['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAYMENT_PENDING', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED'];
  f.state.requests = [];
  for (const requestStatus of ['SUBMITTED', 'CANCELLED', 'WITHDRAWN']) {
    for (const settlementStatus of settlementStatuses) {
      f.state.requests.push({ ...clone(template), _id: id(200 + f.state.requests.length), requestStatus, coordinatorDecision: 'APPROVED', settlementStatus });
    }
  }
  const ownApproved = clone(f.state.requests);
  f.state.requests.push({ ...clone(template), _id: id(300), coordinatorDecision: 'PENDING' },
    { ...clone(template), _id: id(301), coordinatorDecision: 'REJECTED' },
    { ...clone(template), _id: id(302), studentId: id(99), coordinatorDecision: 'APPROVED' });
  const before = clone(f.state), writes = f.stats.writes.length;
  const query = { page: 1, pageSize: 100 };
  const coordinatorList = await f.service.list({ ...query, studentNumber: '64-12345', decision: 'approved' }, coordinator);
  const studentList = await f.service.list(query, studentActor);
  assert.equal(studentList.meta.total, 24);
  assert.deepEqual(studentList.data.map(row => row.id), coordinatorList.data.map(row => row.id));
  for (const row of ownApproved) {
    const detail = await f.service.detail(row._id, studentActor);
    assert.equal(detail.requestStatus, row.requestStatus.toLowerCase());
    assert.equal(detail.settlementStatus, row.settlementStatus.toLowerCase());
    await assert.rejects(f.service.detail(row._id, { ...studentActor, studentId: id(99) }), { code: 'REQUEST_NOT_FOUND' });
    if (row.requestStatus !== 'SUBMITTED' || ['CANCELLED', 'REFUNDED'].includes(row.settlementStatus)) {
      assert.equal(selectExtraHoursAuthorization({ requests: [row], courseId, courseCreditHours: 3, selectedHours: 27, standardAllowedHours: 24 }), null);
    }
  }
  for (const requestId of [id(300), id(301), id(302)]) await assert.rejects(f.service.detail(requestId, studentActor), { code: 'REQUEST_NOT_FOUND' });
  const forgedSearch = await f.service.list({ ...query, studentNumber: 'another-student' }, studentActor);
  assert.equal(forgedSearch.meta.total, 0);
  await assert.rejects(f.service.list({ ...query, decision: 'pending' }, studentActor), { code: 'FORBIDDEN' });
  assert.deepEqual(f.state, before);
  assert.equal(f.stats.writes.length, writes);
  assert.equal(created.coordinatorDecision, 'pending');
});

test('88 account identity is resolved through the session user and linked Student, never client student identifiers', async t => {
  const { User } = await import('../src/models/User.js');
  const { Student } = await import('../src/models/Student.js');
  const { requireFeatureUser } = await import('../src/middleware/requireFeatureUser.js');
  const userId = '96d0bee81b34bff678ee4692', linkedStudentId = '017df892be7dd280440c378a';
  t.mock.method(User, 'findById', value => {
    assert.equal(value, userId);
    return { select: () => ({ lean: async () => ({ _id: userId, fullName: 'Layla Evaluation 1', role: 'STUDENT', accountStatus: 'ACTIVE' }) }) };
  });
  t.mock.method(Student, 'findOne', filter => {
    assert.deepEqual(filter, { userId });
    return { select: () => ({ lean: async () => ({ _id: linkedStudentId, studentNumber: '64-20000', studentType: 'ADVISING' }) }) };
  });
  const req = { session: { userId, studentId: id(99), role: 'COORDINATOR' }, query: { studentId: id(99) } };
  let nextCalled = false;
  await requireFeatureUser(req, { set() {} }, error => { assert.equal(error, undefined); nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(req.user.studentId, linkedStudentId);
  assert.equal(req.user.studentNumber, '64-20000');
  assert.equal(req.user.actor, 'advising_student');
});

test('83 Mai-style one-hour new-course request with accepted plan validates, costs EGP 800 and remains pending/inactive', async () => {
  const f = fixture();
  f.state.schedules[0].courseAssignments = [];
  f.state.offerings[1].courseId.creditHours = 4;
  f.state.offerings[1].courseId.courseCode = 'CSEN703';
  f.state.plans.push({ _id: id(90), studentId, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED' });
  const beforeSchedule = clone(f.state.schedules);
  const created = await f.service.create(input(1), advisor);
  assert.equal(created.totalAmountPiasters, 80000);
  assert.equal(created.requestedHours, 1);
  assert.equal(created.coordinatorDecision, 'pending');
  assert.equal(created.settlementStatus, 'not_started');
  assert.equal(created.eligibility.checks.acceptedPlanId, id(90));
  assert.equal(created.eligibility.checks.graduationStatus, 'unconfirmed');
  assert.equal(created.eligibility.checks.projectedHours, 4);
  const { ExtraHoursRequest } = await import('../src/models/ExtraHoursRequest.js');
  await new ExtraHoursRequest(f.state.requests[0]).validate();
  assert.deepEqual(f.state.schedules, beforeSchedule);
  assert.equal(selectExtraHoursAuthorization({ requests: f.state.requests, courseId, courseCreditHours: 4, selectedHours: 28, standardAllowedHours: 24 }), null);
});

// Run the real Student.updateOne query, including Mongoose casting/timestamp
// middleware. Intercept only the collection write: no MongoDB is connected.
async function useMongooseStudentUpdates(t, f) {
  const { Student } = await import('../src/models/Student.js');
  const memoryUpdate = f.models.Student.updateOne;
  const calls = [];
  t.mock.method(Student.collection, 'updateOne', async (filter, update, options) => {
    calls.push({ filter, update, options });
    assert.ok(update.$set.updatedAt instanceof Date);
    assert.ok(Number.isFinite(update.$set.updatedAt.getTime()));
    assert.deepEqual(Object.keys(update.$set), ['updatedAt']);
    return memoryUpdate(filter, update, options);
  });
  f.models.Student.updateOne = (...args) => Student.updateOne(...args);
  return { Student, calls };
}

test('83 reproduces original Invalid Date cast failure, then submits a legacy timestamp-less student through real Mongoose update casting', async t => {
  const f = fixture();
  delete f.state.students[0].updatedAt;
  f.state.schedules[0].courseAssignments = [];
  f.state.offerings[1].courseId.creditHours = 4;
  const { Student, calls } = await useMongooseStudentUpdates(t, f);
  const absent = f.state.students[0].updatedAt;
  const originalInvalidDate = new Date(Math.max(Date.now(), new Date(absent).getTime() + 1));
  await assert.rejects(Student.updateOne({ _id: studentId }, { $set: { updatedAt: originalInvalidDate } }, { timestamps: false }), { name: 'CastError', path: 'updatedAt' });
  assert.equal(calls.length, 0);
  const schedules = clone(f.state.schedules);
  const created = await f.service.create(input(1), advisor);
  assert.equal(created.totalAmountPiasters, 80000);
  assert.equal(created.coordinatorDecision, 'pending');
  assert.equal(created.settlementStatus, 'not_started');
  assert.equal(f.state.requests.length, 1);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].filter.updatedAt, { $exists: false });
  assert.ok(f.state.students[0].updatedAt instanceof Date);
  assert.deepEqual(f.state.schedules, schedules);
});

test('real Mongoose Student updates preserve existing version compare-and-set and advance future timestamps monotonically', async t => {
  const f = fixture();
  f.state.students[0].updatedAt = new Date('2100-01-01T00:00:00Z');
  const previous = clone(f.state.students[0].updatedAt);
  const { calls } = await useMongooseStudentUpdates(t, f);
  await f.service.create(input(), advisor);
  assert.deepEqual(calls[0].filter.updatedAt, previous);
  assert.equal(calls[0].update.$set.updatedAt.getTime(), previous.getTime() + 1);
});

test('invalid stored student versions fail safely before any Mongoose write; no fallback masks corrupt data', async t => {
  const f = fixture();
  const { calls } = await useMongooseStudentUpdates(t, f);
  for (const invalid of [null, 'not-a-date', new Date(NaN), new Date(8640000000000000)]) {
    f.state.students[0].updatedAt = invalid;
    await assert.rejects(f.service.create(input(), advisor), { status: 409, code: 'STUDENT_VERSION_INVALID' });
    assert.equal(f.state.requests.length, 0);
  }
  assert.equal(calls.length, 0);
});

test('missing-version compare-and-set conflicts cannot insert requests', async t => {
  const f = fixture();
  delete f.state.students[0].updatedAt;
  const { Student } = await useMongooseStudentUpdates(t, f);
  t.mock.method(Student.collection, 'updateOne', async filter => {
    assert.deepEqual(filter.updatedAt, { $exists: false });
    return { matchedCount: 0, modifiedCount: 0 };
  });
  await assert.rejects(f.service.create(input(), advisor), { status: 409, code: 'STUDENT_CHANGED' });
  assert.equal(f.state.requests.length, 0);
});

test('87 approval and rejection use the same safe real Mongoose update for timestamp-less student records', async t => {
  const f = fixture();
  await useMongooseStudentUpdates(t, f);
  for (const decision of ['rejected', 'approved']) {
    const created = await f.service.create(input(), advisor);
    delete f.state.students[0].updatedAt;
    const schedules = clone(f.state.schedules);
    const decided = await f.service.decide(created.id, { decision, responseNote: 'Reviewed.', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator);
    assert.equal(decided.coordinatorDecision, decision);
    assert.deepEqual(f.state.schedules, schedules);
    assert.ok(f.state.students[0].updatedAt instanceof Date);
  }
});

test('non-editable drafts return the production 409 response before student lock or insertion', async t => {
  const { errorHandler } = await import('../src/middleware/errorHandler.js');
  t.mock.method(console, 'error', () => {});
  const f = fixture();
  const { calls } = await useMongooseStudentUpdates(t, f);
  const app = express(); app.use(express.json());
  app.use('/requests', createExtraHoursRouter({ service: f.service, authentication(req, _res, next) { req.user = advisor; next(); } }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/requests`;
  for (const state of ['PROCESSED', 'READY_FOR_STUDENT_REVIEW']) {
    f.state.schedules[0].state = state;
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input()) });
    assert.equal(response.status, 409);
    const body = await response.json();
    assert.equal(body.error.code, 'DRAFT_NOT_EDITABLE');
    assert.equal(body.error.message, 'Extra-hours requests require an editable advising draft.');
    assert.equal(f.state.requests.length, 0);
  }
  assert.equal(calls.length, 0);
  assert.equal(f.stats.writes.length, 0);
});

test('missing-version initialization rolls back with a failed request insert', async t => {
  const f = fixture();
  delete f.state.students[0].updatedAt;
  await useMongooseStudentUpdates(t, f);
  const before = clone(f.state);
  f.models.ExtraHoursRequest.create = async () => { throw new Error('Insert failed.'); };
  await assert.rejects(f.service.create(input(), advisor), /Insert failed/);
  assert.deepEqual(f.state, before);
  assert.equal(Object.hasOwn(f.state.students[0], 'updatedAt'), false);
});


test('117/120 extra-hours submission and decision events occur after writes; reads and repeated decisions emit nothing', async () => {
  const f = fixture();
  const created = await f.service.create(input(), advisor);
  assert.equal(f.state.notifications.length, 1);
  assert.equal(f.state.notifications[0].key, `extra-hours:${created.id}:submitted`);
  await f.service.detail(created.id, advisor);
  assert.equal(f.state.notifications.length, 1);
  await f.service.decide(created.id, { decision: 'rejected', responseNote: 'Reviewed.', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator);
  assert.equal(f.state.notifications.length, 2);
  assert.equal(f.state.notifications[1].studentId, studentId);
  await assert.rejects(f.service.decide(created.id, { decision: 'rejected', responseNote: 'Again.', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator), { code: 'REQUEST_ALREADY_DECIDED' });
  assert.equal(f.state.notifications.length, 2);
});
for (const failure of ['submission', 'decision']) test(`117/120 extra-hours ${failure} notification failure aborts the business transaction`, async () => {
  const f = fixture({ failNotification: failure });
  if (failure === 'submission') {
    const before = clone(f.state);
    await assert.rejects(f.service.create(input(), advisor), /notification failed/);
    assert.deepEqual(f.state, before);
  } else {
    const created = await f.service.create(input(), advisor), before = clone(f.state);
    await assert.rejects(f.service.decide(created.id, { decision: 'approved', responseNote: 'Reviewed.', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator), /notification failed/);
    assert.deepEqual(f.state, before);
  }
});


test('95 own history includes pending/rejected/withdrawn and every settlement state without expanding approved details', async () => {
  const f = fixture(); const created = await f.service.create(input(), advisor);
  const raw = f.state.requests[0];
  assert.equal((await f.service.history(created.id, studentActor)).coordinatorDecision, 'pending');
  await assert.rejects(f.service.detail(created.id, studentActor), { code: 'REQUEST_NOT_FOUND' });
  for (const status of ['AWAITING_PAYMENT_CHOICE', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED']) {
    raw.settlementStatus = status;
    raw.statusHistory.push({ eventType: 'SETTLEMENT_STATUS', value: status, changedAt: at, note: 'Recorded outcome.' });
    for (const actor of [advisor, coordinator, studentActor]) {
      const view = await f.service.history(created.id, actor);
      assert.equal(view.settlementStatus, status.toLowerCase());
      assert.equal(view.history.at(-1).value, status.toLowerCase());
      assert.equal(Object.hasOwn(view, 'requestedCourses'), false);
    }
  }
  raw.coordinatorDecision = 'REJECTED'; raw.requestStatus = 'WITHDRAWN';
  assert.equal((await f.service.history(created.id, studentActor)).coordinatorDecision, 'rejected');
  for (const actor of [{ ...studentActor, studentId: id(99) }, { ...advisor, id: id(99) }, { actor: 'administrator' }]) {
    await assert.rejects(f.service.history(created.id, actor));
  }
  await assert.rejects(f.service.history(id(999), advisor), { code: 'REQUEST_NOT_FOUND' });
});

test('96 withdrawal preserves itemization, decisions and finances, records audit, releases allowance and prevents repeat/decision', async () => {
  const f = fixture(); const created = await f.service.create(input(), advisor);
  const before = clone(f.state.requests[0]); const schedule = clone(f.state.schedules);
  const result = await f.service.withdraw(created.id, { expectedUpdatedAt: created.updatedAt.toISOString() }, advisor);
  assert.equal(result.requestStatus, 'withdrawn');
  assert.equal(result.coordinatorDecision, 'pending'); assert.equal(result.settlementStatus, 'not_started');
  assert.equal(result.history.at(-1).value, 'withdrawn');
  assert.equal(f.state.requests[0].withdrawnByUserId, advisor.id);
  assert.ok(f.state.requests[0].withdrawnAt instanceof Date);
  assert.deepEqual(f.state.requests[0].requestedCourses, before.requestedCourses);
  assert.deepEqual(f.state.schedules, schedule);
  assert.equal(f.state.notifications.length, 1);
  await assert.rejects(f.service.withdraw(created.id, { expectedUpdatedAt: result.updatedAt.toISOString() }, advisor), { code: 'REQUEST_NOT_WITHDRAWABLE' });
  await assert.rejects(f.service.decide(created.id, { decision: 'approved', responseNote: 'Reviewed', expectedUpdatedAt: result.updatedAt.toISOString() }, coordinator), { code: 'REQUEST_ALREADY_DECIDED' });
  assert.equal((await f.service.context({ studentId, termId }, advisor)).eligibility.checks.reservedHours, 0);
  assert.equal((await f.service.create(input(), advisor)).requestStatus, 'submitted');
});

test('96 denies forbidden actors, other advisors, stale versions and all decided/settled/held requests with no writes', async () => {
  const f = fixture(); const created = await f.service.create(input(), advisor);
  const body = { expectedUpdatedAt: created.updatedAt.toISOString() };
  for (const actor of [studentActor, coordinator, { actor: 'administrator' }, { ...advisor, id: id(99) }]) {
    const before = clone(f.state); await assert.rejects(f.service.withdraw(created.id, body, actor)); assert.deepEqual(f.state, before);
  }
  await assert.rejects(f.service.withdraw(created.id, { expectedUpdatedAt: at.toISOString() }, advisor), { code: 'REQUEST_CHANGED' });
  for (const patch of [{ coordinatorDecision: 'APPROVED' }, { coordinatorDecision: 'REJECTED' },
    ...['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'PAYMENT_PENDING', 'FAILED', 'CANCELLED', 'REFUNDED', 'AWAITING_PAYMENT_CHOICE'].map(settlementStatus => ({ settlementStatus })),
    { paymentChoice: 'PAY_NOW' }, { settlementOption: 'WALLET' }, { paymentReviewRequired: true }, { requestStatus: 'CANCELLED' }]) {
    const original = clone(f.state.requests[0]); Object.assign(f.state.requests[0], patch);
    const before = clone(f.state); await assert.rejects(f.service.withdraw(created.id, body, advisor), { code: 'REQUEST_NOT_WITHDRAWABLE' });
    assert.deepEqual(f.state, before); f.state.requests[0] = original;
  }
});

test('96 withdrawal/Coordinator decision race has one winner and preserves decision history', async () => {
  for (const withdrawFirst of [true, false]) {
    const f = fixture(); const created = await f.service.create(input(), advisor);
    const withdraw = () => f.service.withdraw(created.id, { expectedUpdatedAt: created.updatedAt.toISOString() }, advisor);
    const decide = () => f.service.decide(created.id, { decision: 'approved', responseNote: 'Reviewed', expectedUpdatedAt: created.updatedAt.toISOString() }, coordinator);
    const results = await Promise.allSettled(withdrawFirst ? [withdraw(), decide()] : [decide(), withdraw()]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(f.state.requests[0].requestStatus, withdrawFirst ? 'WITHDRAWN' : 'SUBMITTED');
    assert.equal(f.state.requests[0].coordinatorDecision, withdrawFirst ? 'PENDING' : 'APPROVED');
  }
});

test('96 strict validation rejects forged status, unknown fields and invalid versions', () => {
  const valid = { params: { requestId: id(100) }, query: {}, body: { expectedUpdatedAt: at.toISOString() } };
  assert.equal(withdrawalSchema.safeParse(valid).success, true);
  for (const body of [{}, { expectedUpdatedAt: 'invalid' }, { ...valid.body, requestStatus: 'WITHDRAWN' }]) {
    assert.equal(withdrawalSchema.safeParse({ ...valid, body }).success, false);
  }
});

test('95 history survives legacy financial inconsistencies without exposing amounts or financial identifiers', async () => {
  const f = fixture(); const created = await f.service.create(input(), advisor);
  f.state.requests[0].requestedCourses[0].calculatedCost = NaN;
  assert.equal((await f.service.history(created.id, studentActor)).history.length, 1);
});

test('96 compare-and-set failure rolls back the student lock and retains the original request', async () => {
  const f = fixture(); const created = await f.service.create(input(), advisor); const before = clone(f.state);
  f.models.ExtraHoursRequest.updateOne = async () => ({ modifiedCount: 0 });
  await assert.rejects(f.service.withdraw(created.id, { expectedUpdatedAt: created.updatedAt.toISOString() }, advisor), { code: 'REQUEST_CHANGED' });
  assert.deepEqual(f.state, before);
});

test('95/96 HTTP routes enforce actor permissions, ownership, strict input and current state', async t => {
  const { errorHandler } = await import('../src/middleware/errorHandler.js');
  t.mock.method(console, 'error', () => {});
  const f = fixture(); const created = await f.service.create(input(), advisor);
  let actor = studentActor;
  const app = express(); app.use(express.json());
  app.use('/requests', createExtraHoursRouter({ service: f.service, authentication(req, res, next) {
    if (!actor) return res.sendStatus(401);
    req.user = actor; next();
  } }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/requests/${created.id}`;
  const post = body => fetch(`${url}/withdraw`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const body = { expectedUpdatedAt: created.updatedAt.toISOString() };
  assert.equal((await fetch(`${url}/history`)).status, 200);
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await post(body)).status, 403);
  actor = { ...studentActor, studentId: id(99) }; assert.equal((await fetch(`${url}/history`)).status, 404);
  actor = coordinator; assert.equal((await post(body)).status, 403);
  actor = advisor; assert.equal((await post({ ...body, settlementStatus: 'REFUNDED' })).status, 400);
  assert.equal((await post(body)).status, 200);
  assert.equal((await post(body)).status, 409);
  assert.equal((await (await fetch(`${url}/history`)).json()).data.history.at(-1).value, 'withdrawn');
  actor = null; assert.equal((await fetch(`${url}/history`)).status, 401);
});

test('assigned-advisor context normalizes a real Mongo ObjectId and still rejects a different authenticated Advisor', async () => {
  const { Types } = await import('mongoose');
  const f = fixture();
  f.state.students[0].assignedAdvisorId = new Types.ObjectId(advisorId);
  // Preserve BSON in this one query; structuredClone intentionally erases BSON prototypes.
  const originalFind = f.models.Student.findById;
  f.models.Student.findById = key => {
    const q = originalFind(key); const lean = q.lean;
    q.lean = async () => ({ ...await lean(), assignedAdvisorId: new Types.ObjectId(advisorId) });
    return q;
  };
  assert.equal((await f.service.context({ studentId, termId }, advisor)).studentId, studentId);
  await assert.rejects(f.service.context({ studentId, termId }, { ...advisor, id: id(99) }), { code: 'ASSIGNED_ADVISOR_REQUIRED' });
});
