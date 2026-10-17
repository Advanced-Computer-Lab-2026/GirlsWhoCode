import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfferingDuplicationPreviewService } from '../src/services/courseOfferingDuplicationService.js';
import { offeringDuplicationPreviewSchema } from '../src/validators/courseOfferingDuplicationSchema.js';
const id=n=>String(n).padStart(24,'0');
const source=id(1),target=id(2),teacher=id(3),otherTeacher=id(4);
const slot=(patch={})=>({_id:id(5),type:'LECTURE',groupNumber:1,instructorIds:[teacher],day:1,startTime:'09:00',endTime:'11:00',room:'C7',maximumCapacity:20,assignedStudentCount:9,...patch});
const offering=(n,patch={})=>({_id:id(n),courseId:id(n+100),academicTermId:source,isPublished:true,eligibleGroups:[{major:'MET',semester:1}],slots:[slot()],...patch});
function fixture(sources,targets=[]) {
  let reads=0;
  const courses=[...sources,...targets].map(item=>({_id:item.courseId,courseCode:`TEST${Number(item.courseId)}`,name:'Catalogue course'}));
  const records={sources:structuredClone(sources),targets:structuredClone(targets)};
  const preview=createOfferingDuplicationPreviewService({
    term:async termId=>{reads++;return{_id:termId,termStartDate:termId===source?'2025-01-01':'2026-01-01'};},
    offerings:async termId=>{reads++;return termId===source?records.sources:records.targets;},
    course:async courseId=>{reads++;return courses.find(item=>String(item._id)===String(courseId));},
    instructors:async()=>{reads++;return[{_id:teacher,fullName:'Test Instructor'},{_id:otherTeacher,fullName:'Other Instructor'}];},
    create(){assert.fail('Preview must never insert');},
  });
  return {preview,records,reads:()=>reads,input:{sourceTermId:source,targetTermId:target,offeringIds:sources.map(item=>item._id)}};
}
for(const kind of ['room','instructor'])test(`read-only ${kind} preview includes real course/resource names and actual overlap`,async()=>{
  const original=offering(10),existing=offering(20,{academicTermId:target,slots:[slot({startTime:'10:00',endTime:'12:00',...(kind==='room'?{instructorIds:[otherTeacher]}:{room:'Other room'})})]});
  const f=fixture([original],[existing]),before=structuredClone(f.records),result=await f.preview(f.input);
  assert.equal(result.informational,true);assert.equal(result.copied.length,1);assert.equal(result.conflicts.length,1);
  const conflict=result.conflicts[0];assert.equal(conflict.code,kind==='room'?'ROOM_CONFLICT':'INSTRUCTOR_CONFLICT');
  assert.equal(conflict.sourceCourseCode,'TEST110');assert.equal(conflict.targetCourseCode,'TEST120');
  assert.equal(conflict.startTime,'10:00');assert.equal(conflict.endTime,'11:00');assert.equal(conflict.dayLabel,'Monday');
  assert.match(conflict.message,kind==='room'?/room C7/:/Test Instructor/);assert.deepEqual(f.records,before);assert.ok(f.reads()>0);
});
test('mixed preview skips existing courses, detects intra-batch conflicts and leaves clean copies unflagged',async()=>{
  const sources=[offering(10),offering(11),offering(12,{slots:[slot({day:2})]}),offering(13)];
  const f=fixture(sources,[offering(20,{courseId:sources[3].courseId,academicTermId:target,slots:[slot({day:3})]})]);
  const result=await f.preview(f.input);assert.equal(result.copied.length,3);assert.equal(result.skipped.length,1);
  assert.equal(result.conflicts.length,4);assert.equal(result.copied.filter(item=>item.warnings.length).length,2);
  assert.equal(result.copied.find(item=>item.sourceOfferingId===id(12)).warnings.length,0);
});
test('clean preview is honestly empty and chronology validation matches confirmation',async()=>{
  const f=fixture([offering(10)]);const result=await f.preview(f.input);assert.deepEqual(result.conflicts,[]);
  await assert.rejects(f.preview({...f.input,targetTermId:source}),{code:'INVALID_SOURCE_TERM'});
  await assert.rejects(f.preview({...f.input,sourceTermId:target,targetTermId:source}),{code:'INVALID_SOURCE_TERM'});
});
test('strict GET preview schema rejects missing, malformed, duplicate and unsupported input',()=>{
  const valid={params:{},query:{sourceTermId:source,targetTermId:target,offeringIds:`${id(10)},${id(11)}`}};
  assert.equal(offeringDuplicationPreviewSchema.safeParse(valid).success,true);
  for(const query of [{},{...valid.query,offeringIds:'bad'},{...valid.query,offeringIds:`${id(10)},${id(10)}`},{...valid.query,isPublished:true}]) assert.equal(offeringDuplicationPreviewSchema.safeParse({...valid,query}).success,false);
});
