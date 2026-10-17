import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfferingDuplicationService, offeringConflicts } from '../src/services/courseOfferingDuplicationService.js';
import { createAdvisingSlotAssignmentService } from '../src/services/advisingSlotAssignmentService.js';
import { offeringDuplicationSchema } from '../src/validators/courseOfferingDuplicationSchema.js';
import { assignDraftSlotsSchema } from '../src/validation/advisingSlotAssignmentSchemas.js';

const ids = Object.fromEntries(['student','advisor','term','source','offering','slot','course','instructor','schedule'].map((key,index) => [key,String(index+1).repeat(24)]));
const slot = (patch={}) => ({_id:ids.slot,type:'LECTURE',groupNumber:1,instructorIds:[ids.instructor],day:1,
  startTime:'09:00',endTime:'10:00',room:'TEST room',maximumCapacity:1,assignedStudentCount:0,...patch});
const offering = (patch={}) => ({_id:ids.offering,courseId:ids.course,academicTermId:ids.term,isPublished:true,
  eligibleGroups:[{major:'TEST',semester:1}],slots:[slot()],...patch});
const input = () => ({actor:'advisor',userId:ids.advisor,studentId:ids.student,termId:ids.term,offeringId:ids.offering,
  slotIds:[ids.slot],expectedUpdatedAt:'2026-01-01T00:00:00.000Z'});

function assignmentFixture() {
  let state={student:{_id:ids.student,studentType:'ADVISING',assignedAdvisorId:ids.advisor,studentNumber:'TEST',userId:{fullName:'Test student'}},
    schedule:{_id:ids.schedule,studentId:ids.student,academicTermId:ids.term,scheduleType:'ADVISING',state:'DRAFT',updatedAt:input().expectedUpdatedAt,
      courseAssignments:[{courseOfferingId:ids.offering,assignedSlotIds:[],selectionType:'MANDATORY'}]},offering:offering()};
  const hooks={};
  function storeFor(copy){return{
    student:async studentId=>studentId===ids.student?copy.student:copy.otherStudent,
    term:async termId=>termId===ids.term?({_id:ids.term}):null,schedule:async studentId=>studentId===ids.student?copy.schedule:copy.otherSchedule,
    offering:async(id,term)=>term===ids.term&&id===ids.offering?copy.offering:null,
    course:async()=>({_id:ids.course,courseCode:'TEST101',name:'Test course'}),
    termOfferings:async()=>[copy.offering],
    reserve:async(previous,added)=>{if(hooks.reserve===false)return false;added.forEach(s=>{copy.offering.slots.find(x=>x._id===s._id).assignedStudentCount++;});return true;},
    assign:async(schedule,_offering,slotIds)=>{if(hooks.assign===false)return false;const target=schedule._id===copy.schedule._id?copy.schedule:copy.otherSchedule;target.courseAssignments[0].assignedSlotIds=slotIds;return true;},
  };}
  // A serial transaction fixture models commit/rollback, never a real database.
  let queue=Promise.resolve();
  const service=createAdvisingSlotAssignmentService({readStore:()=>storeFor(state),runTransaction:operation=>{
    const result=queue.then(async()=>{const copy=structuredClone(state);const value=await operation(storeFor(copy));state=copy;return value;});
    queue=result.catch(()=>{});return result;
  }});
  return{service,hooks,get state(){return state;}};
}

for(const actor of ['advisor','coordinator'])for(const type of ['LECTURE','TUTORIAL','LAB'])test(`${actor} can assign ${type} to its saved draft course`,async()=>{
  const f=assignmentFixture();f.state.offering.slots[0].type=type;
  const result=await f.service.assign({...input(),actor});
  assert.deepEqual(result.assignedSlotIds,[ids.slot]);assert.equal(f.state.offering.slots[0].assignedStudentCount,1);
  assert.equal(f.state.schedule.state,'DRAFT');assert.equal(f.state.schedule.version,undefined);
});

