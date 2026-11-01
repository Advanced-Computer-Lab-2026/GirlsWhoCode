import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAdvisingDraft } from '../src/services/advisingDraftValidationService.js';
const course = { _id:'course1', courseCode:'CSEN501', creditHours:4, prerequisites:[] };
const slots = [
 { _id:'lecture1',type:'LECTURE',groupNumber:10,day:1,startTime:'09:00',endTime:'10:00',maximumCapacity:20,assignedStudentCount:1 },
 { _id:'tutorial1',type:'TUTORIAL',groupNumber:10,day:2,startTime:'09:00',endTime:'10:00',maximumCapacity:20,assignedStudentCount:1 },
];
function sample({ slotsAssigned = ['lecture1','tutorial1'], published = true, extra = [] }={}) {
 return { student:{currentSemester:7,gpa:2.1,courseRecords:[]}, schedule:{ academicTermId:'term1',version:1,courseAssignments:[{courseOfferingId:'offering1',assignedSlotIds:slotsAssigned,selectionType:'MANDATORY'}] }, offerings:[{_id:'offering1',academicTermId:'term1',courseId:course,isPublished:published,slots: slots.map(slot => ({ ...slot }))}], mandatoryCourses:[],extraHoursRequests:extra };
}
test('valid complete draft has no issues',()=> { const r=analyzeAdvisingDraft(sample()); assert.equal(r.valid,true); assert.equal(r.issueCount,0); });
test('missing required tutorial is reported',()=> { const r=analyzeAdvisingDraft(sample({slotsAssigned:['lecture1']})); assert.ok(r.issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS')); });
test('unpublished offering is reported',()=> { const r=analyzeAdvisingDraft(sample({published:false})); assert.ok(r.issues.some(x=>x.code==='UNPUBLISHED_OFFERING')); });
test('missing mandatory course is reported',()=> { const d=sample(); d.mandatoryCourses=[{courseId:'course2',courseCode:'CSEN502'}]; const r=analyzeAdvisingDraft(d); assert.ok(r.issues.some(x=>x.code==='MISSING_MANDATORY_COURSE')); });
test('unmet prerequisite is reported',()=> { const d=sample(); d.offerings[0].courseId={...course,prerequisites:['prereq1']}; assert.ok(analyzeAdvisingDraft(d).issues.some(x=>x.code==='UNMET_PREREQUISITE')); });
test('capacity mismatch is reported',()=> { const d=sample(); d.offerings[0].slots=[{...slots[0],assignedStudentCount:21},slots[1]]; assert.ok(analyzeAdvisingDraft(d).issues.some(x=>x.code==='CAPACITY_PROBLEM')); });
test('invalid slot reference is reported',()=> { const r=analyzeAdvisingDraft(sample({slotsAssigned:['lecture1','missing']})); assert.ok(r.issues.some(x=>x.code==='INVALID_SLOT')); });
test('overlapping meetings are reported',()=> { const d=sample(); d.offerings[0].slots=[slots[0],{...slots[1], day:1,startTime:'09:30'}]; assert.ok(analyzeAdvisingDraft(d).issues.some(x=>x.code==='TIMETABLE_CLASH')); });
test('input is not mutated',()=> { const d=sample(); const before=JSON.stringify(d); analyzeAdvisingDraft(d); assert.equal(JSON.stringify(d),before); });
test('offering with no defined slots is not treated as complete',()=> { const d=sample({slotsAssigned:[]}); d.offerings[0].slots=[]; assert.ok(analyzeAdvisingDraft(d).issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS')); });

// Extended Req 79 cases: independent fixtures, never use or mutate Atlas records.
function issueCodes(data) { return analyzeAdvisingDraft(data).issues.map(item => item.code); }
function hasCode(data, code) { return issueCodes(data).includes(code); }
function addCourse(data, { id='offering2', courseId='course2', code='MATH501', hours=4, day=3, start='11:00', end='12:00', prerequisites=[], selectionType='NON_MANDATORY', requestId=null } = {}) {
  data.offerings.push({ _id:id, academicTermId:'term1', isPublished:true, courseId:{ _id:courseId,courseCode:code,creditHours:hours,prerequisites },slots:[{_id:`${id}-lec`,type:'LECTURE',groupNumber:10,day,startTime:start,endTime:end,maximumCapacity:20,assignedStudentCount:1}] });
  data.schedule.courseAssignments.push({courseOfferingId:id,assignedSlotIds:[`${id}-lec`],selectionType,addedByExtraHoursRequestId:requestId});
  return data;
}
test('multiple missing mandatory courses are each reported separately',()=> {
  const d=sample(); d.mandatoryCourses=[{courseId:'m1',courseCode:'CSEN102'},{courseId:'m2',courseCode:'MATH501'},{courseId:'m3',courseCode:'CSEN605'}];
  const issues=analyzeAdvisingDraft(d).issues.filter(x=>x.code==='MISSING_MANDATORY_COURSE');
  assert.deepEqual(issues.map(x=>x.courseCode), ['CSEN102','MATH501','CSEN605']);
});
test('registered mandatory course is not incorrectly reported missing',()=> {const d=sample(); d.mandatoryCourses=[{courseId:'course1',courseCode:'CSEN501'}];assert.equal(hasCode(d,'MISSING_MANDATORY_COURSE'),false);});
test('missing component is distinct from missing mandatory course',()=> {const d=sample({slotsAssigned:['lecture1']});d.mandatoryCourses=[{courseId:'course1',courseCode:'CSEN501'}];assert.ok(hasCode(d,'MISSING_REQUIRED_SLOTS'));assert.equal(hasCode(d,'MISSING_MANDATORY_COURSE'),false);});
test('missing lecture is reported',()=> {assert.ok(analyzeAdvisingDraft(sample({slotsAssigned:['tutorial1']})).issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS' && x.componentType==='LECTURE'));});
test('missing all group assignments reports required components',()=> {const r=analyzeAdvisingDraft(sample({slotsAssigned:[]}));assert.ok(r.issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS' && x.componentType==='LECTURE'));assert.ok(r.issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS' && x.componentType==='TUTORIAL'));});
test('missing lab is reported only if the offering defines labs',()=> {const d=sample();d.offerings[0].slots.push({_id:'lab1',type:'LAB',groupNumber:10,day:4,startTime:'12:00',endTime:'13:00',maximumCapacity:12,assignedStudentCount:1});assert.ok(analyzeAdvisingDraft(d).issues.some(x=>x.code==='MISSING_REQUIRED_SLOTS' && x.componentType==='LAB'));});
test('component not offered does not require an assignment',()=> {const d=sample();d.offerings[0].slots=[slots[0]];d.schedule.courseAssignments[0].assignedSlotIds=['lecture1'];assert.equal(hasCode(d,'MISSING_REQUIRED_SLOTS'),false);});
test('partial multi-meeting group is rejected',()=> {const d=sample();d.offerings[0].slots.push({...slots[0],_id:'lecture2',day:3});assert.ok(hasCode(d,'INCOMPLETE_GROUP'));});
test('complete multi-meeting group is accepted',()=> {const d=sample();d.offerings[0].slots.push({...slots[0],_id:'lecture2',day:3});d.schedule.courseAssignments[0].assignedSlotIds.push('lecture2');assert.equal(hasCode(d,'INCOMPLETE_GROUP'),false);});
test('two selected groups for one component are rejected',()=> {const d=sample();d.offerings[0].slots.push({...slots[0],_id:'lecture3',groupNumber:20,day:3});d.schedule.courseAssignments[0].assignedSlotIds.push('lecture3');assert.ok(hasCode(d,'MULTIPLE_GROUPS'));});
test('duplicate slot references are rejected',()=> {const d=sample({slotsAssigned:['lecture1','tutorial1','lecture1']});assert.ok(hasCode(d,'DUPLICATE_SLOT'));});
test('duplicate offering assignment is rejected',()=> {const d=sample();d.schedule.courseAssignments.push({...d.schedule.courseAssignments[0]});assert.ok(hasCode(d,'DUPLICATE_COURSE'));});
test('missing offering reference is rejected',()=> {const d=sample();d.schedule.courseAssignments[0].courseOfferingId='missing';assert.ok(hasCode(d,'INVALID_OFFERING'));});
test('offering in wrong academic term is rejected',()=> {const d=sample();d.offerings[0].academicTermId='otherTerm';assert.ok(hasCode(d,'WRONG_TERM'));});
test('capacity count zero on assigned seat is inconsistent',()=> {const d=sample();d.offerings[0].slots[0]={...slots[0],assignedStudentCount:0};assert.ok(hasCode(d,'CAPACITY_PROBLEM'));});
test('negative capacity counts are rejected',()=> {const d=sample();d.offerings[0].slots[0]={...slots[0],assignedStudentCount:-1};assert.ok(hasCode(d,'CAPACITY_PROBLEM'));});
test('full but not over-capacity slot can be valid',()=> {const d=sample();d.offerings[0].slots[0]={...slots[0],assignedStudentCount:20};assert.equal(hasCode(d,'CAPACITY_PROBLEM'),false);});
test('invalid slot time format is reported',()=> {const d=sample();d.offerings[0].slots[0]={...slots[0],startTime:'9 AM'};assert.ok(hasCode(d,'INVALID_SLOT_TIME'));});
test('slot end before start is reported',()=> {const d=sample();d.offerings[0].slots[0]={...slots[0],endTime:'08:00'};assert.ok(hasCode(d,'INVALID_SLOT_TIME'));});
test('back-to-back meetings do not clash',()=> {const d=sample();d.offerings[0].slots[1]={...slots[1],day:1,startTime:'10:00',endTime:'11:00'};assert.equal(hasCode(d,'TIMETABLE_CLASH'),false);});
test('overlapping meetings across courses clash',()=> {const d=addCourse(sample(),{day:1,start:'09:30',end:'10:30'});assert.ok(hasCode(d,'TIMETABLE_CLASH'));});
test('completed prerequisite satisfies requirement',()=> {const d=sample();d.offerings[0].courseId={...course,prerequisites:['pre1']};d.student.courseRecords=[{courseId:'pre1',status:'completed'}];assert.equal(hasCode(d,'UNMET_PREREQUISITE'),false);});
test('failed prerequisite does not satisfy requirement',()=> {const d=sample();d.offerings[0].courseId={...course,prerequisites:['pre1']};d.student.courseRecords=[{courseId:'pre1',status:'failed'}];assert.ok(hasCode(d,'UNMET_PREREQUISITE'));});
test('standard credit hours within allowance are accepted',()=> {const d=sample();for(let i=0;i<6;i++)addCourse(d,{id:`o${i}`,courseId:`c${i}`,hours:4,day:i+1,start:'12:00',end:'13:00'});assert.equal(hasCode(d,'CREDIT_HOUR_LIMIT'),false);});
test('hours exceeding allowance without approval are rejected',()=> {const d=sample();for(let i=0;i<7;i++)addCourse(d,{id:`o${i}`,courseId:`c${i}`,hours:4,day:i+1,start:'12:00',end:'13:00'});assert.ok(hasCode(d,'CREDIT_HOUR_LIMIT'));});
test('hours exceeding absolute 34-hour maximum are rejected',()=> {const d=sample();for(let i=0;i<8;i++)addCourse(d,{id:`o${i}`,courseId:`c${i}`,hours:4,day:i+1,start:'12:00',end:'13:00'});assert.ok(hasCode(d,'MAX_CREDIT_HOURS'));});
test('invalid course credit hours are reported',()=> {const d=sample();d.offerings[0].courseId={...course,creditHours:-1};assert.ok(hasCode(d,'INVALID_CREDIT_HOURS'));});
test('missing approved extra-hours request is reported',()=> {const d=sample();d.schedule.courseAssignments[0].addedByExtraHoursRequestId='missingRequest';assert.ok(hasCode(d,'INVALID_EXTRA_HOURS_APPROVAL'));});
test('unsettled extra-hours request is rejected',()=> {const d=sample({extra:[{_id:'r1',requestStatus:'SUBMITTED',coordinatorDecision:'APPROVED',settlementStatus:'PENDING',requestedCourses:[{courseId:'course1'}]}]});d.schedule.courseAssignments[0].addedByExtraHoursRequestId='r1';assert.ok(hasCode(d,'INVALID_EXTRA_HOURS_APPROVAL'));});
test('valid settled extra-hours request matches its course',()=> {const d=sample({extra:[{_id:'r1',requestStatus:'SUBMITTED',coordinatorDecision:'APPROVED',settlementStatus:'PAID',requestedCourses:[{courseId:'course1'}]}]});d.schedule.courseAssignments[0].addedByExtraHoursRequestId='r1';assert.equal(hasCode(d,'INVALID_EXTRA_HOURS_APPROVAL'),false);});
test('extra-hours request for a different course is rejected',()=> {const d=sample({extra:[{_id:'r1',requestStatus:'SUBMITTED',coordinatorDecision:'APPROVED',settlementStatus:'PAID',requestedCourses:[{courseId:'otherCourse'}]}]});d.schedule.courseAssignments[0].addedByExtraHoursRequestId='r1';assert.ok(hasCode(d,'INVALID_EXTRA_HOURS_APPROVAL'));});
test('validation preserves schedule version and timestamp',()=> {const d=sample();d.schedule.updatedAt=new Date('2026-11-01T14:00:00.000Z');const r=analyzeAdvisingDraft(d);assert.equal(r.scheduleVersion,1);assert.equal(r.updatedAt,d.schedule.updatedAt);});
test('revalidating after correction removes only the resolved missing-slot issue',()=> {const d=sample({slotsAssigned:['lecture1']});d.mandatoryCourses=[{courseId:'m1',courseCode:'CSEN999'}];const before=issueCodes(d);assert.ok(before.includes('MISSING_REQUIRED_SLOTS'));assert.ok(before.includes('MISSING_MANDATORY_COURSE'));d.schedule.courseAssignments[0].assignedSlotIds.push('tutorial1');const after=issueCodes(d);assert.equal(after.includes('MISSING_REQUIRED_SLOTS'),false);assert.ok(after.includes('MISSING_MANDATORY_COURSE'));});
