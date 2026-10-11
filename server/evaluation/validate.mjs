import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildFixtures,root,id} from './build-fixtures.mjs';
import {loadModels} from './models.mjs';
const str=x=>String(x);
export async function validateFixtures(data=buildFixtures().data){
 const models=await loadModels(),checks=[];
 const fail=(condition,message)=>assert(condition,message);
 const lookup=Object.fromEntries(Object.entries(data).map(([model,docs])=>[model,new Map(docs.map(d=>[d._id,d]))]));
 let count=0;
 function checkRef(ref,value,context){if(value!=null)fail(lookup[ref]?.has(str(value)),`Missing ${ref} ${value} in ${context}`);}
 function walkRefs(schema,object,context){
  schema.eachPath((key,p)=>{
   const value=object?.[key];if(value==null)return;
   if(p.options?.ref)checkRef(p.options.ref,value,`${context}.${key}`);
   if(p.schema){for(const sub of Array.isArray(value)?value:[value])walkRefs(p.schema,sub,`${context}.${key}`);}
   const ref=p.caster?.options?.ref||p.$embeddedSchemaType?.options?.ref;
   if(ref)for(const v of value)checkRef(ref,v,`${context}.${key}`);
  });
 }
 for(const [model,docs] of Object.entries(data)){
  fail(models[model],`No canonical model ${model}`);
  fail(new Set(docs.map(d=>d._id)).size===docs.length,`Duplicate identifiers in ${model}`);
  for(const raw of docs){
   const values=model==='User'?{...raw,passwordHash:'offline-schema-check-only'}:raw;
   const doc=new models[model](values,null,{strict:'throw'});await doc.validate();
   walkRefs(models[model].schema,doc.toObject(),`${model}:${raw._id}`);
   count++;
  }
  for(const [fields,options] of models[model].schema.indexes()){
   if(!options.unique)continue;
   const seen=new Set();
   for(const d of docs){
    if(options.partialFilterExpression){if(d.status!=='SUCCEEDED'||!['REFUND','DEFERRED_CHARGE_CANCELLATION'].includes(d.recordType)||!d.reversesRecordId)continue;}
    const key=JSON.stringify(Object.keys(fields).map(k=>d[k]??null));
    fail(!seen.has(key),`Unique index collision ${model} ${JSON.stringify(fields)}`);seen.add(key);
   }
  }
 }
 checks.push(`${count} documents pass real Mongoose async validation, unique-index and reference checks.`);
 for(const c of data.Course){fail(c.prerequisites.every(p=>p!==c._id),`Self prerequisite ${c.courseCode}`);const visiting=new Set();function visit(k){fail(!visiting.has(k),`Prerequisite cycle ${c.courseCode}`);visiting.add(k);for(const p of lookup.Course.get(k).prerequisites)visit(p);visiting.delete(k);}visit(c._id);}
 checks.push('Catalogue prerequisites form a directed acyclic graph.');
 for(const student of data.Student){
  const u=lookup.User.get(student.userId);fail(u.role==='STUDENT',`Student role ${student.studentNumber}`);
  fail((student.gpa>=3.7)===(student.academicStanding==='probation'),`GPA/standing mismatch ${student.studentNumber}`);
  const completions=new Set(student.courseRecords.filter(r=>r.status==='completed').map(r=>r.courseId));
  fail(student.completedHours===[...completions].reduce((n,k)=>n+lookup.Course.get(k).creditHours,0),`Completed hours mismatch ${student.studentNumber}`);
  if(student.assignedAdvisorId){const a=lookup.User.get(student.assignedAdvisorId);fail(a.role==='ADVISOR'&&a.accountStatus==='ACTIVE'&&a.advisorMembership.isActive,`Assigned advisor unavailable ${student.studentNumber}`);fail(student.advisorHistory.filter(h=>h.unassignedAt==null&&h.advisorId===a._id).length===1,`Advisor history mismatch ${student.studentNumber}`);}
 }
 const requireComplete=(assignment,off)=>{
  const selected=off.slots.filter(s=>assignment.assignedSlotIds.includes(s._id));
  const group=selected[0]?.groupNumber;
  fail(group!=null,`No assigned slots ${off._id}`);
  // Fixture groups deliberately include every component occurrence, not just one per type.
  fail(off.slots.filter(s=>s.groupNumber===group).every(s=>assignment.assignedSlotIds.includes(s._id)),`Missing required component occurrence ${off._id}`);
 };
 const clashes=slots=>slots.some((a,i)=>slots.slice(i+1).some(b=>a.day===b.day&&a.startTime<b.endTime&&b.startTime<a.endTime));
 for(const template of data.StandardScheduleTemplate){
  const slots=[];
  for(const a of template.courseAssignments){const off=lookup.CourseOffering.get(a.courseOfferingId);fail(off.academicTermId===template.academicTermId,'Template term mismatch');fail(a.assignedSlotIds.every(k=>off.slots.some(s=>s._id===k)),'Template slot reference mismatch');if(template.publicationStatus==='PUBLISHED'){fail(off.isPublished,'Published template uses unpublished offering');requireComplete(a,off);}slots.push(...off.slots.filter(s=>a.assignedSlotIds.includes(s._id)));}
  fail(!clashes(slots),`Template clash ${template._id}`);
 }
 for(const schedule of data.Schedule){
  const student=lookup.Student.get(schedule.studentId),slots=[];
  fail((student.studentType==='NORMAL')===(schedule.scheduleType==='STANDARD'),'Schedule/student type mismatch');
  for(const a of schedule.courseAssignments){const off=lookup.CourseOffering.get(a.courseOfferingId);fail(off.academicTermId===schedule.academicTermId,'Schedule term mismatch');fail(off.isPublished,'Schedule uses unpublished offering');fail(a.assignedSlotIds.every(k=>off.slots.some(s=>s._id===k)),'Schedule slot reference mismatch');if(schedule.state!=='DRAFT')requireComplete(a,off);slots.push(...off.slots.filter(s=>a.assignedSlotIds.includes(s._id)));const course=lookup.Course.get(off.courseId);fail(course.prerequisites.every(p=>student.courseRecords.some(r=>r.courseId===p&&r.status==='completed')),`Unmet scheduled prerequisite ${student.studentNumber} ${course.courseCode}`);}
  fail(!clashes(slots),`Student schedule clash ${student.studentNumber}`);
  const credits=schedule.courseAssignments.reduce((n,a)=>n+lookup.Course.get(lookup.CourseOffering.get(a.courseOfferingId).courseId).creditHours,0);
  const standard=student.currentSemester>=8?24:student.currentSemester===7?28:student.currentSemester>=5?30:34;
  const allowance=student.academicStanding==='probation'?Math.ceil(standard*.75):standard;
  fail(credits<=allowance,`Unapproved credit overload ${student.studentNumber}`);
  if(schedule.standardTemplateId){const t=lookup.StandardScheduleTemplate.get(schedule.standardTemplateId);fail(t.major===student.major&&t.semester===student.currentSemester,'Standard template eligibility mismatch');fail(JSON.stringify(t.courseAssignments.map(a=>[a.courseOfferingId,a.assignedSlotIds]))===JSON.stringify(schedule.courseAssignments.map(a=>[a.courseOfferingId,a.assignedSlotIds])),'Template assignment mismatch');}
 }
 for(const off of data.CourseOffering)for(const slot of off.slots){
  const count=data.Schedule.reduce((n,s)=>n+s.courseAssignments.filter(a=>a.courseOfferingId===off._id&&a.assignedSlotIds.includes(slot._id)).length,0);
  fail(count===slot.assignedStudentCount,'Capacity counter mismatch');fail(count<=slot.maximumCapacity,'Slot overbooked');fail(slot.startTime<slot.endTime,'Invalid slot duration');
 }
 // Shared rooms and instructors must not clash within a term; none are invented to pad cases.
 for(const term of data.AcademicTerm){const slots=data.CourseOffering.filter(o=>o.academicTermId===term._id).flatMap(o=>o.slots);for(let i=0;i<slots.length;i++){const a=slots[i];for(const b of slots.slice(i+1)){if(a.room===b.room||a.instructorIds.some(k=>b.instructorIds.includes(k)))fail(!clashes([a,b]),`Room/instructor clash ${term.academicYear}/${term.season} ${a.room}`);}}fail(term.registrationStartDate<=term.registrationEndDate&&term.termStartDate<=term.teachingStartDate&&term.teachingEndDate<=term.termEndDate&&term.teachingStartDate<=term.teachingEndDate,'Term date ordering');fail(term.advisingDeadline>=term.registrationStartDate&&term.advisingDeadline<=term.termEndDate,'Deadline outside term');}
 checks.push('Academic history totals, GPA/standing, advisor assignments, complete schedules, prerequisites, credit limits, resource clashes and capacity counters pass.');
 for(const pref of data.StudentSchedulingPreference){fail(lookup.Student.get(pref.studentId).studentType==='ADVISING','Preferences require Advising Student');for(const g of pref.preferredGroups){const o=lookup.CourseOffering.get(g.courseOfferingId);fail(o.isPublished&&o.academicTermId===pref.academicTermId&&o.slots.some(s=>s.groupNumber===g.groupNumber),'Invalid preferred group');}}
 for(const wallet of data.StudentWallet){let balance=0;const events=(data.ExtraHoursFinancialRecord??[]).filter(r=>r.walletId===wallet._id&&r.status==='SUCCEEDED'&&r.settlementOption==='WALLET').sort((a,b)=>a.occurredAt.localeCompare(b.occurredAt));for(const e of events){balance+=e.recordType==='REFUND'?e.amount:-e.amount;fail(balance>=0&&balance===e.balanceAfter,'Wallet ledger mismatch');if(e.reversesRecordId){const prior=lookup.ExtraHoursFinancialRecord.get(e.reversesRecordId);fail(prior.status==='SUCCEEDED'&&prior.recordType==='PAYMENT_ATTEMPT'&&prior.studentId===e.studentId&&prior.extraHoursRequestId===e.extraHoursRequestId&&prior.amount===e.amount,'Invalid refund');}}fail(balance===wallet.balance,'Final wallet balance mismatch');}
 for(const req of data.ExtraHoursRequest??[]){fail(lookup.Student.get(req.studentId).academicStanding!=='probation','Extra hours on probation');fail(req.requestedHours===req.requestedCourses.reduce((n,c)=>n+c.requestedHours,0),'Requested hours mismatch');fail(req.approvedTotalCost===req.requestedCourses.reduce((n,c)=>n+c.calculatedCost,0),'Extra cost mismatch');for(const c of req.requestedCourses)fail(c.calculatedCost===c.requestedHours*c.costPerHour&&c.costPerHour===(c.courseCategory==='NEW'?800:1000),'Pricing mismatch');}
 for(const req of data.SlotChangeRequest??[]){const schedule=lookup.Schedule.get(req.scheduleId),off=lookup.CourseOffering.get(req.courseOfferingId);fail(schedule.studentId===req.studentId,'Slot request ownership');const slot=off.slots.find(s=>s._id===req.currentSlotId);fail(slot&&slot.type===req.componentType,'Slot request component');if(req.status==='PENDING')fail(schedule.state==='READY_FOR_STUDENT_REVIEW'&&schedule.courseAssignments.some(a=>a.courseOfferingId===off._id&&a.assignedSlotIds.includes(slot._id)),'Pending slot request outside review state');}
 for(const req of data.MandatoryCourseRemovalRequest??[]){const student=lookup.Student.get(req.studentId);fail(student.studentType==='ADVISING'&&student.courseRecords.some(r=>r.courseId===req.courseId&&['failed','unattended'].includes(r.status)),'Removal must target failed/unattended course');if(req.status==='APPROVED')fail(!data.Schedule.filter(s=>s.studentId===student._id&&s.academicTermId===req.academicTermId).some(s=>s.courseAssignments.some(a=>lookup.CourseOffering.get(a.courseOfferingId).courseId===req.courseId)),'Approved removal still scheduled');}
 for(const n of data.Notification??[]){const schedule=lookup.Schedule.get(n.relatedEntityId),student=lookup.Student.get(schedule.studentId);fail(n.relatedEntityType==='Schedule'&&student.userId===n.recipientUserId,'Notification recipient/source mismatch');fail(schedule.state!=='DRAFT','Hidden schedule notification');fail(n.createdAt>=schedule.createdAt,'Notification before event');fail(n.isRead? n.readAt>=n.createdAt:n.readAt==null,'Notification read state mismatch');}
 checks.push('Preferences, refund/payment ledger, request price calculations and notification ownership/timestamps pass.');
 const {manifest}=buildFixtures();
 fail(data.Student.filter(s=>s.studentType==='ADVISING'&&!manifest.accounts.find(a=>a.studentId===s._id&&a.rawSuppliedGroup)).length>=10,'Minimum independent fictional Advising Students');
 fail(data.User.filter(u=>u.role==='ADVISOR'&&u.advisorMembership.isActive&&u.accountStatus==='ACTIVE').length>=5,'Minimum active Advisors');
 fail(data.Course.filter(c=>c.courseType==='ELECTIVE').length>=10,'Minimum electives');
 for(const c of JSON.parse(fs.readFileSync(root+'sources.json','utf8')).curriculum){const d=lookup.Course.get(id('Course',c.courseCode));fail(d&&d.name===c.name&&d.creditHours===c.creditHours,'Curriculum source drift');fail(JSON.stringify(d.curriculumPlacements.map(p=>[p.faculty,p.major,p.recommendedSemester]))===JSON.stringify(c.curriculumPlacements.map(p=>[p.faculty,p.major,p.recommendedSemester])),'Curriculum placement drift');}
 checks.push('Official coded curriculum and evaluation minimums pass, subject to documented source ambiguities.');
 return {documents:count,checks,counts:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{const report=await validateFixtures();console.log(JSON.stringify(report,null,2));fs.writeFileSync(root+'validation-results.json',JSON.stringify(report,null,2)+'\n');}catch(e){console.error(e.stack);process.exitCode=1;}
}