for(const [name,modify,code] of [
  ['cross-Advisor write',f=>{f.state.student.assignedAdvisorId='other';},'ASSIGNED_ADVISOR_REQUIRED'],
  ['normal student',f=>{f.state.student.studentType='NORMAL';},'STUDENT_NOT_FOUND'],
  ['standard schedule',f=>{f.state.schedule.scheduleType='STANDARD';},'ADVISING_DRAFT_REQUIRED'],
  ['review-ready schedule',f=>{f.state.schedule.state='READY_FOR_STUDENT_REVIEW';},'DRAFT_NOT_EDITABLE'],
  ['processed schedule',f=>{f.state.schedule.state='PROCESSED';},'DRAFT_NOT_EDITABLE'],
  ['course not saved',f=>{f.state.schedule.courseAssignments=[];},'COURSE_NOT_IN_DRAFT'],
  ['unpublished offering',f=>{f.state.offering.isPublished=false;},'OFFERING_UNPUBLISHED'],
  ['full slot',f=>{f.state.offering.slots[0].assignedStudentCount=1;},'SLOT_FULL'],
  ['invalid slot type',f=>{f.state.offering.slots[0].type='OTHER';},'INVALID_SLOT_DATA'],
  ['invalid slot day',f=>{f.state.offering.slots[0].day=0;},'INVALID_SLOT_DATA'],
  ['stale draft',f=>{f.state.schedule.updatedAt='2026-02-01T00:00:00.000Z';},'SCHEDULE_CHANGED'],
  ['already assigned',f=>{f.state.schedule.courseAssignments[0].assignedSlotIds=[ids.slot];},'SLOT_ALREADY_ASSIGNED'],
  ['stale offering/count',f=>{f.hooks.reserve=false;},'CAPACITY_CHANGED'],
  ['stale schedule after reservation',f=>{f.hooks.assign=false;},'SCHEDULE_CHANGED'],
])test(`${name} is rejected without mutations`,async()=>{
  const f=assignmentFixture();modify(f);const before=structuredClone(f.state);
  await assert.rejects(f.service.assign(input()),{code});assert.deepEqual(f.state,before);
});

test('options use saved courseAssignments even when Req70 would exclude that course',async()=>{
  const f=assignmentFixture();const result=await f.service.options(input());
  assert.equal(result.courses[0].courseOfferingId,ids.offering);assert.equal(result.courses[0].slots[0].remainingCapacity,1);
  assert.deepEqual(result.courses[0].assignedSlotIds,[]);
});
test('new assignments preserve existing slots and reject clashes',async()=>{
  const f=assignmentFixture();const old=slot({_id:'a'.repeat(24),type:'TUTORIAL',day:2});
  f.state.offering.slots.push(old);f.state.schedule.courseAssignments[0].assignedSlotIds=[old._id];
  await f.service.assign(input());assert.deepEqual(f.state.schedule.courseAssignments[0].assignedSlotIds,[old._id,ids.slot]);
  assert.equal(f.state.offering.slots[1].assignedStudentCount,0);
  const g=assignmentFixture();g.state.offering.slots.push({...old,day:1});g.state.schedule.courseAssignments[0].assignedSlotIds=[old._id];
  await assert.rejects(g.service.assign(input()),{code:'OFFERING_TIMETABLE_CONFLICT'});
});
test('two queued transactions cannot consume the same final seat twice',async()=>{
  const f=assignmentFixture();const otherId='a'.repeat(24);
  f.state.otherStudent={...f.state.student,_id:otherId};
  f.state.otherSchedule=structuredClone({...f.state.schedule,_id:'b'.repeat(24),studentId:otherId});
  const results=await Promise.allSettled([f.service.assign(input()),f.service.assign({...input(),studentId:otherId,actor:'coordinator',userId:'c'.repeat(24)})]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.state.offering.slots[0].assignedStudentCount,1);
  assert.equal(results.find(x=>x.status==='rejected').reason.code,'SLOT_FULL');
});
test('invalid IDs, empty slots, duplicates and replacement/removal fields are rejected',()=>{
  const valid={params:{studentId:ids.student,offeringId:ids.offering},query:{termId:ids.term},body:{slotIds:[ids.slot],expectedUpdatedAt:input().expectedUpdatedAt}};
  assert.equal(assignDraftSlotsSchema.safeParse(valid).success,true);
  for(const patch of [{slotIds:[]},{slotIds:[ids.slot,ids.slot]},{slotIds:['bad']},{removeSlotIds:[ids.slot]},{assignedStudentCount:0},{replace:true}]) {
    assert.equal(assignDraftSlotsSchema.safeParse({...valid,body:{...valid.body,...patch}}).success,false);
  }
});

