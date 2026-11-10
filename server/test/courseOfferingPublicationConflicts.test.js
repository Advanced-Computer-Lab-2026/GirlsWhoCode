import { Course } from '../src/models/Course.js';
import { Instructor } from '../src/models/Instructor.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { publishCourseOffering } from '../src/services/courseOfferingPublishService.js';
const slot={_id:'slot',day:1,startTime:'09:00',endTime:'10:00',room:'Room',instructorIds:['teacher']};
const first={_id:'one',courseId:'course-one',academicTermId:'term',isPublished:false,slots:[slot],updatedAt:new Date()};
function fixture(t, others, stale=false) {
  let writes=0;
  t.mock.method(Course,'find',()=>({select:()=>({lean:async()=>[{_id:'course-one',courseCode:'TEST101',name:'First course'},{_id:'course-two',courseCode:'TEST202',name:'Other course'}]})}));
  t.mock.method(Instructor,'find',()=>({select:()=>({lean:async()=>[{_id:'teacher',fullName:'Test Instructor'}]})}));
  t.mock.method(CourseOffering,'findById',id=>({lean:async()=>({...first,_id:id})}));
  t.mock.method(CourseOffering,'find',()=>({lean:async()=>others}));
  t.mock.method(CourseOffering,'findOneAndUpdate',async(filter,update)=>{
    writes++;assert.deepEqual(filter.slots,first.slots);assert.equal(update.$set.isPublished,true);
    return stale?null:{...first,isPublished:true};
  });
  return()=>writes;
}
for(const kind of ['room','instructor'])test(`${kind} conflict prevents publication of an unpublished draft`,async t=>{
  const other={...first,_id:'two',courseId:'course-two',slots:[{...slot,...(kind==='room'?{instructorIds:['other']}:{room:'Other room'})}]};
  const writes=fixture(t,[other]);await assert.rejects(publishCourseOffering('one'),error=>error.code==='OFFERING_TIMETABLE_CONFLICT' && /TEST101 and TEST202/.test(error.details[0].message) && (kind==='room'?/room Room/:/Test Instructor/).test(error.details[0].message));assert.equal(writes(),0);assert.equal(first.isPublished,false);
});
test('valid draft publishes with snapshot protection',async t=>{fixture(t,[]);assert.equal((await publishCourseOffering('one')).isPublished,true);});
test('stale snapshot refuses publication',async t=>{fixture(t,[],true);await assert.rejects(publishCourseOffering('one'),{code:'OFFERING_CHANGED'});});
test('simultaneous publication of existing conflicting drafts cannot publish either',async t=>{
  const second={...first,_id:'two'};const writes=fixture(t,[first,second]);
  const results=await Promise.allSettled([publishCourseOffering('one'),publishCourseOffering('two')]);
  assert.ok(results.every(result=>result.status==='rejected'&&result.reason.code==='OFFERING_TIMETABLE_CONFLICT'));assert.equal(writes(),0);assert.equal(first.isPublished,false);
});

test('Req25 publication path enforces the same conflict policy before writing',async()=>{
  const { createCourseOfferingsService }=await import('../src/services/courseOfferingsService.js');
  let writes=0;
  const service=createCourseOfferingsService({courses:async()=>[],instructorDetails:async()=>[],courseExists:async()=>true,term:async()=>({_id:'term'}),offering:async()=>first,
    offerings:async()=>[first,{...first,_id:'two'}],update:async()=>{writes++;return first;}});
  await assert.rejects(service.updateOffering({termId:'term',offeringId:'one',patch:{isPublished:true}}),{code:'OFFERING_TIMETABLE_CONFLICT'});
  assert.equal(writes,0);
});
