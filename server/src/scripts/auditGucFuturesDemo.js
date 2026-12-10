import mongoose from 'mongoose';
import '../models/CourseOffering.js';
import { Student } from '../models/Student.js';
import { StudentFutureProfile } from '../models/StudentFutureProfile.js';
import {
  getAcademicEvidenceMap,
  getAdvisorPathwayCourseRelevance,
  getCoordinatorPathwayCourseRelevance,
  getPrivacySafeFutureInsights,
  getStudentPathwayGuidance,
  getStudentScadGuide,
  listAdvisorSharedFutures,
  listCoordinatorElectiveContext,
  listCoordinatorCourseMappings,
  listFutureCatalog,
  listPersonalEvidence,
  listPostgraduateRoutes,
  listStudentOpportunities,
  simulateStudentPathways,
} from '../services/gucFuturesService.js';

async function auditStudent(student, profile, publishedIds) {
  const id = student._id;
  const saved = (profile?.savedPathwayIds ?? []).map(String).filter((key) => publishedIds.has(key));
  const [evidence, personal, listings, guidance, routes, guide] = await Promise.all([
    getAcademicEvidenceMap(id), listPersonalEvidence(id), listStudentOpportunities(id),
    getStudentPathwayGuidance(id), listPostgraduateRoutes(id), getStudentScadGuide(id),
  ]);
  const simulation = saved.length >= 2 ? await simulateStudentPathways(id, saved.slice(0, 3)) : null;
  return {
    studentType: student.studentType,
    savedPathways: saved.length,
    preferenceFields: Object.entries(profile?.preferences ?? {}).filter(([, value]) => Array.isArray(value) ? value.length : value != null).map(([key]) => key),
    evidenceKinds: [...new Set(evidence.flatMap((item) => item.sources.map((source) => source.kind)))].sort(),
    personalItems: personal.length,
    evidenceWithLink: personal.filter((item) => item.sourceUrl).length,
    opportunityStates: [...new Set(listings.map((item) => item.eligibility.state))].sort(),
    trackedOpportunities: listings.filter((item) => item.trackingStatus).length,
    trackedDeadlineCandidates: listings.filter((item) => item.trackingStatus && item.applicationDeadline > new Date()).length,
    workloadStates: [...new Set(listings.map((item) => item.wilCompatibility?.status).filter(Boolean))].sort(),
    pathwayGuides: guidance.length,
    simulatedPathways: simulation?.comparisons?.length ?? 0,
    routeComparisonEntries: routes.routes.length,
    internshipGuide: Boolean(guide),
  };
}

async function run() {
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI to the development or demo database.');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  const [catalog, mappings, context, insights, profiles] = await Promise.all([
    listFutureCatalog(), listCoordinatorCourseMappings(), listCoordinatorElectiveContext(),
    getPrivacySafeFutureInsights(), StudentFutureProfile.find({}).lean(),
  ]);
  const publishedIds = new Set(catalog.pathways.filter((item) => item.status === 'PUBLISHED').map((item) => item.id));
  const profilesByStudent = new Map(profiles.map((profile) => [String(profile.studentId), profile]));
  const candidates = await Student.find({ enrollmentStatus: 'active' }).select('studentType assignedAdvisorId').lean();
  const sample = ['NORMAL', 'ADVISING'].map((role) => candidates.filter((item) => item.studentType === role)
    .sort((a, b) => (profilesByStudent.get(String(b._id))?.savedPathwayIds?.length ?? 0)
      - (profilesByStudent.get(String(a._id))?.savedPathwayIds?.length ?? 0))[0]).filter(Boolean);
  const advisors = [...new Set(candidates.filter((student) => student.assignedAdvisorId
    && profilesByStudent.get(String(student._id))?.pathwaySharing?.some((share) => share.sharedWithAdvisor))
    .map((student) => String(student.assignedAdvisorId)))];
  const shared = await Promise.all(advisors.map((id) => listAdvisorSharedFutures(id)));
  const firstAdvisorWithShares = shared.findIndex((items) => items.some((item) => item.upcomingTerms.length));
  let electiveHandoff = null;
  if (firstAdvisorWithShares !== -1) {
    const item = shared[firstAdvisorWithShares].find((entry) => entry.upcomingTerms.length);
    const args = { studentId: item.studentId, pathwayId: item.pathways[0].id, termId: item.upcomingTerms[0].id };
    const [advisor, coordinator] = await Promise.all([
      getAdvisorPathwayCourseRelevance({ ...args, advisorUserId: advisors[firstAdvisorWithShares] }),
      getCoordinatorPathwayCourseRelevance(args),
    ]);
    const courseIds = (result) => result.courses.map((course) => course.courseId).sort().join(',');
    electiveHandoff = { consistent: courseIds(advisor) === courseIds(coordinator), alignedCourses: advisor.courses.length };
  }
  const students = await Promise.all(sample.map((student) => auditStudent(student, profilesByStudent.get(String(student._id)), publishedIds)));
  console.log(JSON.stringify({
    publishedPathways: publishedIds.size,
    publishedOpportunities: catalog.opportunities.filter((item) => item.status === 'PUBLISHED').length,
    courseMappings: mappings.mappings.length,
    milestoneMappings: mappings.milestoneMappings.length,
    upcomingTerms: context.upcomingTerms.length,
    privacySafeGroups: Array.isArray(insights) ? insights.length : Object.fromEntries(Object.entries(insights).map(([key, value]) => [key, value.length])),
    advisorsWithShares: shared.filter((items) => items.length).length,
    electiveHandoff,
    students,
  }, null, 2));
}

run().catch((error) => {
  console.error(`GUC Futures audit failed (${error.code ?? error.name}).`);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