function duplicationFixture(){
  let copies=[];const source=offering({academicTermId:ids.source,slots:[slot({assignedStudentCount:1})]});
  const options={targets:[],source:[source],createFailure:false,missingCourse:false,missingInstructor:false};
  const duplicate=createOfferingDuplicationService(async operation=>{
    const staged=[];
    const result=await operation({term:async id=>({_id:id,termStartDate:id===ids.source?'2025-01-01':'2026-01-01'}),
      offerings:async id=>id===ids.source?options.source:options.targets,
      course:async courseId=>options.missingCourse?null:{_id:courseId,courseCode:'TEST101',name:'Test course'},
      instructors:async()=>options.missingInstructor?[]:[{_id:ids.instructor}],
      create:async value=>{if(options.createFailure || (options.failAfterFirst && staged.length))throw new Error('fixture insert failure');const saved={...structuredClone(value),_id:value._id,slots:value.slots.map((s,i)=>({...s,_id:String(i+10).padStart(24,'0')}))};staged.push(saved);return saved;},
    });copies=staged;return result;
  });
  return{duplicate,options,get copies(){return copies;}};
}
const duplicationInput=()=>({sourceTermId:ids.source,targetTermId:ids.term,offeringIds:[ids.offering]});
test('duplication copies only allowed fields, resets counts and creates new identities',async()=>{
  const f=duplicationFixture();f.options.source[0].activityHistory=['private'];
  Object.assign(f.options.source[0], { enrolledStudents: ['not-copied'], courseAssignments: ['not-copied'], swapRequests: ['not-copied'], changeRequests: ['not-copied'], remainingCapacity: 99 });
  const before=structuredClone(f.options.source);const result=await f.duplicate(duplicationInput());
  assert.equal(result.copied.length,1);const copy=f.copies[0];assert.notEqual(copy._id,ids.offering);assert.notEqual(copy.slots[0]._id,ids.slot);
  assert.equal(copy.academicTermId,ids.term);assert.equal(copy.isPublished,false);assert.equal(copy.slots[0].assignedStudentCount,0);
  assert.equal(copy.slots[0].maximumCapacity-copy.slots[0].assignedStudentCount,1);
  assert.deepEqual(copy.eligibleGroups,before[0].eligibleGroups);assert.deepEqual(copy.slots[0].instructorIds,[ids.instructor]);
  for(const field of ['activityHistory','enrolledStudents','courseAssignments','swapRequests','changeRequests','remainingCapacity']) assert.equal(copy[field],undefined);
  assert.equal(copy.slots[0].remainingCapacity,undefined);
  assert.deepEqual(f.options.source,before);
});
test('existing target course is skipped, never overwritten',async()=>{
  const f=duplicationFixture();f.options.targets=[offering()];const before=structuredClone(f.options.targets);
  const result=await f.duplicate(duplicationInput());assert.equal(result.skipped.length,1);assert.equal(f.copies.length,0);assert.deepEqual(f.options.targets,before);
});
for(const kind of ['room','instructor'])test(`${kind} conflicts are reported on unpublished copies`,async()=>{
  const f=duplicationFixture();f.options.targets=[offering({_id:'c'.repeat(24),courseId:'d'.repeat(24),slots:[slot(kind==='room'?{instructorIds:['e'.repeat(24)]}:{room:'Other room'})]})];
  const result = await f.duplicate(duplicationInput()); assert.ok(result.conflicts.length); assert.equal(f.copies.length,1); assert.equal(f.copies[0].isPublished,false); assert.ok(result.copied[0].warnings.length); assert.equal(result.conflicts[0].code,kind==='room'?'ROOM_CONFLICT':'INSTRUCTOR_CONFLICT');
});
test('invalid source references and transaction failures leave no copies',async()=>{
  for(const field of ['missingCourse','missingInstructor','createFailure']){const f=duplicationFixture();f.options[field]=true;await assert.rejects(f.duplicate(duplicationInput()));assert.equal(f.copies.length,0);}
});
test('a later insert failure rolls back earlier staged copies',async()=>{
  const f=duplicationFixture();const second=offering({_id:'c'.repeat(24),academicTermId:ids.source,courseId:'d'.repeat(24),slots:[slot({day:2})]});
  f.options.source.push(second);f.options.failAfterFirst=true;
  await assert.rejects(f.duplicate({...duplicationInput(),offeringIds:[ids.offering,second._id]}));assert.equal(f.copies.length,0);
});
test('wrong source selection, same term and malformed requests are rejected',async()=>{
  const f=duplicationFixture();await assert.rejects(f.duplicate({...duplicationInput(),offeringIds:['a'.repeat(24)]}),{code:'SOURCE_OFFERING_NOT_FOUND'});
  await assert.rejects(f.duplicate({...duplicationInput(),sourceTermId:ids.term}),{code:'INVALID_SOURCE_TERM'});
  assert.equal(offeringDuplicationSchema.safeParse({params:{},query:{},body:duplicationInput()}).success,true);
  for(const patch of [{offeringIds:[]},{offeringIds:[ids.offering,ids.offering]},{sourceTermId:'bad'},{isPublished:true}])assert.equal(offeringDuplicationSchema.safeParse({params:{},query:{},body:{...duplicationInput(),...patch}}).success,false);
});
test('adjacent times and distinct resources are not false conflicts',()=>{
  assert.deepEqual(offeringConflicts(offering(),[offering({slots:[slot({startTime:'10:00',endTime:'11:00'})]})]),[]);
});

