import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
export const root=fileURLToPath(new URL('.',import.meta.url));
export const id=(kind,key)=>createHash('sha256').update(`acl-eval-v2:${kind}:${key}`).digest('hex').slice(0,24);
export const at='2026-10-05T10:00:00.000Z';
const sources=JSON.parse(fs.readFileSync(root+'sources.json','utf8'));
export function buildFixtures(){
 const data={}; const add=(model,key,doc)=>{doc={_id:id(model,key),...doc};data[model]??=[];data[model].push(doc);return doc;};
 const stamp=()=>({createdAt:at,updatedAt:at});
 const curriculum=sources.curriculum.map(c=>add('Course',c.courseCode,{...Object.fromEntries(['courseCode','name','creditHours','courseType','curriculumPlacements','offeringSeasons','isEnglishRequirement'].map(k=>[k,c[k]])),prerequisites:c.prerequisiteCodes.map(p=>id('Course',p)),...stamp()}));
 const electiveNames=['Cloud Application Engineering','Applied Machine Learning','Distributed Systems','Mobile Application Design','Information Retrieval','Human Computer Interaction','Computer Audio','Interactive Media','Data Visualization','Secure Software Engineering','Robotics Software','Database Performance'];
 electiveNames.forEach((name,i)=>add('Course',`EVAL${900+i}`,{courseCode:`EVAL${900+i}`,name:`Evaluation Elective: ${name}`,creditHours:4,courseType:'ELECTIVE',curriculumPlacements:['CS','DMET'].flatMap(m=>[9,10].map(s=>({facultyOrMajor:m,recommendedSemester:s}))),offeringSeasons:['WINTER','SPRING','SUMMER'],isEnglishRequirement:false,prerequisites:i%3===0?[id('Course','CSEN301')]:[],...stamp()}));
 // Disposable course records are isolated from curriculum and all dependencies.
 for(const key of ['EDIT','DELETE','UNPUBLISHED','FINANCE'])add('Course',`EVAL${key}`,{courseCode:`EVAL${key}`,name:`Evaluation disposable ${key.toLowerCase()}`,creditHours:2,courseType:'ELECTIVE',curriculumPlacements:[{facultyOrMajor:'CS',recommendedSemester:9}],offeringSeasons:['WINTER'],isEnglishRequirement:false,prerequisites:[],...stamp()});
 const courseByCode=new Map(data.Course.map(c=>[c.courseCode,c]));
 const terms=[];
 for(const year of [2023,2024,2025,2026,2027])for(const season of ['WINTER','SPRING','SUMMER']){
  const next=year+1, winter=season==='WINTER', spring=season==='SPRING';
  const base=winter?`${year}-09`:spring?`${next}-02`:`${next}-07`;
  terms.push(add('AcademicTerm',`${year}:${season}`,{academicYear:`${year}/${next}`,season,registrationStartDate:`${base}-01T00:00:00.000Z`,registrationEndDate:`${base}-14T00:00:00.000Z`,termStartDate:`${base}-15T00:00:00.000Z`,termEndDate:winter?`${next}-01-31T00:00:00.000Z`:spring?`${next}-06-30T00:00:00.000Z`:`${next}-08-31T00:00:00.000Z`,teachingStartDate:`${base}-15T00:00:00.000Z`,teachingEndDate:winter?`${next}-01-15T00:00:00.000Z`:spring?`${next}-06-15T00:00:00.000Z`:`${next}-08-20T00:00:00.000Z`,advisingDeadline:winter?`${year}-11-01T00:00:00.000Z`:`${base}-28T00:00:00.000Z`,wholeScheduleSwapDeadline:winter?`${year}-10-25T00:00:00.000Z`:`${base}-25T00:00:00.000Z`,...stamp()}));
 }
 const term=(y,s)=>terms.find(t=>t.academicYear.startsWith(String(y))&&t.season===s);
 const current=term(2026,'WINTER'),historic=term(2025,'WINTER');
 const staff=[];
 for(let i=1;i<=10;i++)staff.push(add('User',`advisor${i}`,{fullName:`Evaluation Advisor ${i}`,gucEmail:`eval.advisor${i}@guc.edu.eg`,normalizedEmail:`eval.advisor${i}@guc.edu.eg`,role:'ADVISOR',accountStatus:i===10?'INACTIVE':'ACTIVE',advisorMembership:{isActive:i<=8},...stamp()}));
 const coordinator=add('User','coordinator',{fullName:'Evaluation Coordinator',gucEmail:'eval.coordinator@guc.edu.eg',normalizedEmail:'eval.coordinator@guc.edu.eg',role:'COORDINATOR',accountStatus:'ACTIVE',...stamp()});
 add('User','admin',{fullName:'Evaluation Administrator',gucEmail:'eval.admin@guc.edu.eg',normalizedEmail:'eval.admin@guc.edu.eg',role:'ADMINISTRATOR',accountStatus:'ACTIVE',...stamp()});
 const team=[['May Mahmoud Mohamed','may.abdelghafar@student.guc.edu.eg','61-8392','NORMAL','10'],['Salma Hazem Mahgoub','salma.awwad@student.guc.edu.eg','61-2515','NORMAL','10'],['Gina Sherif Magdy','gina.mattar@student.guc.edu.eg','61-1652','NORMAL','T24'],['Karen Osama Behnam Metry Mekhail','Karen.mekhail@student.guc.edu.eg','61-9307','ADVISING','T24'],['Dimyana Ehab Sidrak','dimyana.sidrak@student.guc.edu.eg','61-1966','NORMAL','T24'],['Farida Moustafa Mohamed','farida.saad@student.guc.edu.eg','61-5943','NORMAL','T10'],['Yasmine Ahmed El Sayed','yasmine.ahmed@student.guc.edu.eg','61-1945','ADVISING','T10'],['Yasmin Khaled','yasmin.ali@student.guc.edu.eg','61-3227','NORMAL',null]];
 const students=[],accountMetadata=[];
 const reasons=['PROBATION','MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON','UNATTENDED_COURSES','UNDECLARED_CS_OR_DMET_MAJOR','TRANSFER_FROM_OTHER_MAJOR_OR_UNIVERSITY'];
 const names=['Layla','Omar','Nadia','Samir','Hana','Tarek','Reem','Adam'];
 for(let i=0;i<40;i++){
  const real=i<8, t=real?team[i]:[`${names[(i-8)%8]} Evaluation ${i-7}`,`eval.student${i-7}@student.guc.edu.eg`,`64-${String(20000+i-8)}`,i<28?'ADVISING':'NORMAL',null];
  const [fullName,gucEmail,studentNumber,studentType,rawGroup]=t;
  const user=add('User',gucEmail.toLowerCase(),{fullName,gucEmail,normalizedEmail:gucEmail.toLowerCase(),role:'STUDENT',accountStatus:i===38?'INACTIVE':'ACTIVE',...stamp()});
  const major=real?'CS':i%2?'DMET':'CS',semester=i===39?5:studentType==='NORMAL'||real?7:[5,6,7,9][i%4];
  const reason=studentType==='ADVISING'?reasons[i%5]:null;
  const standing=reason==='PROBATION'?'probation':'good_academic_standing';
  const advisor=studentType==='ADVISING'&&i!==11?staff[i%8]:null;
  const records=[];
  const historyTerms=[term(2023,'WINTER'),term(2023,'SPRING'),term(2024,'WINTER'),term(2024,'SPRING'),term(2025,'WINTER'),term(2025,'SPRING')];
  const relevant=curriculum.filter(c=>c.curriculumPlacements.some(p=>p.facultyOrMajor===major&&p.recommendedSemester<semester));
  for(const c of relevant){
   const sem=Math.min(...c.curriculumPlacements.filter(p=>p.facultyOrMajor===major).map(p=>p.recommendedSemester));
   records.push({courseId:c._id,academicTermId:historyTerms[Math.min(sem-1,5)]._id,status:'completed',grade:['1.3','2.0','2.3'][i%3],attemptType:'REGULAR'});
  }
  // Failure candidates are deliberately independent courses with no prerequisites.
  if(studentType==='ADVISING'){
   const failedCodes=reason==='MORE_THAN_TWO_FAILED_COURSES_IN_A_SEASON'?['CSEN501','CSEN605','MATH501']:['CSEN501'];
   for(const code of failedCodes){
    const rec=records.find(r=>r.courseId===id('Course',code));
    if(rec)Object.assign(rec,{status:'failed',grade:'5.0',academicTermId:historic._id});
    else records.push({courseId:id('Course',code),academicTermId:historic._id,status:'failed',grade:'5.0',attemptType:'REGULAR'});
   }
   if(reason==='UNATTENDED_COURSES'){
    const existing=records.find(r=>r.courseId===id('Course','CSEN605'));
    if(existing)Object.assign(existing,{status:'unattended',grade:null,academicTermId:historic._id});
    else records.push({courseId:id('Course','CSEN605'),academicTermId:historic._id,status:'unattended',grade:null,attemptType:'REGULAR'});
   }
   // Same failed course followed by first/second makeup success: shouldn't remain mandatory.
   const repeated=records.find(r=>r.courseId===id('Course','CSEN102'));
   if(repeated && i%4===0){const old={...repeated,status:'failed',grade:'5.0'};records.unshift(old);repeated.attemptType='FIRST_MAKEUP';}
   if(repeated && i%7===0){if(!records.some(r=>r.courseId===repeated.courseId&&r.status==='failed'&&r.attemptType==='REGULAR'))records.unshift({...repeated,status:'failed',grade:'5.0',attemptType:'REGULAR'});records.unshift({...repeated,status:'failed',grade:'5.0',attemptType:'FIRST_MAKEUP'});repeated.attemptType='SECOND_MAKEUP';}
  }
  // Remove completed downstream courses whose prerequisites are failed or missing.
  let changed=true;while(changed){changed=false;for(let k=records.length-1;k>=0;k--){const r=records[k],c=curriculum.find(x=>x._id===r.courseId);if(r.status==='completed'&&c?.prerequisites.some(p=>!records.some(x=>x.courseId===p&&x.status==='completed'))){records.splice(k,1);changed=true;}}}
  if(i===6){const german=records.find(r=>r.courseId===id('Course','DE101'));if(german){records.unshift({...german,status:'failed',grade:'5.0'});german.academicTermId=term(2023,'SUMMER')._id;german.attemptType='FIRST_MAKEUP';}}
  const completed=new Set(records.filter(r=>r.status==='completed').map(r=>r.courseId));
  const completedHours=[...completed].reduce((sum,k)=>sum+data.Course.find(c=>c._id===k).creditHours,0);
  const student=add('Student',gucEmail.toLowerCase(),{userId:user._id,studentNumber,studentType,faculty:'MET',major,currentSemester:semester,enrollmentStatus:i===37?'inactive':'active',academicStanding:standing,assignedAdvisorId:advisor?advisor._id:null,advisorHistory:advisor?[{advisorId:advisor._id,assignedAt:'2026-09-20T10:00:00.000Z',unassignedAt:null}]:[],advisingReason:reason,workflowStatus:'not_started',blockingStep:null,workflowLastUpdatedAt:at,completedHours,gpa:standing==='probation'?(i===10?3.7:3.9):[1.8,2.6,3.2,3.69][i%4],courseRecords:records,academicStandingHistory:historyTerms.slice(-2).map(h=>({academicTermId:h._id,standing,assessedAt:h.termEndDate})),...stamp()});
  if(i===8&&advisor){student.advisorHistory.unshift({advisorId:staff[7]._id,assignedAt:'2026-09-01T10:00:00.000Z',unassignedAt:'2026-09-20T10:00:00.000Z'});}
  students.push(student);accountMetadata.push({userId:user._id,studentId:student._id,fullName,gucEmail,studentNumber,studentType,major,semester,rawSuppliedGroup:rawGroup,fictionalAcademicData:true,fixtureGroup:studentType==='NORMAL'? (rawGroup?.includes('24')?24:10):null});
 }
 const instructors=[];for(let i=0;i<data.Course.length*3;i++)instructors.push(add('Instructor',i,{fullName:`Evaluation Instructor ${i+1}`}));
 const offerings=new Map();
 for(const academicTerm of [historic,current,term(2026,'SPRING')]){
  for(const course of data.Course.filter(c=>!['EVALEDIT','EVALDELETE'].includes(c.courseCode))){
   // Repeat offerings exist for failed-course mandatory candidates in Winter.
   if(!course.offeringSeasons.includes(academicTerm.season)&&!['CSEN501','CSEN605','MATH501'].includes(course.courseCode))continue;
   const src=sources.curriculum.find(c=>c.courseCode===course.courseCode), components=src?.components??[2,2,0];
   const index=data.Course.indexOf(course),slots=[];
   for(const groupNumber of [10,24,30]){
    let componentIndex=0;
    for(const [type,hours] of ['LECTURE','TUTORIAL','LAB'].map((t,j)=>[t,components[j]])){
     // 3-hour components use two slots (2h + 1h); workbook note is kept in provenance.
     for(let occurrence=0;occurrence<Math.ceil(hours/2);occurrence++){
      const n=componentIndex++, block=n%4, day=1+((Math.floor(n/4)+index)%5);
      const hour=8+block*2, duration=Math.min(2,hours-occurrence*2);
      slots.push({_id:id('slot',`${academicTerm._id}:${course.courseCode}:${groupNumber}:${type}:${occurrence}`),type,groupNumber,instructorIds:[instructors[index*3+[10,24,30].indexOf(groupNumber)]._id],day,startTime:`${String(hour).padStart(2,'0')}:00`,endTime:`${String(hour+duration).padStart(2,'0')}:00`,room:`EVAL-${course.courseCode}-${groupNumber}-${type}-${occurrence}`,maximumCapacity:40,assignedStudentCount:0});
     }
    }
   }
   const o=add('CourseOffering',`${academicTerm._id}:${course.courseCode}`,{courseId:course._id,academicTermId:academicTerm._id,eligibleGroups:course.curriculumPlacements.map(p=>({major:p.facultyOrMajor,semester:p.recommendedSemester})),isPublished:course.courseCode!=='EVALUNPUBLISHED',slots,...stamp()});offerings.set(`${academicTerm._id}:${course.courseCode}`,o);
  }
 }
 // Dedicated non-overlapping complete semester-7 schedules. Same subjects in groups 10/24.
 const normalCodes=['CSEN701','DMET502','CSEN703','CSEN702','CSEN704'];
 const dmetCodes=['CSEN701','DMET702','DMET703','DMET704','DMET706'];
 for(const [major,codes] of [['CS',normalCodes],['DMET',dmetCodes]]){
  let offset=0;
  for(const code of codes){
   const off=offerings.get(`${current._id}:${code}`);
   // CS and DMET share CSEN701, reuse its same slots and offset.
   for(const g of [10,24,30]){
    const slots=off.slots.filter(s=>s.groupNumber===g);
    slots.forEach((s,j)=>{const n=offset+j, day=1+Math.floor(n/4), start=8+(n%4)*2; s.day=day;s.startTime=`${String(start).padStart(2,'0')}:00`;const src=sources.curriculum.find(c=>c.courseCode===code); const total=src.components[['LECTURE','TUTORIAL','LAB'].indexOf(s.type)];const same=slots.filter(x=>x.type===s.type);const duration=(total%2&&s===same.at(-1))?1:2;s.endTime=`${String(start+duration).padStart(2,'0')}:00`;});
   }
   offset+=off.slots.filter(s=>s.groupNumber===10).length;
  }
 }
 const assignment=(code,group)=>{const off=offerings.get(`${current._id}:${code}`);return {courseOfferingId:off._id,assignedSlotIds:off.slots.filter(s=>s.groupNumber===group).map(s=>s._id)};};
 const templates={};
 for(const [major,codes] of [['CS',normalCodes],['DMET',dmetCodes]])for(const group of [10,24]){
  const template=add('StandardScheduleTemplate',`${major}:${group}`,{academicTermId:current._id,major,semester:7,studyGroupNumber:group,publicationStatus:'PUBLISHED',courseAssignments:codes.map(c=>assignment(c,group)),...stamp()});templates[`${major}:${group}`]=template;
 }
 add('StandardScheduleTemplate','draft',{academicTermId:current._id,major:'CS',semester:7,studyGroupNumber:30,publicationStatus:'DRAFT',courseAssignments:normalCodes.map(c=>assignment(c,30)),...stamp()});
 // Complete DMET semester-5 group40 has no same-subject destination: valid empty swap case.
 const singleCodes=['MATH501','DMET501','CSEN501','CSEN503','CSEN605','DMET502'];let singleOffset=0;
 for(const code of singleCodes){const off=offerings.get(`${current._id}:${code}`),teacher=add('Instructor',`${code}:40`,{fullName:`Evaluation ${code} group40 Instructor`});const original=off.slots.filter(s=>s.groupNumber===10);for(const [j,slot] of original.entries()){const n=singleOffset+j,hr=8+(n%4)*2;off.slots.push({...slot,_id:id('slot',`${current._id}:${code}:40:${j}`),groupNumber:40,instructorIds:[teacher._id],day:1+Math.floor(n/4),startTime:`${String(hr).padStart(2,'0')}:00`,endTime:`${String(hr+2).padStart(2,'0')}:00`,room:`EVAL-${code}-40-${j}`,assignedStudentCount:0,maximumCapacity:40});}singleOffset+=original.length;}
 templates['DMET:40']=add('StandardScheduleTemplate','DMET:40',{academicTermId:current._id,major:'DMET',semester:5,studyGroupNumber:40,publicationStatus:'PUBLISHED',courseAssignments:singleCodes.map(c=>assignment(c,40)),...stamp()});
 for(const [i,student] of students.entries()){
  const meta=accountMetadata[i],normal=student.studentType==='NORMAL';
  let codes,state,template=null;
  if(normal){student.currentSemester=i===39?5:7;meta.semester=student.currentSemester;if(i===39)meta.fixtureGroup=40;codes=i===39?singleCodes:student.major==='CS'?normalCodes:dmetCodes;template=templates[`${student.major}:${meta.fixtureGroup}`];state='PROCESSED';}
  else{
   if(i===11){student.blockingStep='advisor_assignment';continue;}
   // Small coherent mandatory-only schedules, never claim to implement draft generation.
   codes=[...new Set(student.courseRecords.filter(r=>['failed','unattended'].includes(r.status)).map(r=>data.Course.find(c=>c._id===r.courseId).courseCode))].filter(c=>!student.courseRecords.some(r=>r.courseId===id('Course',c)&&r.status==='completed'));
   state=i===3?'PROCESSED':i===6?'READY_FOR_STUDENT_REVIEW':i%3===0?'DRAFT':i%3===1?'READY_FOR_STUDENT_REVIEW':'PROCESSED';
  }
  // Give mandatory candidates independent days/time positions within these small schedules.
  if(!normal){for(const code of codes){const off=offerings.get(`${current._id}:${code}`);let n=0;for(const s of off.slots.filter(s=>s.groupNumber===30)){s.day=1+['CSEN501','CSEN605','MATH501'].indexOf(code);const hr=8+(n++%4)*2;s.startTime=`${String(hr).padStart(2,'0')}:00`;s.endTime=`${String(hr+2).padStart(2,'0')}:00`;}}}
  const assignments=codes.map(c=>({...assignment(c,normal?meta.fixtureGroup:30),selectionType:'MANDATORY',addedByExtraHoursRequestId:null}));
  const schedule=add('Schedule',student._id,{studentId:student._id,academicTermId:current._id,scheduleType:normal?'STANDARD':'ADVISING',state,version:1,standardTemplateId:template?template._id:null,courseAssignments:assignments,...stamp()});
  student.workflowStatus=normal?'schedule_assigned':state==='DRAFT'?'draft':state==='PROCESSED'?'processed':'ready_for_student_review';
  student.blockingStep=state==='DRAFT'?'schedule_validation':null;if(state==='DRAFT'&&assignments.length)assignments[0].assignedSlotIds.pop();
  // Historic completed schedule to test closed deadline paths and no eligible swap destinations.
  if(i===0){const off=offerings.get(`${historic._id}:CSEN701`);add('Schedule',`${student._id}:historic`,{studentId:student._id,academicTermId:historic._id,scheduleType:'STANDARD',state:'PROCESSED',version:1,standardTemplateId:null,courseAssignments:[{courseOfferingId:off._id,assignedSlotIds:off.slots.filter(s=>s.groupNumber===10).map(s=>s._id),selectionType:'MANDATORY'}],...stamp()});}
  if(!normal&&i%2===0)add('StudentSchedulingPreference',student._id,{studentId:student._id,academicTermId:current._id,preferredDays:[1,2],avoidedDays:[5],preferredTimeRanges:[{startTime:480,endTime:720}],avoidedTimeRanges:[{startTime:960,endTime:1080}],preferredGroups:[{courseOfferingId:offerings.get(`${current._id}:CSEN501`)._id,groupNumber:30}],desiredDaysOff:[5],priorityOrder:['DESIRED_DAYS_OFF','PREFERRED_TIME_RANGES','PREFERRED_GROUPS'],note:'Fictional evaluation preference; academic constraints take precedence.',submittedAt:at,updatedAt:at});
  if(!normal)add('StudentWallet',student._id,{studentId:student._id,balance:0,updatedAt:at});
 }
 // Canonical balance history: gateway payment -> refund credit -> wallet payment -> refund.
 // Historic supporting requests use one extra NEW 2-hour course, ≤ standard+3 and ≤34.
 for(const [n,i] of [3,6,8,12].entries()){
  const student=students[i];if(student.academicStanding==='probation')continue;
  const wallet=data.StudentWallet.find(w=>w.studentId===student._id);
  const course=courseByCode.get('EVALFINANCE');const cost=1600;
  const makeRequest=(suffix,option,status)=>add('ExtraHoursRequest',`${student._id}:${suffix}`,{studentId:student._id,academicTermId:historic._id,requestedByUserId:student.assignedAdvisorId,requestedCourses:[{courseId:course._id,requestedHours:2,courseCategory:'NEW',costPerHour:800,calculatedCost:cost}],requestedHours:2,eligibilitySnapshot:{eligible:true,checks:{fixture:true,graduatingWithinOneYear:false,probation:false,standardAllowance:student.currentSemester>=8?24:student.currentSemester>=7?28:student.currentSemester>=5?30:34,selectedBaseHours:20,requestedTotalHours:22}},approvedTotalCost:cost,requestStatus:'CANCELLED',coordinatorDecision:'APPROVED',respondedByUserId:coordinator._id,respondedAt:'2026-01-02T10:00:00.000Z',responseNote:'Fictional approved two-hour evaluation charge.',settlementOption:option,settlementStatus:status,submittedAt:'2026-01-01T10:00:00.000Z',updatedAt:at,statusHistory:[{eventType:'COORDINATOR_DECISION',value:'APPROVED',changedByUserId:coordinator._id,changedAt:'2026-01-02T10:00:00.000Z',note:'Approved fictional charge.'},{eventType:'REQUEST_STATUS',value:'CANCELLED',changedByUserId:coordinator._id,changedAt:'2026-01-04T10:00:00.000Z',note:'Cancelled before schedule addition; retain reversal history.'}]});
  const gateway=makeRequest('gateway','PAYMENT_GATEWAY','REFUNDED');
  const payment=add('ExtraHoursFinancialRecord',`${i}:gateway`,{studentId:student._id,extraHoursRequestId:gateway._id,walletId:null,recordType:'PAYMENT_ATTEMPT',status:'SUCCEEDED',settlementOption:'PAYMENT_GATEWAY',amount:cost,transactionReference:`EVAL-GATEWAY-${i}`,balanceAfter:null,occurredAt:'2026-01-03T10:00:00.000Z',createdAt:'2026-01-03T10:00:00.000Z'});
  const refund=add('ExtraHoursFinancialRecord',`${i}:credit`,{studentId:student._id,extraHoursRequestId:gateway._id,walletId:wallet._id,recordType:'REFUND',status:'SUCCEEDED',settlementOption:'WALLET',amount:cost,transactionReference:`EVAL-REFUND-${i}-1`,balanceAfter:cost,reversesRecordId:payment._id,reversalRequestedByUserId:coordinator._id,reversalRequestedAt:'2026-01-04T10:00:00.000Z',reversalReason:'Cancelled unapplied extra course',reversalProcessedByUserId:coordinator._id,reversalProcessedAt:'2026-01-05T10:00:00.000Z',occurredAt:'2026-01-05T10:00:00.000Z',createdAt:'2026-01-05T10:00:00.000Z'});
  if(n%2===0){const request=makeRequest('wallet','WALLET','REFUNDED');const debit=add('ExtraHoursFinancialRecord',`${i}:debit`,{studentId:student._id,extraHoursRequestId:request._id,walletId:wallet._id,recordType:'PAYMENT_ATTEMPT',status:'SUCCEEDED',settlementOption:'WALLET',amount:cost,transactionReference:`EVAL-WALLET-${i}`,balanceAfter:0,occurredAt:'2026-01-06T10:00:00.000Z',createdAt:'2026-01-06T10:00:00.000Z'});add('ExtraHoursFinancialRecord',`${i}:refund2`,{...refund,_id:id('ExtraHoursFinancialRecord',`${i}:refund2`),extraHoursRequestId:request._id,transactionReference:`EVAL-REFUND-${i}-2`,reversesRecordId:debit._id,occurredAt:'2026-01-08T10:00:00.000Z',createdAt:'2026-01-08T10:00:00.000Z',reversalRequestedAt:'2026-01-07T10:00:00.000Z',reversalProcessedAt:'2026-01-08T10:00:00.000Z'});}
  wallet.balance=cost;
 }
 // Supporting future request documents are used by implemented Sprint 1 pending filters.
 for(const [i,status] of [[8,'PENDING'],[6,'REJECTED'],[12,'APPROVED']]){
  const student=students[i],code=i===12?'CSEN605':'CSEN501';
  add('MandatoryCourseRemovalRequest',student._id,{studentId:student._id,courseId:id('Course',code),academicTermId:current._id,requestedByUserId:student.assignedAdvisorId,reason:'First makeup eligibility; defer mandatory designation pending examination.',status,responseNote:status==='PENDING'?null:'Fictional Coordinator decision for filter and candidate evaluation.',respondedByUserId:status==='PENDING'?null:coordinator._id,respondedAt:status==='PENDING'?null:at,submittedAt:'2026-10-04T10:00:00.000Z',updatedAt:at});
  if(status==='APPROVED'){const schedule=data.Schedule.find(s=>s.studentId===student._id);schedule.courseAssignments=schedule.courseAssignments.filter(a=>a.courseOfferingId!==offerings.get(`${current._id}:${code}`)._id);}
 }
 for(const [i,status] of [[13,'PENDING'],[19,'REJECTED'],[16,'WITHDRAWN']]){
  const student=students[i],schedule=data.Schedule.find(s=>s.studentId===student._id),a=schedule.courseAssignments[0],off=data.CourseOffering.find(o=>o._id===a.courseOfferingId),slot=off.slots.find(s=>s._id===a.assignedSlotIds[0]);
  add('SlotChangeRequest',student._id,{studentId:student._id,scheduleId:schedule._id,courseOfferingId:off._id,componentType:slot.type,currentSlotId:slot._id,preferenceNote:'Prefer a later group if capacity and clashes permit.',status,replacementSlotId:null,responseNote:status==='REJECTED'?'No compatible alternative in this fictional case.':null,respondedByUserId:status==='REJECTED'?student.assignedAdvisorId:null,respondedAt:status==='REJECTED'?at:null,submittedAt:'2026-10-04T10:00:00.000Z',withdrawnAt:status==='WITHDRAWN'?at:null,updatedAt:at});
  if(status==='PENDING'){student.workflowStatus='change_request_pending';student.blockingStep='slot_change_request';}
 }
 // Source event producers are absent: only existing draft's SCHEDULE_UPDATE type is reused.
 // These are explicitly synthetic read/ownership fixtures; no producer functionality is asserted.
 for(const [i,schedule] of data.Schedule.entries()){
  if(schedule.state==='DRAFT'||i%5===0)continue;
  const student=students.find(s=>s._id===schedule.studentId);
  for(let n=0;n<2;n++)add('Notification',`${schedule._id}:${n}`,{recipientUserId:student.userId,type:'SCHEDULE_UPDATE',message:`Fictional evaluation event: your ${schedule.state==='PROCESSED'?'processed schedule':'schedule ready for review'} is available.`,relatedEntityType:'Schedule',relatedEntityId:schedule._id,channel:'IN_APP',deliveryStatus:'sent',scheduledFor:null,sentAt:`2026-10-0${5+n}T10:00:00.000Z`,isRead:n===0,readAt:n===0?'2026-10-05T11:00:00.000Z':null,dedupeKey:`eval:${schedule._id}:${n}`,createdAt:`2026-10-0${5+n}T10:00:00.000Z`});
 }
 // Capacity is derived from every persisted schedule reservation, including draft reservations.
 for(const off of data.CourseOffering)for(const slot of off.slots)slot.assignedStudentCount=data.Schedule.reduce((sum,s)=>sum+s.courseAssignments.filter(a=>a.courseOfferingId===off._id&&a.assignedSlotIds.includes(slot._id)).length,0);
 const zero=data.CourseOffering.find(o=>o.academicTermId===current._id&&o.courseId===id('Course','EVALUNPUBLISHED'));zero.slots[0].maximumCapacity=0;
 // A real full-capacity assigned slot, and another with one seat remaining.
 const used=data.CourseOffering.filter(o=>o.academicTermId===current._id).flatMap(o=>o.slots).filter(s=>s.assignedStudentCount>0);
 used[0].maximumCapacity=used[0].assignedStudentCount;used[1].maximumCapacity=used[1].assignedStudentCount+1;
 // Every unseeded model is intentionally enumerated, with reason in model inventory.
 const counts=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]));
 const manifest={version:2,referenceDate:'2026-10-09',fixedTimestamp:at,counts,keys:{currentTermId:current._id,historicTermId:historic._id,futureTermId:term(2026,'SPRING')._id,adminUserId:id('User','admin'),coordinatorUserId:coordinator._id,advisor1UserId:staff[0]._id,disposableCourseId:id('Course','EVALDELETE'),editableCourseId:id('Course','EVALEDIT'),unpublishedOfferingId:offerings.get(`${current._id}:EVALUNPUBLISHED`)._id,fullSlotId:used[0]._id,oneSeatSlotId:used[1]._id},accounts:accountMetadata,staff:data.User.filter(u=>u.role!=='STUDENT').map(u=>({_id:u._id,email:u.gucEmail,role:u.role,accountStatus:u.accountStatus,membership:u.advisorMembership?.isActive??null})),approvalRequired:['DMET502 credit hours conflict: provisional 6','T10/T24 raw groups preserved; normal templates provisionally use 10/24','No canonical notification event type registry or producer; SCHEDULE_UPDATE read fixtures only','Course offering seasons inferred from recommended semesters, language seasons provisional','Seminar xxxx has no unique code; not instantiated; bachelor project lacks Course code']};
 return {data,manifest};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const result=buildFixtures();fs.writeFileSync(root+'fixtures.json',JSON.stringify(result.data,null,2)+'\n');fs.writeFileSync(root+'manifest.json',JSON.stringify(result.manifest,null,2)+'\n');console.log(result.manifest.counts);
}
