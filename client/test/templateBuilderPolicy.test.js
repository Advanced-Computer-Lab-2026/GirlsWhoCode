import test from 'node:test';
import assert from 'node:assert/strict';
import { identityOptions, duplicateIdentity, eligibleOffering, offeringEligibilityIssue, sessionGroups, assignmentIssues, timetableSchedule, scheduleIssues, studyGroupFieldMode, remainingSlotSeats, conflictingSlot, partialSessionGroups, updateTemplateIdentity, templateCohortChanged, commitTemplateIdentity, sessionSelectionProgress, templateTimetableBounds } from '../src/features/standard-schedule-templates/templateBuilderPolicy.js';
import { buildStudentTimetable } from '../src/components/scheduling/weeklyTimetableLayout.js';
const form={major:'CS',semester:'7',studyGroupNumber:'24'};
const slot=(id,type,groupNumber,startTime,endTime,day=1)=>({_id:id,type,groupNumber,startTime,endTime,day,room:'R1'});
const first={_id:'a',courseId:{_id:'c1',courseCode:'CSEN701'},isPublished:true,eligibleGroups:[{major:'cs',semester:7}],slots:[slot('l1','LECTURE',24,'08:00','10:00'),slot('l2','LECTURE',24,'10:00','11:00'),slot('l3','LECTURE',30,'08:00','10:00'),slot('t1','TUTORIAL',24,'12:00','14:00')]};
const other={_id:'b',courseId:{_id:'c2',courseCode:'DMET502'},isPublished:true,eligibleGroups:[{major:'CS',semester:7}],slots:[slot('b1','LECTURE',24,'09:00','11:00')]};
const assignment={courseOfferingId:'a',assignedSlotIds:['l1','l2','t1']};
test('dependent semesters and actual template groups exclude unrelated slot numbers',()=>{const templates=[{_id:'x',major:'CS',semester:7,studyGroupNumber:24},{_id:'y',major:'DMET',semester:5,studyGroupNumber:40}]; const o=identityOptions({},[first],templates,{...form,studyGroupNumber:''}); assert.deepEqual(o.semesters,['7']);assert.deepEqual(o.groups,['24']);assert.ok(!o.groups.includes('30'));assert.equal(duplicateIdentity(templates,form)._id,'x');});
test('filter unpublished and unrelated cohorts; allow unrestricted offerings',()=>{assert.equal(eligibleOffering(first,form),true);assert.equal(eligibleOffering({...first,isPublished:false},form),false);assert.equal(eligibleOffering(first,{...form,semester:'5'}),false);assert.equal(eligibleOffering({...first,eligibleGroups:[]},form),true);});
test('individual slots can be chosen; every offered session type is required',()=>{assert.deepEqual(assignmentIssues(first,assignment.assignedSlotIds),[]);assert.deepEqual(assignmentIssues(first,['l1','t1']),[]);assert.deepEqual(assignmentIssues(first,['l2','l3','t1']),[]);assert.ok(assignmentIssues(first,['l1','l2']).length);assert.ok(assignmentIssues(first,['invalid','t1']).length);assert.ok(partialSessionGroups(first,['l1','t1']).length);});
test('capacity is calculated from actual slot fields and unknown capacity remains unknown',()=>{assert.equal(remainingSlotSeats({maximumCapacity:30,assignedStudentCount:20}),10);assert.equal(remainingSlotSeats({maximumCapacity:30,assignedStudentCount:30}),0);assert.equal(remainingSlotSeats({}),null);});
test('individual slot conflict identifies the other course and permits adjacent meetings',()=>{assert.equal(conflictingSlot(other.slots[0],[assignment],[first]),'CSEN701');assert.equal(conflictingSlot(slot('next','LECTURE',1,'11:00','12:00'),[assignment],[first]),null);});
test('convert real slots for shared timetable, preserve day and minutes',()=>{const result=buildStudentTimetable(timetableSchedule([assignment],[first]));assert.equal(result.events.length,3);assert.equal(result.events[0].startMinute,480);assert.equal(result.events[0].day,1);});
test('detect overlaps but allow back-to-back meetings',()=>{assert.deepEqual(scheduleIssues([assignment],[first],form),[]);assert.ok(scheduleIssues([assignment,{courseOfferingId:'b',assignedSlotIds:['b1']}],[first,other],form).some(s=>s.includes('conflicts')));});
test('existing unavailable and duplicate courses must be corrected',()=>{assert.ok(scheduleIssues([assignment],[],form).length);assert.ok(scheduleIssues([assignment,{courseOfferingId:'b',assignedSlotIds:['b1']}],[first,{...other,courseId:first.courseId}],form).some(s=>s.includes('duplicate course')));});

test('new study group stays in numeric mode when no matching persisted templates exist',()=>{const templates=[{major:'CS',semester:7,studyGroupNumber:24}];const input={major:'CS',semester:'4',studyGroupNumber:'55'};const opts=identityOptions({},[first],templates,input);assert.deepEqual(opts.groups,[]);assert.equal(studyGroupFieldMode(input.semester,opts.groups,input.studyGroupNumber),'new');assert.equal(studyGroupFieldMode('4',[],'') ,'new');});
test('existing groups permit switching to new entry and back; incomplete identity stays disabled',()=>{assert.equal(studyGroupFieldMode('',[],''),'disabled');assert.equal(studyGroupFieldMode('7',['24'],'24'),'search');assert.equal(studyGroupFieldMode('7',['24'],'',true),'new');assert.equal(studyGroupFieldMode('7',['24'],'30'),'new');assert.equal(studyGroupFieldMode('7',['24'],'',false),'search');});