for (const components of [['LECTURE'],['LECTURE','TUTORIAL'],['LECTURE','TUTORIAL','LAB'],['LECTURE','LAB']]) {
  test(`complete component assignment: ${components.join('+')}`, async () => {
    const f=assignmentFixture();f.state.offering.slots=components.map((type,index)=>slot({_id:String(index+10).padStart(24,'0'),type,day:index+1}));
    const slotIds=f.state.offering.slots.map(slot=>slot._id);
    await f.service.assign({...input(),slotIds});
    assert.deepEqual(f.state.schedule.courseAssignments[0].assignedSlotIds,slotIds);
    assert.ok(f.state.offering.slots.every(slot=>slot.assignedStudentCount===1));
  });
}
test('missing component and full lab roll back the entire multi-component operation',async()=>{
  const f=assignmentFixture();const lab=slot({_id:'a'.repeat(24),type:'LAB',day:2});f.state.offering.slots.push(lab);
  await assert.rejects(f.service.assign(input()),{code:'MISSING_REQUIRED_COMPONENT'});
  lab.assignedStudentCount=1;const before=structuredClone(f.state);
  await assert.rejects(f.service.assign({...input(),slotIds:[ids.slot,lab._id]}),{code:'SLOT_FULL'});
  assert.deepEqual(f.state,before);
});
test('one group includes all meetings and rejects multiple groups of a component',async()=>{
  const f=assignmentFixture();const next=slot({_id:'a'.repeat(24),day:2});f.state.offering.slots.push(next);
  await assert.rejects(f.service.assign(input()),{code:'INCOMPLETE_GROUP'});
  await f.service.assign({...input(),slotIds:[ids.slot,next._id]});
  const g=assignmentFixture();g.state.offering.slots.push({...next,groupNumber:2});
  await assert.rejects(g.service.assign({...input(),slotIds:[ids.slot,next._id]}),{code:'DUPLICATE_COMPONENT'});
});
test('wrong-offering slots cannot be assigned',async()=>{
  const f=assignmentFixture();await assert.rejects(f.service.assign({...input(),slotIds:['a'.repeat(24)]}),{code:'INVALID_SLOT'});
});

test('mixed duplication batch copies clean and warned drafts while skipping existing courses',async()=>{
  const f=duplicationFixture();
  const warned=offering({_id:'a'.repeat(24),courseId:'b'.repeat(24),academicTermId:ids.source});
  const clean=offering({_id:'c'.repeat(24),courseId:'d'.repeat(24),academicTermId:ids.source,slots:[slot({day:2})]});
  f.options.source.push(warned,clean);f.options.targets=[offering()];
  const result=await f.duplicate({...duplicationInput(),offeringIds:f.options.source.map(item=>item._id)});
  assert.equal(result.copied.length,2);assert.equal(result.skipped.length,1);
  assert.equal(result.conflicts.length,2);assert.equal(result.copied.filter(item=>item.warnings.length).length,1);
  assert.ok(f.copies.every(item=>!item.isPublished&&item.slots.every(slot=>slot.assignedStudentCount===0)));
  assert.equal(result.skipped[0].reason,'ALREADY_EXISTS');
});

