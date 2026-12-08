import { FuturePathway } from '../models/FuturePathway.js';
import { StudentFutureProfile } from '../models/StudentFutureProfile.js';
import { FutureOpportunity } from '../models/FutureOpportunity.js';
import { Student } from '../models/Student.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';
import { CourseCompetencyMap } from '../models/CourseCompetencyMap.js';
import { Course } from '../models/Course.js';
import { Schedule } from '../models/Schedule.js';
import { FutureCompetency } from '../models/FutureCompetency.js';
import { StudentOpportunityTracker } from '../models/StudentOpportunityTracker.js';
import { User } from '../models/User.js';
import { GraduationPlan } from '../models/graduationPlan.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { getAdvisingEligibleCourses } from './advisingEligibleCoursesService.js';

async function requireActiveCompetencyKeys(keys) {
  const normalized = [...new Set(keys.map((key) => key.toUpperCase()))];
  if (!normalized.length) return normalized;
  const found = await FutureCompetency.find({ key: { $in: normalized }, retiredAt: null }).select('key').lean();
  const foundKeys = new Set(found.map((item) => item.key));
  const missing = normalized.filter((key) => !foundKeys.has(key));
  if (missing.length) {
    const error = new Error(`Create or reactivate these controlled competencies first: ${missing.join(', ')}.`);
    error.code = 'FUTURE_COMPETENCY_NOT_FOUND';
    throw error;
  }
  return normalized;
}

function presentPathway(pathway) {
  return {
    id: String(pathway._id),
    title: pathway.title,
    summary: pathway.summary,
    category: pathway.category,
    competencyKeys: pathway.competencyKeys ?? [],
    suggestedExperiences: pathway.suggestedExperiences ?? [],
    futureRoutes: pathway.futureRoutes ?? [],
  };
}

export async function listPublishedFuturePathways() {
  const pathways = await FuturePathway.find({ status: 'PUBLISHED' })
    .sort({ category: 1, title: 1 })
    .lean();
  return pathways.map(presentPathway);
}

export async function getStudentFutureProfile(studentId) {
  const profile = await StudentFutureProfile.findOne({ studentId }).lean();
  return {
    savedPathwayIds: (profile?.savedPathwayIds ?? []).map(String),
    pathwaySharing: (profile?.pathwaySharing ?? []).map((item) => ({ pathwayId: String(item.pathwayId), sharedWithAdvisor: item.sharedWithAdvisor })),
    preferences: profile?.preferences ?? {},
  };
}

export async function setPathwayAdvisorSharing({ studentId, pathwayId, sharedWithAdvisor }) {
  const pathway = await FuturePathway.findOne({ _id: pathwayId, status: 'PUBLISHED' }).select('_id').lean();
  if (!pathway) {
    const error = new Error('The selected pathway is not available.');
    error.code = 'FUTURE_PATHWAY_NOT_FOUND';
    throw error;
  }
  await StudentFutureProfile.findOneAndUpdate(
    { studentId, 'pathwaySharing.pathwayId': pathwayId },
    { $set: { 'pathwaySharing.$.sharedWithAdvisor': sharedWithAdvisor } },
  );
  await StudentFutureProfile.findOneAndUpdate(
    { studentId, pathwaySharing: { $not: { $elemMatch: { pathwayId } } } },
    { $push: { pathwaySharing: { pathwayId, sharedWithAdvisor } } },
    { upsert: true, setDefaultsOnInsert: true },
  );
  return getStudentFutureProfile(studentId);
}

