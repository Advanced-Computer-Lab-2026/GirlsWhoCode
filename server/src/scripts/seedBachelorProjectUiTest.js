import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Schedule } from '../models/Schedule.js';

const uri = process.env.REQ58_TEST_MONGO_URI;
const password = process.env.REQ58_TEST_PASSWORD || 'Req58Demo123!';
const dbName = 'acl_req58_ui_test';
if (!uri) throw new Error('Set REQ58_TEST_MONGO_URI to a separate MongoDB URI whose database is acl_req58_ui_test');
const parsed = new URL(uri);
if (parsed.pathname.replace(/^\//, '') !== dbName) throw new Error(`Refusing to seed: URI database must be ${dbName}`);
if (process.env.MONGO_URI === uri) throw new Error('Refusing to seed: test URI equals main MONGO_URI');

const now = new Date();
const terms = ['WINTER','SPRING'];
const required = Array.from({length: 6}, (_, sem) => Array.from({length: 3}, (_, i) => ({code:`CSEN${sem + 1}${String(i + 1).padStart(2,'0')}`, name:`Semester ${sem+1} Core ${i+1}`, semester:sem+1}))).flat();
const english = [{code:'ENG101',name:'English 1'}, {code:'ENG201',name:'English 2'}, {code:'RPW401',name:'Research Paper Writing'}];
const extras = [
  ['CSEN701','Advanced Core A','CORE',4], ['CSEN702','Advanced Core B','CORE',4], ['CSEN703','Advanced Core C','CORE',4],
  ['DE303','German 3','HUMA',4], ['DE404','German 4','HUMA',4], ['SEM701','Seminar','HUMA',2],
  ['MGT701','Introduction to Management','HUMA',3], ['PM701','Project Management','HUMA',3],
];
const scenarios = [
  ['Salma Ahmed','ALL_COMPLETE',[],[],'ELIGIBLE'],
  ['Omar Khaled','ONE_FAILED',['CSEN101'],[],'ELIGIBLE'],
  ['Nour Mohamed','TWO_FAILED',['CSEN101','CSEN201'],[],'ELIGIBLE'],
  ['Youssef Ali','THREE_FAILED',['CSEN101','CSEN201','CSEN301'],[],'INELIGIBLE'],
  ['Farah Ibrahim','MISSING_RPW',[],['RPW401'],'INELIGIBLE'],
  ['Adam Mostafa','FAILED_ENGLISH',['ENG201'],[],'INELIGIBLE'],
  ['Laila Samir','UNATTENDED_CORE',[],['CSEN301'],'INELIGIBLE'],
  ['Hana Tarek','TWO_FAILED_MISSING_RPW',['CSEN101','CSEN201'],['RPW401'],'INELIGIBLE'],
  ['Ziad Mahmoud','PROJECT_ONLY',[],[],'ELIGIBLE'],
  ['Malak Sherif','FOUR_ADDITIONAL_COURSES',[],[],'ELIGIBLE'],
  ['Yara Fathy','WINTER_PROJECT',[],[],'ELIGIBLE'],
  ['Amir Nabil','SPRING_PROJECT',[],[],'ELIGIBLE'],
];

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
try {
  if (mongoose.connection.name !== dbName) throw new Error('Connected to wrong database');
  const hash = await bcrypt.hash(password, 10);
  
async function user(name, email, role) {
  let account = await User.findOne({
    normalizedEmail: email,
  });

  if (!account) {
    account = new User();
  }

  account.fullName = name;
  account.gucEmail = email;
  account.normalizedEmail = email;
  account.passwordHash = hash;
  account.role = role;
  account.accountStatus = "ACTIVE";

  if (role === "ADVISOR") {
    account.advisorMembership = {
      isActive: true,
    };
  } else {
    account.advisorMembership = undefined;
  }

  await account.save();

  return account;
}

  const advisor = await user('Mona Adel (Req58 Advisor)','req58.advisor@guc.edu.eg','ADVISOR');
  await user('Karim Hassan (Req58 Coordinator)','req58.coordinator@guc.edu.eg','COORDINATOR');
  const courseMap = new Map();
  async function course(code,name,creditHours,courseType,placements=[],isEnglishRequirement=false) {
    const doc=await Course.findOneAndUpdate({courseCode:code},{$set:{courseCode:code,name,creditHours,courseType,curriculumPlacements:placements,offeringSeasons:terms,isEnglishRequirement,prerequisites:[]}}, {upsert:true,new:true,runValidators:true});
    courseMap.set(code,doc); return doc;
  }
  for(const c of required) await course(c.code,c.name,4,'CORE',[{faculty:'MET',major:'CSEN',recommendedSemester:c.semester}]);
  for(const c of english) await course(c.code,c.name,2,'CORE',[],true);
  const project=await course('BACH001','Bachelor Project',2,'CORE');
  for(const [code,name,type,hours] of extras) await course(code,name,hours,type);
  const termMap = new Map();
  for(const season of terms) {
    const spring=season==='SPRING';
    const term=await AcademicTerm.findOneAndUpdate({academicYear:'2026/2027',season},{$set:{academicYear:'2026/2027',season,registrationStartDate:new Date('2026-10-01'),registrationEndDate:new Date(spring?'2027-02-20':'2027-01-05'),termStartDate:new Date(spring?'2027-03-01':'2027-01-10'),termEndDate:new Date(spring?'2027-06-20':'2027-02-20'),teachingStartDate:new Date(spring?'2027-03-01':'2027-01-10'),teachingEndDate:new Date(spring?'2027-06-15':'2027-02-15'),advisingDeadline:new Date(spring?'2027-02-25':'2027-01-05'),wholeScheduleSwapDeadline:new Date(spring?'2027-03-05':'2027-01-15')}},{upsert:true,new:true,runValidators:true});
    termMap.set(season,term);
    for(const c of [project,...extras.map(([code])=>courseMap.get(code))]) await CourseOffering.findOneAndUpdate({courseId:c._id,academicTermId:term._id},{$set:{courseId:c._id,academicTermId:term._id,isPublished:true,eligibleGroups:[{major:'CSEN',semester:7}],slots:[]}},{upsert:true,new:true,runValidators:true});
  }
  for(let i=0;i<scenarios.length;i++) {
    const [name,scenario,failed,unattended,expected]=scenarios[i];
    const account=await user(name,`req58.student${String(i+1).padStart(2,'0')}@student.guc.edu.eg`,'STUDENT');
    const courseRecords=[...required.map(x=>x.code),...english.map(x=>x.code)].filter(code=>!unattended.includes(code)).map(code=>({courseId:courseMap.get(code)._id,academicTermId:termMap.get('WINTER')._id,status:failed.includes(code)?'failed':'completed',grade:failed.includes(code)?'F':'B',attemptType:'REGULAR'}));
    const student=await Student.findOneAndUpdate({studentNumber:`BPTEST${String(i+1).padStart(3,'0')}`},{$set:{userId:account._id,studentNumber:`BPTEST${String(i+1).padStart(3,'0')}`,studentType:'ADVISING',faculty:'MET',major:'CSEN',currentSemester:7,enrollmentStatus:'active',academicStanding:'good_academic_standing',assignedAdvisorId:advisor._id,advisorHistory:[{advisorId:advisor._id,assignedAt:now}],advisingReason:null,workflowStatus:'draft',blockingStep:null,workflowLastUpdatedAt:now,completedHours:110,gpa:2.7,courseRecords,academicStandingHistory:[]}},{upsert:true,new:true,runValidators:true});
    for(const term of termMap.values()) await Schedule.findOneAndUpdate({studentId:student._id,academicTermId:term._id},{$setOnInsert:{studentId:student._id,academicTermId:term._id,scheduleType:'ADVISING',state:'DRAFT',version:0,courseAssignments:[]}},{upsert:true,new:true,runValidators:true});
    console.log(`${student.studentNumber} ${name} | ${scenario} | expected ${expected}`);
  }
  console.log(`\nSeed complete in isolated database ${dbName}. Login: req58.advisor@guc.edu.eg / ${password}`);
  console.log('Coordinator: req58.coordinator@guc.edu.eg');
  console.log('Use this database URI for the backend server while testing. Do NOT point production at it.');
} finally { await mongoose.disconnect(); }
