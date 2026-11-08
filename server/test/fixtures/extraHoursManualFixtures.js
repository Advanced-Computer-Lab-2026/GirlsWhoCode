// Optional manual-test fixture entry point. Never reads .env, never resets data,
// and refuses any host/database except this named local replica-set database.
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../../src/models/User.js';
import { Student } from '../../src/models/Student.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { Course } from '../../src/models/Course.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { Schedule } from '../../src/models/Schedule.js';
import { GraduationPlan } from '../../src/models/graduationPlan.js';

const uri = process.argv[2];
const permitted = /^mongodb:\/\/(127\.0\.0\.1|localhost):27017\/acl_req83_88_manual\?replicaSet=[A-Za-z0-9_-]+$/;
if (!uri || !permitted.test(uri)) {
  console.error('Refusing connection. Supply mongodb://127.0.0.1:27017/acl_req83_88_manual?replicaSet=rs0 (or localhost and your replica-set name). No Atlas URI is permitted.');
  process.exitCode = 1;
} else {
  const id = suffix => new mongoose.Types.ObjectId(`8300880000000000${suffix.toString(16).padStart(8, '0')}`);
  const now = new Date();
  const password = 'Req83-88-LocalOnly!'; // Disposable local fixture accounts only.
  async function insert(Model, key, value) {
    if (await Model.exists({ _id: key })) return; // Reruns preserve manual-test changes.
    await Model.create({ _id: key, ...value });
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName) throw new Error('A local Mongo replica set is required; no fixtures written.');
    const passwordHash = await bcrypt.hash(password, 10);
    const accounts = [
      [1,'Advisor A','req83.advisor@guc.edu.eg','ADVISOR'],
      [2,'Advisor B','req83.other-advisor@guc.edu.eg','ADVISOR'],
      [3,'Coordinator','req83.coordinator@guc.edu.eg','COORDINATOR'],
      [4,'Standard student','req83.student@student.guc.edu.eg','STUDENT'],
      [5,'Probation student','req83.probation@student.guc.edu.eg','STUDENT'],
      [6,'Accepted-plan student','req83.plan@student.guc.edu.eg','STUDENT'],
      [7,'Other advising student','req83.other@student.guc.edu.eg','STUDENT'],
    ];
    for (const [number, label, gucEmail, role] of accounts) await insert(User,id(number),{
      fullName:`Req83 ${label}`,gucEmail,normalizedEmail:gucEmail,passwordHash,role,accountStatus:'ACTIVE',
      ...(role==='ADVISOR'?{advisorMembership:{isActive:true}}:{}),
    });
    const start = new Date(now.getTime() - 7 * 86400000), end = new Date(now.getTime() + 120 * 86400000);
    await insert(AcademicTerm,id(10),{academicYear:'2026/2027',season:'WINTER',registrationStartDate:start,registrationEndDate:end,
      termStartDate:start,termEndDate:end,teachingStartDate:start,teachingEndDate:end,advisingDeadline:end,wholeScheduleSwapDeadline:end});
    for (let index=0;index<11;index++) {
      const hours=index<8?3:index===8?2:index===9?1:4;
      await insert(Course,id(100+index),{courseCode:`REQ83C${index}`,name:index<8?`Req83 baseline ${index+1}`:index===8?'Req83 new course (2h)':index===9?'Req83 repeated course (1h)':'Req83 exception test (4h)',
        creditHours:hours,courseType:'CORE',curriculumPlacements:[{faculty:'MET',major:'CS',recommendedSemester:5}],offeringSeasons:['WINTER'],isEnglishRequirement:false,prerequisites:[]});
      await insert(CourseOffering,id(200+index),{courseId:id(100+index),academicTermId:id(10),eligibleGroups:[],isPublished:true,slots:[]});
    }
    for(const [number,userNumber,studentNumber,gpa,assignedAdvisor] of [[20,4,'83-00001',2,1],[21,5,'83-00002',3.8,1],[22,6,'83-00003',2,1],[23,7,'83-00004',2,2]]) {
      await insert(Student,id(number),{userId:id(userNumber),studentNumber,studentType:'ADVISING',faculty:'MET',major:'CS',currentSemester:8,
        enrollmentStatus:'active',academicStanding:gpa>=3.7?'probation':'good_academic_standing',assignedAdvisorId:id(assignedAdvisor),
        advisingReason:gpa>=3.7?'PROBATION':'UNATTENDED_COURSES',workflowStatus:'draft',workflowLastUpdatedAt:now,completedHours:120,gpa,
        courseRecords:[{courseId:id(109),academicTermId:id(10),status:'failed',grade:'F',attemptType:'REGULAR'}]});
      await insert(Schedule,id(300+number),{studentId:id(number),academicTermId:id(10),scheduleType:'ADVISING',state:'DRAFT',version:0,
        courseAssignments:Array.from({length:8},(_,index)=>({courseOfferingId:id(200+index),assignedSlotIds:[],selectionType:'NON_MANDATORY'}))});
    }
    // Represents evidence supplied by Req113; it does not implement acceptance.
    await insert(GraduationPlan,id(400),{studentId:id(22),createdByAdvisorId:id(1),status:'ACCEPTED',coordinatorDecision:'ACCEPTED',submittedAt:now,
      respondedByUserId:id(3),respondedAt:now,responseNote:'Local fixture representing a Coordinator-accepted plan; applicability policy remains unresolved.',
      courseAssignments:[{courseId:id(110),targetAcademicTermId:id(10),fulfillmentType:'COURSE'}],
      decisionHistory:[{decision:'ACCEPTED',responseNote:'Local test evidence only.',respondedByUserId:id(3),respondedAt:now}]});
    console.log('Local fixtures ready. Existing fixtures were preserved. No request/settlement was created.');
    console.log(`Disposable local password: ${password}`);
    for(const [,label,email] of accounts) console.log(`${label}: ${email}`);
    for(const number of [20,21,22,23])console.log(`Student ${number}: ${id(number)}`);
    console.log(`Term: ${id(10)}`);
  } catch(error) { console.error(error.message);process.exitCode=1; }
  finally { await mongoose.disconnect(); }
}