export async function updateStudentFuturePreferences(studentId, preferences) {
  await StudentFutureProfile.findOneAndUpdate({ studentId }, { $set: { preferences } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return getStudentFutureProfile(studentId);
}

export async function setSavedFuturePathway({ studentId, pathwayId, saved }) {
  const pathway = await FuturePathway.findOne({ _id: pathwayId, status: 'PUBLISHED' }).select('_id').lean();
  if (!pathway) {
    const error = new Error('The selected pathway is not available.');
    error.code = 'FUTURE_PATHWAY_NOT_FOUND';
    throw error;
  }

  const update = saved
    ? { $addToSet: { savedPathwayIds: pathwayId } }
    : { $pull: { savedPathwayIds: pathwayId, pathwaySharing: { pathwayId } } };

  await StudentFutureProfile.findOneAndUpdate(
    { studentId },
    update,
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return getStudentFutureProfile(studentId);
}

export async function createFuturePathway(input, userId) {
  const competencyKeys = await requireActiveCompetencyKeys(input.competencyKeys);
  const pathway = await FuturePathway.create({
    ...input,
    competencyKeys,
    publishedAt: input.status === 'PUBLISHED' ? new Date() : null,
    createdByUserId: userId,
  });
  return presentPathway(pathway);
}

function eligibilityFor(opportunity, student, preferences = {}, documentedCompetencyKeys = new Set()) {
  const rules = opportunity.eligibilityRules ?? {};
  const failures = [];
  const confirmations = [];
  if (rules.minimumSemester && student.currentSemester < rules.minimumSemester) failures.push(`Available from semester ${rules.minimumSemester}.`);
  if (rules.maximumSemester && student.currentSemester > rules.maximumSemester) failures.push(`Available through semester ${rules.maximumSemester}.`);
  if (rules.minimumGpa && student.gpa < rules.minimumGpa) failures.push(`Requires a GPA of at least ${rules.minimumGpa.toFixed(1)}.`);
  if (rules.studentTypes?.length && !rules.studentTypes.includes(student.studentType)) failures.push('This opportunity is not available for this student type.');
  if (rules.eligibleMajors?.length && !rules.eligibleMajors.some((major) => major.localeCompare(student.major, undefined, { sensitivity: 'accent' }) === 0)) failures.push(`Available to: ${rules.eligibleMajors.join(', ')}.`);
  const missingCompetencies = (rules.requiredCompetencyKeys ?? []).filter((key) => !documentedCompetencyKeys.has(key));
  if (missingCompetencies.length) confirmations.push(`Confirm evidence for: ${missingCompetencies.join(', ')}.`);
  if (rules.languageRequirement) confirmations.push(`Confirm language requirement: ${rules.languageRequirement}.`);
  if (preferences.sustainableWeeklyHours != null && opportunity.estimatedWeeklyHours != null && opportunity.estimatedWeeklyHours > preferences.sustainableWeeklyHours) {
    confirmations.push(`Estimated commitment (${opportunity.estimatedWeeklyHours} hrs/week) exceeds your stated sustainable capacity (${preferences.sustainableWeeklyHours} hrs/week).`);
  }
  if (failures.length) return { state: 'NOT_ELIGIBLE', reasons: failures };
  if (confirmations.length) return { state: 'NEEDS_CONFIRMATION', reasons: confirmations };
  return { state: 'ELIGIBLE', reasons: ['The recorded academic conditions are currently met.'] };
}

function presentOpportunity(opportunity, student, preferences, documentedCompetencyKeys) {
  const requiredKeys = opportunity.eligibilityRules?.requiredCompetencyKeys ?? [];
  const matchedKeys = requiredKeys.filter((key) => documentedCompetencyKeys.has(key));
  const matchingReasons = [];
  if ((opportunity.eligibilityRules?.eligibleMajors ?? []).length) matchingReasons.push(`Matches your ${student.major} major.`);
  if (matchedKeys.length) matchingReasons.push(`Your record maps to ${matchedKeys.join(', ')}.`);
  if (!matchingReasons.length) matchingReasons.push('Matches the recorded academic conditions for this opportunity.');
  return {
    id: String(opportunity._id), title: opportunity.title, summary: opportunity.summary,
    type: opportunity.type, gucRelationship: opportunity.gucRelationship, sourceUrl: opportunity.sourceUrl,
    country: opportunity.country, city: opportunity.city, applicationDeadline: opportunity.applicationDeadline,
    estimatedWeeklyHours: opportunity.estimatedWeeklyHours, pathwayIds: (opportunity.pathwayIds ?? []).map(String),
    eligibility: eligibilityFor(opportunity, student, preferences, documentedCompetencyKeys),
    matchingReasons,
  };
}

export async function listStudentOpportunities(studentId) {
  const student = await Student.findById(studentId).select('currentSemester gpa studentType major').lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  const now = new Date();
  const opportunities = await FutureOpportunity.find({
    status: 'PUBLISHED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).sort({ applicationDeadline: 1, title: 1 }).lean();
  const [tracking, profile, academicEvidence] = await Promise.all([
    StudentOpportunityTracker.find({ studentId, opportunityId: { $in: opportunities.map((item) => item._id) } }).select('opportunityId status').lean(),
    StudentFutureProfile.findOne({ studentId }).select('preferences').lean(),
    getAcademicEvidenceMap(studentId),
  ]);
  const trackedStatusByOpportunity = new Map(tracking.map((item) => [String(item.opportunityId), item.status]));
  const documentedCompetencyKeys = new Set(academicEvidence.map((item) => item.competencyKey));
  return opportunities
    .map((opportunity) => ({ ...presentOpportunity(opportunity, student, profile?.preferences, documentedCompetencyKeys), trackingStatus: trackedStatusByOpportunity.get(String(opportunity._id)) ?? null }))
    .filter((opportunity) => opportunity.eligibility.state !== 'NOT_ELIGIBLE');
}

export async function updateStudentOpportunityTracker({ studentId, opportunityId, status }) {
  const opportunity = await FutureOpportunity.findOne({ _id: opportunityId, status: 'PUBLISHED', $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).select('_id').lean();
  if (!opportunity) {
    const error = new Error('This opportunity is no longer available for tracking.');
    error.code = 'FUTURE_OPPORTUNITY_NOT_FOUND';
    throw error;
  }
  const tracker = await StudentOpportunityTracker.findOneAndUpdate(
    { studentId, opportunityId }, { $set: { status } }, { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  return { opportunityId: String(tracker.opportunityId), status: tracker.status };
}

export async function listAdvisorSharedFutures(advisorUserId) {
  const students = await Student.find({ assignedAdvisorId: advisorUserId, studentType: 'ADVISING' }).select('_id userId studentNumber').lean();
  if (!students.length) return [];
  const [profiles, upcomingTerms] = await Promise.all([
    StudentFutureProfile.find({ studentId: { $in: students.map((item) => item._id) }, 'pathwaySharing.sharedWithAdvisor': true }).lean(),
    AcademicTerm.find({ termEndDate: { $gte: new Date() } }).sort({ termStartDate: 1 }).select('academicYear season').lean(),
  ]);
  const userIds = students.map((item) => item.userId);
  const users = await User.find({ _id: { $in: userIds } }).select('fullName').lean();
  const userById = new Map(users.map((item) => [String(item._id), item]));
  const studentById = new Map(students.map((item) => [String(item._id), item]));
  const sharedPathwayIds = [...new Set(profiles.flatMap((profile) => profile.pathwaySharing.filter((share) => share.sharedWithAdvisor).map((share) => String(share.pathwayId))))];
  const pathways = await FuturePathway.find({ _id: { $in: sharedPathwayIds }, status: 'PUBLISHED' }).select('title category').lean();
  const pathwayById = new Map(pathways.map((item) => [String(item._id), item]));
  return profiles.map((profile) => {
    const student = studentById.get(String(profile.studentId));
    const shared = profile.pathwaySharing.filter((share) => share.sharedWithAdvisor).map((share) => pathwayById.get(String(share.pathwayId))).filter(Boolean).map((pathway) => ({ id: String(pathway._id), title: pathway.title, category: pathway.category }));
    return { studentId: String(student._id), studentNumber: student.studentNumber, studentName: userById.get(String(student.userId))?.fullName ?? 'Advising student', pathways: shared, upcomingTerms: upcomingTerms.map((term) => ({ id: String(term._id), label: `${term.season} ${term.academicYear}` })) };
  }).filter((item) => item.pathways.length);
}

export async function getAdvisorPathwayCourseRelevance({ advisorUserId, studentId, pathwayId, termId }) {
  const student = await Student.findOne({ _id: studentId, assignedAdvisorId: advisorUserId, studentType: 'ADVISING' }).select('_id').lean();
  if (!student) {
    const error = new Error('This advising student is not assigned to you.');
    error.code = 'ADVISOR_STUDENT_NOT_FOUND';
    throw error;
  }
  const profile = await StudentFutureProfile.findOne({ studentId, pathwaySharing: { $elemMatch: { pathwayId, sharedWithAdvisor: true } } }).lean();
  if (!profile) {
    const error = new Error('This pathway is not shared with you.');
    error.code = 'PATHWAY_NOT_SHARED';
    throw error;
  }
  const [pathway, term, eligibility] = await Promise.all([
    FuturePathway.findOne({ _id: pathwayId, status: 'PUBLISHED' }).select('title competencyKeys').lean(),
    AcademicTerm.findById(termId).select('academicYear season').lean(),
    getAdvisingEligibleCourses({ studentId, termId, requireDraft: false }),
  ]);
  if (!pathway || !term) {
    const error = new Error('The selected pathway or academic term is unavailable.');
    error.code = 'FUTURE_GUIDANCE_NOT_FOUND';
    throw error;
  }
  const mappings = await CourseCompetencyMap.find({ courseId: { $in: eligibility.courses.map((course) => course.courseId) }, competencyKey: { $in: pathway.competencyKeys }, retiredAt: null }).lean();
  const keysByCourse = new Map();
  for (const mapping of mappings) keysByCourse.set(String(mapping.courseId), [...(keysByCourse.get(String(mapping.courseId)) ?? []), mapping.competencyKey]);
  return {
    pathway: { id: String(pathway._id), title: pathway.title },
    term: { id: String(term._id), academicYear: term.academicYear, season: term.season },
    courses: eligibility.courses.map((course) => ({ ...course, relevantCompetencyKeys: keysByCourse.get(course.courseId) ?? [] })).filter((course) => course.relevantCompetencyKeys.length),
    note: 'Read-only guidance based on the existing eligible-course result. It does not determine official eligibility or change a schedule.',
  };
}

export async function getPrivacySafeFutureInsights() {
  const groups = await StudentFutureProfile.aggregate([
    { $unwind: '$savedPathwayIds' },
    { $group: { _id: '$savedPathwayIds', studentIds: { $addToSet: '$studentId' } } },
    { $project: { studentCount: { $size: '$studentIds' } } },
    { $match: { studentCount: { $gte: 5 } } },
    { $sort: { studentCount: -1 } },
  ]);
  const pathways = await FuturePathway.find({ _id: { $in: groups.map((group) => group._id) } }).select('title category').lean();
  const pathwayById = new Map(pathways.map((pathway) => [String(pathway._id), pathway]));
  return groups.map((group) => ({
    pathway: pathwayById.get(String(group._id))?.title ?? 'Retired pathway',
    category: pathwayById.get(String(group._id))?.category ?? null,
    studentCount: group.studentCount,
  }));
}

export async function createFutureOpportunity(input, userId) {
  const requiredCompetencyKeys = await requireActiveCompetencyKeys(input.eligibilityRules.requiredCompetencyKeys);
  const opportunity = await FutureOpportunity.create({
    ...input,
    eligibilityRules: {
      ...input.eligibilityRules,
      requiredCompetencyKeys,
    },
    publishedAt: input.status === 'PUBLISHED' ? new Date() : null,
    lastVerifiedAt: input.status === 'PUBLISHED' ? new Date() : null,
    lastVerifiedByUserId: input.status === 'PUBLISHED' ? userId : null,
    createdByUserId: userId,
  });
  return { id: String(opportunity._id), title: opportunity.title, status: opportunity.status };
}

export async function listFutureCatalog() {
  const [pathways, opportunities, competencies] = await Promise.all([
    FuturePathway.find({}).sort({ updatedAt: -1 }).lean(),
    FutureOpportunity.find({}).sort({ updatedAt: -1 }).lean(),
    FutureCompetency.find({}).sort({ category: 1, label: 1 }).lean(),
  ]);
  return {
    pathways: pathways.map((pathway) => ({ ...presentPathway(pathway), status: pathway.status, updatedAt: pathway.updatedAt })),
    opportunities: opportunities.map((opportunity) => ({
      id: String(opportunity._id), title: opportunity.title, type: opportunity.type,
      country: opportunity.country, status: opportunity.status, expiresAt: opportunity.expiresAt,
      lastVerifiedAt: opportunity.lastVerifiedAt, updatedAt: opportunity.updatedAt,
    })),
    competencies: competencies.map((competency) => ({ key: competency.key, label: competency.label, description: competency.description, category: competency.category, retiredAt: competency.retiredAt })),
  };
}

export async function createFutureCompetency(input) {
  const competency = await FutureCompetency.findOneAndUpdate(
    { key: input.key.toUpperCase() },
    { $set: { ...input, key: input.key.toUpperCase(), retiredAt: null } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  return { key: competency.key, label: competency.label, category: competency.category };
}

export async function updateFutureCompetency({ key, input }) {
  const competency = await FutureCompetency.findOneAndUpdate(
    { key: key.toUpperCase() },
    { $set: { ...input, ...(input.retired ? { retiredAt: new Date() } : { retiredAt: null }) } },
    { new: true, runValidators: true },
  ).lean();
  if (!competency) {
    const error = new Error('That controlled competency was not found.');
    error.code = 'FUTURE_COMPETENCY_NOT_FOUND';
    throw error;
  }
  return { key: competency.key, label: competency.label, description: competency.description, category: competency.category, retiredAt: competency.retiredAt };
}

export async function updateFutureResourceStatus({ kind, resourceId, status, userId }) {
  const isPathway = kind === 'pathway';
  const allowed = isPathway ? ['DRAFT', 'PUBLISHED', 'RETIRED'] : ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
  if (!allowed.includes(status)) {
    const error = new Error('That status is not valid for this resource.');
    error.code = 'FUTURE_STATUS_INVALID';
    throw error;
  }
  const Model = isPathway ? FuturePathway : FutureOpportunity;
  const update = { status };
  if (status === 'PUBLISHED') {
    update.publishedAt = new Date();
    if (!isPathway) {
      update.lastVerifiedAt = new Date();
      update.lastVerifiedByUserId = userId;
    }
  }
  const resource = await Model.findByIdAndUpdate(resourceId, update, { new: true }).lean();
  if (!resource) {
    const error = new Error('The selected GUC Futures resource was not found.');
    error.code = 'FUTURE_RESOURCE_NOT_FOUND';
    throw error;
  }
  return { id: String(resource._id), status: resource.status };
}

export async function reverifyFutureOpportunity({ resourceId, userId }) {
  const opportunity = await FutureOpportunity.findOneAndUpdate(
    { _id: resourceId, status: 'PUBLISHED' },
    { $set: { lastVerifiedAt: new Date(), lastVerifiedByUserId: userId } },
    { new: true },
  ).lean();
  if (!opportunity) {
    const error = new Error('Only a published opportunity can be re-verified.');
    error.code = 'FUTURE_OPPORTUNITY_NOT_FOUND';
    throw error;
  }
  return { id: String(opportunity._id), lastVerifiedAt: opportunity.lastVerifiedAt };
}

export async function listCoordinatorCourseMappings() {
  const [courses, mappings] = await Promise.all([
    Course.find({}).select('courseCode name').sort({ courseCode: 1 }).lean(),
    CourseCompetencyMap.find({ retiredAt: null }).populate('courseId', 'courseCode name').sort({ competencyKey: 1 }).lean(),
  ]);
  return {
    courses: courses.map((course) => ({ id: String(course._id), courseCode: course.courseCode, name: course.name })),
    mappings: mappings.filter((map) => map.courseId).map((map) => ({
      id: String(map._id), competencyKey: map.competencyKey,
      course: { id: String(map.courseId._id), courseCode: map.courseId.courseCode, name: map.courseId.name },
    })),
  };
}

export async function createCourseCompetencyMap({ courseId, competencyKey, userId }) {
  const course = await Course.findById(courseId).select('_id').lean();
  if (!course) {
    const error = new Error('The selected course was not found.');
    error.code = 'COURSE_NOT_FOUND';
    throw error;
  }
  const [normalizedCompetencyKey] = await requireActiveCompetencyKeys([competencyKey]);
  const map = await CourseCompetencyMap.findOneAndUpdate(
    { courseId, competencyKey: normalizedCompetencyKey },
    { $set: { retiredAt: null }, $setOnInsert: { createdByUserId: userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return { id: String(map._id), competencyKey: map.competencyKey };
}

export async function getAcademicEvidenceMap(studentId) {
  const student = await Student.findById(studentId).select('courseRecords').lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  const completedCourseIds = student.courseRecords
    .filter((record) => record.status === 'completed')
    .map((record) => record.courseId);
  const schedules = await Schedule.find({ studentId, state: 'PROCESSED' })
    .populate({ path: 'courseAssignments.courseOfferingId', select: 'courseId', populate: { path: 'courseId', select: 'courseCode name' } })
    .lean();
  const currentCourses = schedules.flatMap((schedule) => schedule.courseAssignments
    .map((assignment) => assignment.courseOfferingId?.courseId)
    .filter(Boolean));
  const allCourseIds = [...new Set([...completedCourseIds.map(String), ...currentCourses.map((course) => String(course._id))])];
  const acceptedPlan = await GraduationPlan.findOne({ studentId, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED' })
    .select('courseAssignments')
    .lean();
  const plannedCourseIds = (acceptedPlan?.courseAssignments ?? [])
    .filter((assignment) => assignment.fulfillmentType === 'COURSE')
    .map((assignment) => assignment.courseId)
    .filter(Boolean);
  const evidenceCourseIds = [...new Set([...allCourseIds, ...plannedCourseIds.map(String)])];
  const [courses, mappings, personalEvidence] = await Promise.all([
    Course.find({ _id: { $in: evidenceCourseIds } }).select('courseCode name').lean(),
    CourseCompetencyMap.find({ courseId: { $in: evidenceCourseIds }, retiredAt: null }).lean(),
    StudentPersonalEvidence.find({ studentId, retiredAt: null }).select('title competencyKeys verificationStatus').lean(),
  ]);
  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const completedIds = new Set(completedCourseIds.map(String));
  const currentIds = new Set(currentCourses.map((course) => String(course._id)));
  const plannedIds = new Set(plannedCourseIds.map(String));
  const result = new Map();
  for (const mapping of mappings) {
    const course = courseById.get(String(mapping.courseId));
    if (!course) continue;
    const sources = result.get(mapping.competencyKey) ?? [];
    const courseId = String(mapping.courseId);
    const kind = completedIds.has(courseId)
      ? 'COMPLETED_COURSE'
      : /bachelor[\s-]*project/i.test(course.name ?? '') && currentIds.has(courseId)
        ? 'ASSIGNED_BACHELOR_PROJECT'
        : currentIds.has(courseId)
          ? 'CURRENT_COURSE'
          : plannedIds.has(courseId)
            ? 'ACCEPTED_ACADEMIC_PLAN'
            : null;
    if (!kind) continue;
    sources.push({ kind, label: `${course.courseCode} — ${course.name}` });
    result.set(mapping.competencyKey, sources);
  }
  for (const item of personalEvidence) {
    for (const competencyKey of item.competencyKeys ?? []) {
      const sources = result.get(competencyKey) ?? [];
      sources.push({ kind: 'SELF_REPORTED_EVIDENCE', label: item.title });
      result.set(competencyKey, sources);
    }
  }
  return [...result.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([competencyKey, sources]) => ({ competencyKey, sources }));
}

function presentEvidence(evidence) {
  return {
    id: String(evidence._id), type: evidence.type, title: evidence.title,
    completedOn: evidence.completedOn, sourceUrl: evidence.sourceUrl,
    competencyKeys: evidence.competencyKeys ?? [], verificationStatus: evidence.verificationStatus,
  };
}

export async function listPersonalEvidence(studentId) {
  const items = await StudentPersonalEvidence.find({ studentId, retiredAt: null }).sort({ completedOn: -1, createdAt: -1 }).lean();
  return items.map(presentEvidence);
}

export async function createPersonalEvidence(studentId, input) {
  const evidence = await StudentPersonalEvidence.create({
    ...input,
    competencyKeys: input.competencyKeys.map((key) => key.toUpperCase()),
    studentId,
  });
  return presentEvidence(evidence);
}

export async function updatePersonalEvidence(studentId, evidenceId, input) {
  const { retired, competencyKeys, ...fields } = input;
  const update = retired
    ? { retiredAt: new Date() }
    : {
      ...fields,
      ...(competencyKeys ? { competencyKeys: competencyKeys.map((key) => key.toUpperCase()) } : {}),
      retiredAt: null,
    };
  const evidence = await StudentPersonalEvidence.findOneAndUpdate(
    { _id: evidenceId, studentId }, update, { new: true, runValidators: true },
  ).lean();
  if (!evidence) {
    const error = new Error('This evidence item was not found.');
    error.code = 'PERSONAL_EVIDENCE_NOT_FOUND';
    throw error;
  }
  return presentEvidence(evidence);
}