const builtForm={...form,courseAssignments:[assignment]};
test('group changes preserve selected courses and revalidate against the new identity',()=>{
  const next=updateTemplateIdentity(builtForm,'studyGroupNumber','30');
  assert.equal(templateCohortChanged(builtForm,next),false);
  assert.deepEqual(commitTemplateIdentity(builtForm,next).courseAssignments,[assignment]);
  assert.deepEqual(scheduleIssues(next.courseAssignments,[first],next),[]);
});
test('major and semester changes reset dependent fields and clear assignments only when committed',()=>{
  const major=updateTemplateIdentity(builtForm,'major','DMET');
  assert.equal(major.semester,'');assert.equal(major.studyGroupNumber,'');
  assert.deepEqual(major.courseAssignments,[assignment]);
  assert.deepEqual(commitTemplateIdentity(builtForm,major).courseAssignments,[]);
  const semester=updateTemplateIdentity(builtForm,'semester','5');
  assert.equal(semester.studyGroupNumber,'');assert.deepEqual(commitTemplateIdentity(builtForm,semester).courseAssignments,[]);
});
test('unchanged or restored cohort preserves all selections',()=>{
  assert.equal(updateTemplateIdentity(builtForm,'major','cs'),builtForm);
  assert.equal(updateTemplateIdentity(builtForm,'semester','7'),builtForm);
  assert.equal(commitTemplateIdentity(builtForm,builtForm),builtForm);
  const changed=updateTemplateIdentity(builtForm,'semester','5');
  const restored=updateTemplateIdentity(updateTemplateIdentity(changed,'semester','7'),'studyGroupNumber','24');
  assert.deepEqual(commitTemplateIdentity(builtForm,restored),builtForm);
});


test('slot guidance advances to missing types without changing selections',()=>{
  const offering={...first,slots:[...first.slots,slot('lab1','LAB',24,'14:00','16:00')]};
  assert.deepEqual(sessionSelectionProgress(offering,[],'LECTURE'),{total:3,completed:0,missing:['LECTURE','TUTORIAL','LAB'],next:null});
  assert.equal(sessionSelectionProgress(offering,['l1'],'LECTURE').next,'TUTORIAL');
  assert.equal(sessionSelectionProgress(offering,['l1'],'TUTORIAL').next,null);
  assert.equal(sessionSelectionProgress(offering,['l1','t1'],'TUTORIAL').next,'LAB');
  assert.deepEqual(sessionSelectionProgress(offering,['l1','t1','lab1'],'LAB'),{total:3,completed:3,missing:[],next:null});
  assert.equal(sessionSelectionProgress(offering,['l1','lab1'],'LAB').next,'TUTORIAL');
});
test('lecture-only offering and removed selections are reflected immediately',()=>{
  assert.deepEqual(sessionSelectionProgress(other,['b1'],'LECTURE'),{total:1,completed:1,missing:[],next:null});
  assert.equal(sessionSelectionProgress(first,['t1'],'TUTORIAL').next,'LECTURE');
  assert.equal(sessionSelectionProgress(first,['invalid'],'LECTURE').completed,0);
});

test('eligibility messages distinguish unpublished, unavailable and wrong cohort',()=>{
  assert.equal(offeringEligibilityIssue(first,form),null);
  assert.equal(offeringEligibilityIssue(null,form),'Offering unavailable');
  assert.equal(offeringEligibilityIssue({...first,isPublished:false},form),'Offering is unpublished');
  const wrong={...first,eligibleGroups:[{major:'CS',semester:9}]};
  assert.equal(offeringEligibilityIssue(wrong,form),'Not eligible for CS semester 7');
  assert.ok(scheduleIssues([assignment],[wrong],form).some(i=>i.includes('Not eligible for CS semester 7')));
});

test('builder range stays fixed when adding and removing courses, including an empty schedule',()=>{
  const bounds=templateTimetableBounds([first,other]);
  for(const assignments of [[],[assignment],[]]) {
    const layout=buildStudentTimetable(timetableSchedule(assignments,[first,other]),bounds);
    assert.equal(layout.startMinute,480);assert.equal(layout.endMinute,1080);assert.equal(layout.height,640);
  }
});
test('builder range includes early and late catalogue slots even when not selected',()=>{
  const extended={...first,slots:[slot('early','LECTURE',1,'07:30','09:00'),slot('late','LECTURE',1,'17:00','19:30')]};
  const bounds=templateTimetableBounds([extended]);
  assert.deepEqual(bounds,{startMinute:420,endMinute:1200});
  assert.deepEqual(buildStudentTimetable({courses:[]},bounds).hours,[420,480,540,600,660,720,780,840,900,960,1020,1080,1140,1200]);
});
