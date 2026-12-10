import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { StudentFutureProfile } from '../models/StudentFutureProfile.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';
import {
  listPublishedFuturePathways,
  listStudentOpportunities,
  setPathwayAdvisorSharing,
  setSavedFuturePathway,
  updateStudentFuturePreferences,
  updateStudentOpportunityTracker,
} from '../services/gucFuturesService.js';
import '../models/CourseOffering.js';

const demoDatabase = 'guc_futures_demo';
const preferences = {
  industries: ['Technology', 'Research'],
  locations: ['Egypt', 'Germany'],
  workMode: 'HYBRID',
  postgraduateInterest: true,
  sustainableWeeklyHours: 8,
};

async function run() {
  const [normalNumber, advisingNumber] = process.argv.slice(2);
  if (!normalNumber || !advisingNumber || normalNumber === advisingNumber) {
    throw new Error('Pass two synthetic student numbers in order: normal student, advising student.');
  }
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  if (mongoose.connection.name !== demoDatabase) throw new Error(`Use a dedicated database named ${demoDatabase}.`);

  const [normal, advising, pathways] = await Promise.all([
    Student.findOne({ studentNumber: normalNumber, studentType: 'NORMAL', enrollmentStatus: 'active' }).lean(),
    Student.findOne({ studentNumber: advisingNumber, studentType: 'ADVISING', enrollmentStatus: 'active' }).lean(),
    listPublishedFuturePathways(),
  ]);
  if (!normal || !advising?.assignedAdvisorId) throw new Error('Seed both active synthetic students and assign the advising student an advisor first.');
  const selected = ['AI & Data Career', 'Software Engineering & Backend Systems', 'Cybersecurity & Cloud Engineering']
    .map((title) => pathways.find((pathway) => pathway.title === title));
  if (selected.some((pathway) => !pathway)) throw new Error('Seed the GUC Futures catalogue first.');

  for (const student of [normal, advising]) {
    const studentId = student._id;
    const profile = await StudentFutureProfile.findOne({ studentId }).select('preferences').lean();
    const previous = profile?.preferences ?? {};
    await updateStudentFuturePreferences(studentId, {
      ...preferences,
      ...previous,
      industries: previous.industries?.length ? previous.industries : preferences.industries,
      locations: previous.locations?.length ? previous.locations : preferences.locations,
      workMode: previous.workMode ?? preferences.workMode,
      sustainableWeeklyHours: previous.sustainableWeeklyHours ?? preferences.sustainableWeeklyHours,
    });
    for (const pathway of selected) await setSavedFuturePathway({ studentId, pathwayId: pathway.id, saved: true });
    for (const [type, title, completedOn, competencyKeys, sourceUrl] of [
      // Projects
      ['PROJECT', 'GUC Campus Navigation App', new Date('2025-05-20'), ['SOFTWARE_ENGINEERING', 'UI_UX'], null],
      ['PROJECT', 'Inventory Management System for Local Bakery', new Date('2024-12-10'), ['SOFTWARE_ENGINEERING', 'DATA_ANALYSIS'], null],
      ['PROJECT', 'Air Quality Monitoring Dashboard', new Date('2025-11-01'), ['DATA_ANALYSIS', 'AI_DATA'], null],
      // Certifications
      ['CERTIFICATION', 'Google Data Analytics Professional Certificate', new Date('2025-08-15'), ['DATA_ANALYSIS'], 'https://www.coursera.org/professional-certificates/google-data-analytics'],
      ['CERTIFICATION', 'AWS Cloud Practitioner Essentials', new Date('2025-03-22'), ['CLOUD', 'CYBERSECURITY'], 'https://aws.amazon.com/training/learn-about/cloud-practitioner/'],
      // External experience
      ['EXTERNAL_EXPERIENCE', 'Software Intern — Mentor Digital, Cairo', new Date('2025-09-30'), ['SOFTWARE_ENGINEERING', 'TEAMWORK', 'CAREER_READINESS'], null],
      ['EXTERNAL_EXPERIENCE', 'Teaching Assistant — CSEN102 Introduction to Computer Science', new Date('2026-05-01'), ['COMMUNICATION', 'TEAMWORK'], null],
    ]) {
      await StudentPersonalEvidence.updateOne({ studentId, title }, {
        $setOnInsert: { type, completedOn, competencyKeys, sourceUrl: sourceUrl ?? null },
      }, { upsert: true, setDefaultsOnInsert: true, runValidators: true });
    }
    const listings = await listStudentOpportunities(studentId);
    const upcoming = listings.filter((item) => item.eligibility.state !== 'NOT_ELIGIBLE'
      && item.applicationDeadline > new Date()).sort((a, b) => (a.applicationDeadline - b.applicationDeadline) || a.id.localeCompare(b.id));
    for (const [index, status] of ['INTERESTED', 'PREPARING', 'APPLIED_EXTERNALLY'].entries()) {
      if (upcoming[index] && !upcoming[index].trackingStatus) {
        await updateStudentOpportunityTracker({ studentId, opportunityId: upcoming[index].id, status });
      }
    }
  }
  const existingShare = await StudentFutureProfile.exists({
    studentId: advising._id, 'pathwaySharing.pathwayId': selected[0].id,
  });
  if (!existingShare) {
    await setPathwayAdvisorSharing({
      studentId: advising._id,
      pathwayId: selected[0].id,
      sharedWithAdvisor: true,
      preparationGoal: 'Demo: Discuss an eligible elective that supports my data portfolio.',
    });
  }
  console.log('Seeded GUC Futures demo preferences, saved pathways, personal evidence, and opportunity tracking.');
}

run().catch((error) => {
  console.error(error instanceof mongoose.Error ? error.name : error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