test('missing lab assignment increments once, preserves lecture/tutorial, and repeated submit changes nothing',async()=>{
  const f=assignmentFixture();
  const lecture=slot({_id:'a'.repeat(24),day:1,assignedStudentCount:1});
  const tutorial=slot({_id:'b'.repeat(24),type:'TUTORIAL',day:2,assignedStudentCount:1});
  f.state.offering.slots=[lecture,tutorial,slot({type:'LAB',day:5,maximumCapacity:40})];
  f.state.schedule.courseAssignments[0].assignedSlotIds=[lecture._id,tutorial._id];
  await f.service.assign(input());const after=structuredClone(f.state);
  assert.equal(f.state.offering.slots[2].maximumCapacity-f.state.offering.slots[2].assignedStudentCount,39);
  assert.deepEqual(f.state.schedule.courseAssignments[0].assignedSlotIds,[lecture._id,tutorial._id,ids.slot]);
  await assert.rejects(f.service.assign(input()),{code:'SLOT_ALREADY_ASSIGNED'});assert.deepEqual(f.state,after);
});
test('existing component cannot receive an alternative group through Req76',async()=>{
  const f=assignmentFixture();const existing=slot({_id:'a'.repeat(24),groupNumber:30,day:2,assignedStudentCount:1});
  f.state.offering.slots.push(existing);f.state.schedule.courseAssignments[0].assignedSlotIds=[existing._id];
  const before=structuredClone(f.state);await assert.rejects(f.service.assign(input()),{code:'COMPONENT_ALREADY_ASSIGNED'});assert.deepEqual(f.state,before);
});
test('student timetable clash with distinct resources is independently rejected without writes',async()=>{
  const f=assignmentFixture();const existing=slot({_id:'a'.repeat(24),type:'TUTORIAL',assignedStudentCount:1});
  f.state.offering.slots[0].room='Other room';f.state.offering.slots[0].instructorIds=['b'.repeat(24)];
  f.state.offering.slots.push(existing);f.state.schedule.courseAssignments[0].assignedSlotIds=[existing._id];
  const before=structuredClone(f.state);await assert.rejects(f.service.assign(input()),{code:'TIMETABLE_CONFLICT'});assert.deepEqual(f.state,before);
});
test('zero capacity, invalid term, and multi-meeting reservation failure leave the draft unchanged',async()=>{
  const f=assignmentFixture();f.state.offering.slots[0].maximumCapacity=0;const before=structuredClone(f.state);
  await assert.rejects(f.service.assign(input()),{code:'SLOT_FULL'});assert.deepEqual(f.state,before);
  await assert.rejects(f.service.assign({...input(),termId:'a'.repeat(24)}),{code:'ACADEMIC_TERM_NOT_FOUND'});
  const g=assignmentFixture();g.state.offering.slots.push(slot({_id:'a'.repeat(24),day:2}));g.hooks.assign=false;
  const original=structuredClone(g.state);await assert.rejects(g.service.assign({...input(),slotIds:g.state.offering.slots.map(slot=>slot._id)}),{code:'SCHEDULE_CHANGED'});assert.deepEqual(g.state,original);
});

test('invalid group commands and missing/malformed term scope are strictly rejected',()=>{
  const valid={params:{studentId:ids.student,offeringId:ids.offering},query:{termId:ids.term},body:{slotIds:[ids.slot],expectedUpdatedAt:input().expectedUpdatedAt}};
  for(const query of [{},{termId:'invalid'},{termId:ids.term,groupNumber:10}])assert.equal(assignDraftSlotsSchema.safeParse({...valid,query}).success,false);
  assert.equal(assignDraftSlotsSchema.safeParse({...valid,body:{...valid.body,groupNumber:10}}).success,false);
});
