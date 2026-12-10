import { FuturePathway } from '../models/FuturePathway.js';
import { StudentFutureProfile } from '../models/StudentFutureProfile.js';
import { FutureOpportunity } from '../models/FutureOpportunity.js';
import { Student } from '../models/Student.js';
import { StudentPersonalEvidence } from '../models/StudentPersonalEvidence.js';
import { CourseCompetencyMap } from '../models/CourseCompetencyMap.js';
import { AcademicMilestoneCompetencyMap } from '../models/AcademicMilestoneCompetencyMap.js';
import { Course } from '../models/Course.js';
import { Schedule } from '../models/Schedule.js';
import { FutureCompetency } from '../models/FutureCompetency.js';
import { StudentOpportunityTracker } from '../models/StudentOpportunityTracker.js';
import { User } from '../models/User.js';
import { GraduationPlan } from '../models/graduationPlan.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { getAdvisingEligibleCourses } from './advisingEligibleCoursesService.js';
import { notifyOpportunityLifecycleChange } from './gucFuturesReminderService.js';
import {
  SCAD_FAQS,
  SCAD_GUIDELINES,
  assessOpportunityScadCredit,
  evaluateScadInternshipEligibility,
  getFacultyScadRequirement,
  matchesFacultyOrMajor,
  parseScadBookletPdfBuffer,
  parseScadBookletText,
} from './scadBookletService.js';

const POSTGRAD_TYPES = ['MASTERS', 'PHD', 'SCHOLARSHIP', 'EXCHANGE', 'RESEARCH'];
const WIL_TYPES = ['INTERNSHIP', 'PART_TIME_JOB', 'RESEARCH'];
const VERIFICATION_STALE_DAYS = 30;
const EXPIRY_WARNING_DAYS = 14;
const DAY_NAMES = { 1: 'Saturday', 2: 'Sunday', 3: 'Monday', 4: 'Tuesday', 5: 'Wednesday', 6: 'Thursday', 7: 'Friday' };

function parseMinutes(timeText) {
  if (!timeText || typeof timeText !== 'string') return null;
  const match = timeText.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function readableCompetency(key) {
  return String(key ?? '').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function requireActiveCompetencyKeys(keys, allowedExistingKeys = []) {
  const normalized = [...new Set((keys ?? []).map((key) => String(key).trim().toUpperCase()).filter(Boolean))];
  if (!normalized.length) return normalized;
  const preservedSet = new Set((allowedExistingKeys ?? []).map((key) => String(key).trim().toUpperCase()));
  const keysToValidate = normalized.filter((key) => !preservedSet.has(key));
  if (!keysToValidate.length) return normalized;
  const found = await FutureCompetency.find({ key: { $in: keysToValidate }, retiredAt: null }).select('key').lean();
  const foundKeys = new Set(found.map((item) => item.key));
  const missing = keysToValidate.filter((key) => !foundKeys.has(key));
  if (missing.length) {
    const error = new Error(`Create or reactivate these controlled competencies first: ${missing.join(', ')}.`);
    error.code = 'FUTURE_COMPETENCY_NOT_FOUND';
    throw error;
  }
  return normalized;
}

async function requireValidPathwayIds(pathwayIds, allowedExistingIds = []) {
  const normalized = [...new Set((pathwayIds ?? []).map(String).filter(Boolean))];
  if (!normalized.length) return normalized;
  const preservedSet = new Set((allowedExistingIds ?? []).map(String));
  const idsToCheck = normalized.filter((id) => !preservedSet.has(id));
  if (!idsToCheck.length) return normalized;
  const found = await FuturePathway.find({ _id: { $in: idsToCheck }, status: { $ne: 'RETIRED' } }).select('_id').lean();
  if (found.length !== idsToCheck.length) {
    const error = new Error('One or more linked GUC Futures pathways do not exist or have been retired.');
    error.code = 'FUTURE_PATHWAY_INVALID';
    throw error;
  }
  return normalized;
}

function dedupeStrings(values = []) {
  return [...new Set((values ?? []).map((value) => String(value).trim()).filter(Boolean))];
}

function assertTemporalConsistency({ applicationDeadline, expiresAt, scheduleStartTime, scheduleEndTime }) {
  if (applicationDeadline && expiresAt && new Date(expiresAt) < new Date(applicationDeadline)) {
    const error = new Error('Expiry date must not be earlier than the application deadline.');
    error.code = 'FUTURE_VALIDATION_ERROR';
    throw error;
  }
  const hasStart = Boolean(scheduleStartTime);
  const hasEnd = Boolean(scheduleEndTime);
  if (hasStart !== hasEnd) {
    const error = new Error('Provide both schedule start and end times together.');
    error.code = 'FUTURE_VALIDATION_ERROR';
    throw error;
  }
  if (hasStart && hasEnd && scheduleEndTime <= scheduleStartTime) {
    const error = new Error('Schedule end time must be after the start time.');
    error.code = 'FUTURE_VALIDATION_ERROR';
    throw error;
  }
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
    pathwaySharing: (profile?.pathwaySharing ?? []).map((item) => ({
      pathwayId: String(item.pathwayId),
      sharedWithAdvisor: item.sharedWithAdvisor,
      preparationGoal: item.preparationGoal ?? '',
    })),
    preferences: profile?.preferences ?? {},
    onboardingCompleted: profile?.onboardingCompleted === true,
    mug: { name: profile?.mug?.name ?? '', design: profile?.mug?.design ?? 'CLASSIC' },
  };
}

export async function updateStudentFutureMug(studentId, { mug, onboardingCompleted }) {
  const fields = {};
  if (mug) {
    fields['mug.name'] = mug.name;
    fields['mug.design'] = mug.design;
  }
  if (onboardingCompleted) fields.onboardingCompleted = true;
  await StudentFutureProfile.updateOne(
    { studentId }, { $set: fields }, { upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return getStudentFutureProfile(studentId);
}

export async function setPathwayAdvisorSharing({ studentId, pathwayId, sharedWithAdvisor, preparationGoal }) {
  const pathway = await FuturePathway.findOne({ _id: pathwayId, status: 'PUBLISHED' }).select('_id').lean();
  if (!pathway) {
    const error = new Error('The selected pathway is not available.');
    error.code = 'FUTURE_PATHWAY_NOT_FOUND';
    throw error;
  }
  const setFields = { 'pathwaySharing.$.sharedWithAdvisor': sharedWithAdvisor };
  if (!sharedWithAdvisor || preparationGoal !== undefined) {
    setFields['pathwaySharing.$.preparationGoal'] = sharedWithAdvisor ? preparationGoal : '';
  }

  const updateExisting = { $set: setFields };
  if (sharedWithAdvisor) updateExisting.$addToSet = { savedPathwayIds: pathwayId };

  const updated = await StudentFutureProfile.updateMany(
    { studentId, 'pathwaySharing.pathwayId': pathwayId },
    updateExisting,
  );
  if (!updated?.matchedCount) {
    const pushUpdate = {
      $push: { pathwaySharing: { pathwayId, sharedWithAdvisor, preparationGoal: sharedWithAdvisor ? (preparationGoal ?? '') : '' } },
    };
    if (sharedWithAdvisor) pushUpdate.$addToSet = { savedPathwayIds: pathwayId };
    await StudentFutureProfile.findOneAndUpdate(
      { studentId },
      pushUpdate,
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  return getStudentFutureProfile(studentId);
}

export async function updateStudentFuturePreferences(studentId, preferences) {
  await StudentFutureProfile.findOneAndUpdate({ studentId }, { $set: { preferences } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return getStudentFutureProfile(studentId);
}

export async function setSavedFuturePathway({ studentId, pathwayId, saved }) {
  if (saved) {
    const pathway = await FuturePathway.findOne({ _id: pathwayId, status: 'PUBLISHED' }).select('_id').lean();
    if (!pathway) {
      const error = new Error('The selected pathway is not available.');
      error.code = 'FUTURE_PATHWAY_NOT_FOUND';
      throw error;
    }
  }

  const update = saved
    ? { $addToSet: { savedPathwayIds: pathwayId } }
    : { $pull: { savedPathwayIds: pathwayId, pathwaySharing: { pathwayId } } };

  await StudentFutureProfile.findOneAndUpdate(
    { studentId },
    update,
    { new: true, upsert: saved, setDefaultsOnInsert: true },
  );
  return getStudentFutureProfile(studentId);
}

export async function createFuturePathway(input, userId) {
  const competencyKeys = await requireActiveCompetencyKeys(input.competencyKeys);
  const pathway = await FuturePathway.create({
    ...input,
    competencyKeys,
    suggestedExperiences: dedupeStrings(input.suggestedExperiences),
    futureRoutes: dedupeStrings(input.futureRoutes),
    publishedAt: input.status === 'PUBLISHED' ? new Date() : null,
    createdByUserId: userId,
  });
  return { ...presentPathway(pathway), status: pathway.status };
}

export async function updateFuturePathway({ resourceId, input }) {
  const existing = await FuturePathway.findById(resourceId).lean();
  if (!existing) {
    const error = new Error('The selected GUC Futures pathway was not found.');
    error.code = 'FUTURE_RESOURCE_NOT_FOUND';
    throw error;
  }
  const update = { ...input };
  if (input.competencyKeys !== undefined) {
    update.competencyKeys = await requireActiveCompetencyKeys(input.competencyKeys, existing.competencyKeys);
  }
  if (input.suggestedExperiences !== undefined) {
    update.suggestedExperiences = dedupeStrings(input.suggestedExperiences);
  }
  if (input.futureRoutes !== undefined) {
    update.futureRoutes = dedupeStrings(input.futureRoutes);
  }
  if (input.status === 'PUBLISHED' && existing.status !== 'PUBLISHED') {
    update.publishedAt = existing.publishedAt ?? new Date();
  }
  const pathway = await FuturePathway.findByIdAndUpdate(resourceId, { $set: update }, { new: true, runValidators: true }).lean();
  return { ...presentPathway(pathway), status: pathway.status, updatedAt: pathway.updatedAt };
}

export function eligibilityFor(opportunity, student, preferences = {}, documentedCompetencyKeys = new Set()) {
  const rules = opportunity.eligibilityRules ?? {};
  const failures = [];
  const confirmations = [];
  if (rules.minimumSemester != null) {
    if (student.currentSemester == null) confirmations.push(`Confirm your current semester meets the minimum requirement (semester ${rules.minimumSemester}).`);
    else if (student.currentSemester < rules.minimumSemester) failures.push(`Available from semester ${rules.minimumSemester}.`);
  }
  if (rules.maximumSemester != null) {
    if (student.currentSemester == null) confirmations.push(`Confirm your current semester is within the maximum limit (semester ${rules.maximumSemester}).`);
    else if (student.currentSemester > rules.maximumSemester) failures.push(`Available through semester ${rules.maximumSemester}.`);
  }
  if (rules.minimumGpa != null) {
    if (student.gpa == null) confirmations.push(`Confirm your GPA meets the minimum requirement (${rules.minimumGpa.toFixed(1)}).`);
    else if (student.gpa < rules.minimumGpa) failures.push(`Requires a GPA of at least ${rules.minimumGpa.toFixed(1)}.`);
  }
  if (rules.studentTypes?.length) {
    if (!student.studentType) confirmations.push('Confirm your student type for this opportunity.');
    else if (!rules.studentTypes.includes(student.studentType)) failures.push('This opportunity is not available for this student type.');
  }
  if (rules.eligibleMajors?.length) {
    const majorMatch = matchesFacultyOrMajor(rules.eligibleMajors, student);
    if (majorMatch.missingProfile) confirmations.push(`Confirm your faculty/major is among: ${rules.eligibleMajors.join(', ')}.`);
    else if (!majorMatch.matched) failures.push(`Available to: ${rules.eligibleMajors.join(', ')}.`);
  }
  const missingCompetencies = (rules.requiredCompetencyKeys ?? []).filter((key) => !documentedCompetencyKeys.has(key));
  if (missingCompetencies.length) confirmations.push(`Confirm evidence for: ${missingCompetencies.join(', ')}.`);
  if (rules.languageRequirement) confirmations.push(`Confirm language requirement: ${rules.languageRequirement}.`);
  if (preferences.sustainableWeeklyHours != null && opportunity.estimatedWeeklyHours != null && opportunity.estimatedWeeklyHours > preferences.sustainableWeeklyHours) {
    confirmations.push(`Estimated commitment (${opportunity.estimatedWeeklyHours} hrs/week) exceeds your stated sustainable capacity (${preferences.sustainableWeeklyHours} hrs/week).`);
  }
  if (failures.length) return { state: 'NOT_ELIGIBLE', reasons: failures, missingConditions: [...failures, ...confirmations] };
  if (confirmations.length) return { state: 'NEEDS_CONFIRMATION', reasons: confirmations, missingConditions: confirmations };
  return { state: 'ELIGIBLE', reasons: ['The recorded academic conditions are currently met.'], missingConditions: [] };
}

function inferStageSuitability(opportunity) {
  if (opportunity.stage && opportunity.stage !== 'ANY') return opportunity.stage;
  if (['MASTERS', 'PHD'].includes(opportunity.type)) return 'AFTER_GRADUATION';
  if (opportunity.eligibilityRules?.minimumSemester >= 7) return 'FINAL_YEAR';
  return 'DURING_STUDY';
}

function stageLabel(stage) {
  if (stage === 'FINAL_YEAR') return 'Best suited for final year';
  if (stage === 'AFTER_GRADUATION') return 'Suited for after graduation';
  if (stage === 'DURING_STUDY') return 'Suited during undergraduate study';
  return 'Open across academic stages';
}

export async function loadStudentTimetableSummary(studentId) {
  const schedules = await Schedule.find({ studentId, state: 'PROCESSED' })
    .populate({ path: 'courseAssignments.courseOfferingId', select: 'slots courseId' })
    .sort({ updatedAt: -1 })
    .limit(1)
    .lean();
  const activeSchedule = schedules[0];
  if (!activeSchedule || !(activeSchedule.courseAssignments ?? []).length) {
    return { hasSchedule: false, scheduledWeeklyHours: null, busyDays: [], slots: [] };
  }
  const slots = [];
  let totalMinutes = 0;
  for (const assignment of activeSchedule.courseAssignments ?? []) {
    const offeringSlots = assignment.courseOfferingId?.slots ?? [];
    const assignedIds = new Set((assignment.assignedSlotIds ?? []).map(String));
    for (const slot of offeringSlots) {
      if (assignedIds.size && !assignedIds.has(String(slot._id))) continue;
      const startMin = parseMinutes(slot.startTime);
      const endMin = parseMinutes(slot.endTime);
      if (startMin != null && endMin != null && endMin > startMin) {
        totalMinutes += endMin - startMin;
      }
      slots.push({ day: slot.day, startTime: slot.startTime, endTime: slot.endTime, startMin, endMin });
    }
  }
  const busyDays = [...new Set(slots.map((slot) => slot.day).filter(Boolean))].sort((a, b) => a - b);
  return {
    hasSchedule: slots.length > 0,
    scheduledWeeklyHours: slots.length > 0 ? Math.round((totalMinutes / 60) * 10) / 10 : null,
    busyDays,
    slots,
  };
}

export function assessWilCompatibility(opportunity, timetableSummary, preferences = {}) {
  const isWil = WIL_TYPES.includes(opportunity.type) || opportunity.estimatedWeeklyHours != null;
  if (!isWil) return null;

  const warnings = [];
  const notes = [];
  const weeklyHours = opportunity.estimatedWeeklyHours;
  const capacity = preferences?.sustainableWeeklyHours;

  if (!timetableSummary?.hasSchedule) {
    warnings.push('No processed timetable is recorded for your current term. Free time is never inferred from missing schedule data.');
  } else {
    notes.push(`Known timetable: ${timetableSummary.scheduledWeeklyHours} hrs/week across ${timetableSummary.busyDays.length} scheduled day${timetableSummary.busyDays.length === 1 ? '' : 's'}.`);
    if (opportunity.scheduleDays?.length && opportunity.scheduleStartTime && opportunity.scheduleEndTime) {
      const oppStart = parseMinutes(opportunity.scheduleStartTime);
      const oppEnd = parseMinutes(opportunity.scheduleEndTime);
      const conflictingDays = new Set();
      for (const slot of timetableSummary.slots) {
        if (!opportunity.scheduleDays.includes(slot.day)) continue;
        if (oppStart != null && oppEnd != null && slot.startMin != null && slot.endMin != null && oppStart < slot.endMin && slot.startMin < oppEnd) {
          conflictingDays.add(DAY_NAMES[slot.day] ?? `Day ${slot.day}`);
        }
      }
      if (conflictingDays.size) {
        warnings.push(`Likely timetable conflict on: ${[...conflictingDays].join(', ')} (${opportunity.scheduleStartTime}–${opportunity.scheduleEndTime}).`);
      }
    }
    if (weeklyHours != null && timetableSummary.scheduledWeeklyHours != null && timetableSummary.scheduledWeeklyHours + weeklyHours > 45) {
      warnings.push(`Combined scheduled classes (${timetableSummary.scheduledWeeklyHours} hrs/wk) and this opportunity (${weeklyHours} hrs/wk) exceed 45 hrs/wk and risk overload.`);
    }
  }

  if (weeklyHours == null) {
    warnings.push('Weekly time commitment is not listed on this opportunity; confirm expected hours with the official provider.');
  } else if (capacity == null) {
    warnings.push('Set your sustainable weekly hours in private preferences to evaluate personal workload capacity.');
  } else if (weeklyHours > capacity) {
    warnings.push(`Opportunity requires about ${weeklyHours} hrs/week, exceeding your declared sustainable capacity of ${capacity} hrs/week.`);
  } else {
    notes.push(`Fits within your declared sustainable capacity (${weeklyHours} / ${capacity} hrs/week).`);
  }

  const hasOverloadOrConflict = warnings.some((item) => /conflict|exceeding|exceed 45/i.test(item));
  let status = 'COMPATIBLE';
  if (!timetableSummary?.hasSchedule) {
    status = hasOverloadOrConflict ? 'OVERLOAD_OR_CONFLICT' : 'SCHEDULE_MISSING';
  } else if (hasOverloadOrConflict) {
    status = 'OVERLOAD_OR_CONFLICT';
  } else if (warnings.length) {
    status = 'CAUTION';
  }

  return {
    status,
    scheduledWeeklyHours: timetableSummary?.scheduledWeeklyHours ?? null,
    estimatedWeeklyHours: weeklyHours ?? null,
    sustainableWeeklyHours: capacity ?? null,
    warnings,
    notes,
    disclaimer: 'Read-only workload check. GUC Futures never edits your schedule or infers free time from missing schedule data.',
  };
}

function presentOpportunity(opportunity, student, preferences, documentedCompetencyKeys, savedPathwayIdSet, timetableSummary) {
  const requiredKeys = opportunity.eligibilityRules?.requiredCompetencyKeys ?? [];
  const matchedKeys = requiredKeys.filter((key) => documentedCompetencyKeys.has(key));
  const oppPathwayIds = (opportunity.pathwayIds ?? []).map(String);
  const matchesSavedPathway = oppPathwayIds.some((id) => savedPathwayIdSet.has(id));
  const matchingReasons = [];
  let matchScore = 0;

  if (matchesSavedPathway) {
    matchingReasons.push('Directly linked to one of your saved GUC Futures pathways.');
    matchScore += 3;
  }
  if ((opportunity.eligibilityRules?.eligibleMajors ?? []).length) {
    const majorMatch = matchesFacultyOrMajor(opportunity.eligibilityRules.eligibleMajors, student);
    if (majorMatch.matched && majorMatch.via && majorMatch.via !== 'OPEN') {
      matchingReasons.push(
        majorMatch.via === 'ALL_MAJORS'
          ? 'Open to all GUC majors and faculties.'
          : `Matches your ${majorMatch.via}.`,
      );
      matchScore += 2;
    }
  }
  if (matchedKeys.length) {
    matchingReasons.push(`Your record maps to ${matchedKeys.join(', ')}.`);
    matchScore += 2;
  }
  const preferredLocations = (preferences?.locations ?? []).map((item) => item.toLowerCase());
  if (preferredLocations.length && preferredLocations.some((loc) => opportunity.country?.toLowerCase().includes(loc) || opportunity.city?.toLowerCase().includes(loc))) {
    matchingReasons.push(`Matches your preferred location (${opportunity.country}).`);
    matchScore += 2;
  }
  if (preferences?.workMode && opportunity.workMode && (preferences.workMode === 'FLEXIBLE' || preferences.workMode === opportunity.workMode)) {
    matchingReasons.push(`Matches your ${preferences.workMode.replaceAll('_', ' ').toLowerCase()} work mode preference.`);
    matchScore += 1;
  }
  const preferredIndustries = (preferences?.industries ?? []).map((item) => item.toLowerCase());
  if (preferredIndustries.length && (opportunity.industries ?? []).some((ind) => preferredIndustries.some((pref) => ind.toLowerCase().includes(pref)))) {
    matchingReasons.push('Matches one of your saved industry interests.');
    matchScore += 1;
  }
  if (preferences?.postgraduateInterest && POSTGRAD_TYPES.includes(opportunity.type)) {
    matchingReasons.push('Aligns with your stated postgraduate study interest.');
    matchScore += 1;
  }
  const stage = inferStageSuitability(opportunity);
  if (student.currentSemester != null) {
    if (stage === 'FINAL_YEAR' && student.currentSemester >= 7) {
      matchingReasons.push('Matches your final-year academic stage.');
      matchScore += 1;
    } else if (stage === 'DURING_STUDY' && student.currentSemester <= 8) {
      matchScore += 1;
    }
  }
  if (!matchingReasons.length) matchingReasons.push('Published, verified opportunity evaluated against your recorded profile.');

  const eligibility = eligibilityFor(opportunity, student, preferences, documentedCompetencyKeys);
  return {
    id: String(opportunity._id),
    title: opportunity.title,
    summary: opportunity.summary,
    type: opportunity.type,
    gucRelationship: opportunity.gucRelationship,
    sourceUrl: opportunity.sourceUrl,
    country: opportunity.country,
    city: opportunity.city,
    workMode: opportunity.workMode ?? null,
    stage,
    stageSuitability: stageLabel(stage),
    fundingType: opportunity.fundingType ?? 'UNSPECIFIED',
    entryExpectations: opportunity.entryExpectations ?? null,
    industries: opportunity.industries ?? [],
    applicationDeadline: opportunity.applicationDeadline,
    expiresAt: opportunity.expiresAt,
    estimatedWeeklyHours: opportunity.estimatedWeeklyHours,
    durationWeeks: opportunity.durationWeeks ?? null,
    scadSource: opportunity.scadSource ?? null,
    applicationInstructions: opportunity.applicationInstructions ?? null,
    scadCredit: assessOpportunityScadCredit(opportunity, student),
    pathwayIds: oppPathwayIds,
    matchesSavedPathway,
    matchScore,
    eligibility,
    matchingReasons,
    missingConditions: eligibility.missingConditions ?? [],
    wilCompatibility: assessWilCompatibility(opportunity, timetableSummary, preferences),
  };
}

export async function listStudentOpportunities(studentId) {
  const student = await Student.findById(studentId).select('currentSemester gpa studentType major faculty').lean();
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
  const [tracking, profile, academicEvidence, timetableSummary] = await Promise.all([
    StudentOpportunityTracker.find({ studentId, opportunityId: { $in: opportunities.map((item) => item._id) } }).select('opportunityId status').lean(),
    StudentFutureProfile.findOne({ studentId }).select('preferences savedPathwayIds').lean(),
    getAcademicEvidenceMap(studentId),
    loadStudentTimetableSummary(studentId),
  ]);
  const trackedStatusByOpportunity = new Map(tracking.map((item) => [String(item.opportunityId), item.status]));
  const documentedCompetencyKeys = new Set(academicEvidence.map((item) => item.competencyKey));
  const savedPathwayIdSet = new Set((profile?.savedPathwayIds ?? []).map(String));
  const stateRank = { ELIGIBLE: 0, NEEDS_CONFIRMATION: 1, NOT_ELIGIBLE: 2 };

  return opportunities
    .map((opportunity) => ({
      ...presentOpportunity(opportunity, student, profile?.preferences, documentedCompetencyKeys, savedPathwayIdSet, timetableSummary),
      trackingStatus: trackedStatusByOpportunity.get(String(opportunity._id)) ?? null,
    }))
    .sort((left, right) => {
      const rankDiff = (stateRank[left.eligibility.state] ?? 3) - (stateRank[right.eligibility.state] ?? 3);
      if (rankDiff !== 0) return rankDiff;
      return right.matchScore - left.matchScore;
    });
}

export function buildPathwayGuidance({ pathways, savedPathwayIds, academicEvidence, courseMappings, upcomingTerms }) {
  const evidenceKeys = new Set(academicEvidence.map((item) => item.competencyKey));
  const savedSet = new Set(savedPathwayIds);
  const coursesByCompetency = new Map();
  for (const map of courseMappings) {
    if (!map.courseId) continue;
    const list = coursesByCompetency.get(map.competencyKey) ?? [];
    list.push({ id: String(map.courseId._id), courseCode: map.courseId.courseCode, name: map.courseId.name });
    coursesByCompetency.set(map.competencyKey, list);
  }
  const termLabels = upcomingTerms.length
    ? upcomingTerms.slice(0, 3).map((term) => `${term.season} ${term.academicYear}`)
    : ['Current / Next Term', 'Following Term', 'Final / Postgraduate Horizon'];

  return pathways.map((pathway) => {
    const total = (pathway.competencyKeys ?? []).length;
    const coveredKeys = (pathway.competencyKeys ?? []).filter((key) => evidenceKeys.has(key));
    const missingKeys = (pathway.competencyKeys ?? []).filter((key) => !evidenceKeys.has(key));
    const recommendedActions = [];

    for (const key of missingKeys) {
      const mappedCourses = (coursesByCompetency.get(key) ?? []).slice(0, 2);
      if (mappedCourses.length) {
        recommendedActions.push({
          competencyKey: key,
          actionType: 'COURSE_RELEVANCE',
          title: `Explore ${mappedCourses.map((c) => `${c.courseCode} (${c.name})`).join(' or ')}`,
          reason: `Mapped by coordinators to build ${readableCompetency(key)}. Course relevance is guidance only and does not determine official course eligibility.`,
        });
      } else {
        recommendedActions.push({
          competencyKey: key,
          actionType: 'PORTFOLIO_OR_EXPERIENCE',
          title: `Build evidence for ${readableCompetency(key)}`,
          reason: `No completed, planned, or personal evidence currently documents ${readableCompetency(key)} for this pathway. Consider a portfolio project, certification, or research exposure.`,
        });
      }
    }
    for (const experience of (pathway.suggestedExperiences ?? []).slice(0, 2)) {
      recommendedActions.push({
        competencyKey: null,
        actionType: 'SUGGESTED_EXPERIENCE',
        title: experience,
        reason: `Recommended curated experience for the ${pathway.title} direction.`,
      });
    }

    const experienceThreshold = Math.max(1, Math.ceil(total / 2));
    const milestones = [
      {
        stage: 'Foundation',
        termHorizon: termLabels[0] ?? 'Current / Next Term',
        status: total > 0 && coveredKeys.length >= 1 ? 'REACHED' : 'IN_PROGRESS',
        progressText: `${Math.min(coveredKeys.length, 1)}/1 core competency documented`,
        focus: missingKeys[0] ? `Establish ${readableCompetency(missingKeys[0])}` : 'Foundation evidence is in place.',
      },
      {
        stage: 'Experience-ready',
        termHorizon: termLabels[1] ?? 'Following Term',
        status: total > 0 && coveredKeys.length >= experienceThreshold ? 'REACHED' : 'UPCOMING',
        progressText: `${Math.min(coveredKeys.length, experienceThreshold)}/${experienceThreshold} competencies documented`,
        focus: missingKeys.length ? `Build ${missingKeys.slice(0, 2).map(readableCompetency).join(' & ')}` : 'Ready to pursue pathway internships or applied experiences.',
      },
      {
        stage: 'Postgraduate-ready',
        termHorizon: termLabels[2] ?? 'Final / Postgraduate Horizon',
        status: total > 0 && coveredKeys.length >= total ? 'REACHED' : 'UPCOMING',
        progressText: `${coveredKeys.length}/${total} pathway competencies documented`,
        focus: missingKeys.length ? `Close remaining ${missingKeys.length} gap${missingKeys.length === 1 ? '' : 's'} and confirm provider requirements.` : 'All pathway competencies are documented.',
      },
    ];

    return {
      pathwayId: pathway.id,
      title: pathway.title,
      category: pathway.category,
      saved: savedSet.has(pathway.id),
      coveredKeys,
      missingKeys,
      readinessPercent: total ? Math.round((coveredKeys.length / total) * 100) : 0,
      recommendedActions,
      milestones,
      disclaimer: 'Milestones and recommended actions are private preparation guidance only. They never determine course eligibility, assign courses to terms, or replace a graduation plan.',
    };
  });
}

export async function getStudentPathwayGuidance(studentId) {
  const [pathways, profile, academicEvidence, courseMappings, upcomingTerms] = await Promise.all([
    listPublishedFuturePathways(),
    getStudentFutureProfile(studentId),
    getAcademicEvidenceMap(studentId),
    CourseCompetencyMap.find({ retiredAt: null }).populate('courseId', 'courseCode name').lean(),
    AcademicTerm.find({ termEndDate: { $gte: new Date() } }).sort({ termStartDate: 1 }).limit(3).select('academicYear season').lean(),
  ]);
  return buildPathwayGuidance({
    pathways,
    savedPathwayIds: profile.savedPathwayIds,
    academicEvidence,
    courseMappings,
    upcomingTerms,
  });
}

export function buildFutureSimulation({ selectedPathways, academicEvidence, opportunities, timetableSummary, preferences }) {
  const evidenceKeys = new Set(academicEvidence.map((item) => item.competencyKey));
  const capacity = preferences?.sustainableWeeklyHours ?? null;

  const comparisons = selectedPathways.map((pathway) => {
    const total = (pathway.competencyKeys ?? []).length;
    const covered = (pathway.competencyKeys ?? []).filter((key) => evidenceKeys.has(key));
    const missing = (pathway.competencyKeys ?? []).filter((key) => !evidenceKeys.has(key));
    const relatedOpps = opportunities.filter((opp) =>
      (opp.pathwayIds ?? []).includes(pathway.id)
      || (opp.eligibilityRules?.requiredCompetencyKeys ?? []).some((key) => (pathway.competencyKeys ?? []).includes(key)));
    const unlockedTypes = [...new Set(relatedOpps.map((opp) => opp.type))];
    const postgradOpps = relatedOpps.filter((opp) => POSTGRAD_TYPES.includes(opp.type));
    const hourValues = relatedOpps.map((opp) => opp.estimatedWeeklyHours).filter((hours) => hours != null);
    const avgWeeklyHours = hourValues.length ? Math.round(hourValues.reduce((sum, h) => sum + h, 0) / hourValues.length) : null;

    let workloadImplication = 'No weekly hour estimates listed on currently linked opportunities.';
    if (avgWeeklyHours != null && capacity != null) {
      workloadImplication = avgWeeklyHours > capacity
        ? `Typical linked opportunities (~${avgWeeklyHours} hrs/wk) exceed your declared capacity (${capacity} hrs/wk).`
        : `Typical linked opportunities (~${avgWeeklyHours} hrs/wk) fit within your declared capacity (${capacity} hrs/wk).`;
    } else if (avgWeeklyHours != null) {
      workloadImplication = `Typical linked opportunities require ~${avgWeeklyHours} hrs/wk (set your sustainable capacity to compare).`;
    }
    if (!timetableSummary?.hasSchedule) {
      workloadImplication += ' Current term timetable is not recorded; free time is not inferred.';
    } else if (timetableSummary.scheduledWeeklyHours != null) {
      workloadImplication += ` Known class load: ${timetableSummary.scheduledWeeklyHours} hrs/wk.`;
    }

    return {
      pathwayId: pathway.id,
      title: pathway.title,
      category: pathway.category,
      readinessPercent: total ? Math.round((covered.length / total) * 100) : 0,
      coveredCount: covered.length,
      totalCount: total,
      likelyNextSteps: [
        ...missing.slice(0, 3).map((key) => `Build evidence for ${readableCompetency(key)}`),
        ...(pathway.suggestedExperiences ?? []).slice(0, 2),
      ],
      opportunityTypesUnlocked: unlockedTypes,
      linkedOpportunityCount: relatedOpps.length,
      postgraduatePreparation: postgradOpps.length
        ? `${postgradOpps.length} postgraduate/research/exchange route${postgradOpps.length === 1 ? '' : 's'} connected; ${missing.length ? `${missing.length} competency gap${missing.length === 1 ? '' : 's'} remaining.` : 'core competencies covered.'}`
        : (pathway.category === 'POSTGRADUATE' || pathway.category === 'RESEARCH'
          ? `Directly prepares for postgraduate/research directions (${covered.length}/${total} competencies in place).`
          : 'Primarily industry/career oriented; add research competencies if pursuing postgraduate study.'),
      workloadImplication,
      averageWeeklyHours: avgWeeklyHours,
    };
  });

  return {
    comparisons,
    disclaimer: 'Future Simulator previews preparation trade-offs only. It never modifies your official schedule, course registrations, or graduation plan.',
  };
}

export async function simulateStudentPathways(studentId, pathwayIds) {
  const uniqueIds = [...new Set(pathwayIds)].slice(0, 3);
  const now = new Date();
  const [pathways, profile, academicEvidence, opportunities, timetableSummary] = await Promise.all([
    FuturePathway.find({ _id: { $in: uniqueIds }, status: 'PUBLISHED' }).lean(),
    StudentFutureProfile.findOne({ studentId }).select('preferences savedPathwayIds').lean(),
    getAcademicEvidenceMap(studentId),
    FutureOpportunity.find({ status: 'PUBLISHED', $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }).lean(),
    loadStudentTimetableSummary(studentId),
  ]);
  const presentedPathways = pathways.map(presentPathway);
  if (!presentedPathways.length) {
    const error = new Error('Select at least one published pathway to simulate.');
    error.code = 'FUTURE_PATHWAY_NOT_FOUND';
    throw error;
  }
  return buildFutureSimulation({
    selectedPathways: presentedPathways,
    academicEvidence,
    opportunities: opportunities.map((opp) => ({ ...opp, pathwayIds: (opp.pathwayIds ?? []).map(String) })),
    timetableSummary,
    preferences: profile?.preferences ?? {},
  });
}

export function buildPostgraduateRouteComparison({ opportunities, pathways, academicEvidence, student, preferences = {} }) {
  const evidenceByKey = new Map(academicEvidence.map((item) => [item.competencyKey, item.sources]));
  const pathwayById = new Map(pathways.map((p) => [p.id, p]));

  const routes = opportunities
    .filter((opp) => POSTGRAD_TYPES.includes(opp.type))
    .map((opp) => {
      const rules = opp.eligibilityRules ?? {};
      const pathwayKeys = (opp.pathwayIds ?? []).flatMap((pid) => pathwayById.get(String(pid))?.competencyKeys ?? []);
      const relevantKeys = [...new Set([...(rules.requiredCompetencyKeys ?? []), ...pathwayKeys])];

      const expectations = [];
      if (opp.entryExpectations) expectations.push(opp.entryExpectations);
      if (rules.minimumGpa != null) expectations.push(`Minimum GPA: ${rules.minimumGpa.toFixed(1)}`);
      if (rules.minimumSemester != null) expectations.push(`From semester ${rules.minimumSemester}`);
      if (rules.eligibleMajors?.length) expectations.push(`Majors: ${rules.eligibleMajors.join(', ')}`);
      if (rules.languageRequirement) expectations.push(`Language: ${rules.languageRequirement}`);
      if (!expectations.length) expectations.push('Confirm current entry expectations on the official provider page.');

      const evidenceHeld = relevantKeys
        .filter((key) => evidenceByKey.has(key))
        .map((key) => ({
          competencyKey: key,
          sources: evidenceByKey.get(key),
        }));

      const remainingPreparation = [
        ...relevantKeys.filter((key) => !evidenceByKey.has(key)).map((key) => `Document ${readableCompetency(key)}`),
        ...(rules.languageRequirement ? [`Verify language condition: ${rules.languageRequirement}`] : []),
        ...(rules.minimumGpa != null && student?.gpa != null && student.gpa < rules.minimumGpa
          ? [`Recorded GPA is below stated ${rules.minimumGpa.toFixed(1)} expectation`]
          : []),
      ];

      return {
        id: String(opp._id ?? opp.id),
        title: opp.title,
        routeType: opp.type,
        gucRelationship: opp.gucRelationship,
        sourceUrl: opp.sourceUrl,
        location: [opp.city, opp.country].filter(Boolean).join(', '),
        fundingType: opp.fundingType ?? 'UNSPECIFIED',
        deadline: opp.applicationDeadline ?? null,
        entryExpectations: expectations,
        academicEvidenceHeld: evidenceHeld,
        remainingPreparation,
        eligibility: eligibilityFor(opp, student ?? {}, preferences, new Set(evidenceByKey.keys())),
      };
    });

  return {
    routes,
    disclaimer: 'Comparison of stated entry expectations, funding, and recorded preparation only. GUC Futures never predicts or guarantees admission or scholarship selection.',
  };
}

export async function listPostgraduateRoutes(studentId) {
  const student = await Student.findById(studentId).select('currentSemester gpa studentType major faculty').lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  const now = new Date();
  const [opportunities, pathways, academicEvidence, profile] = await Promise.all([
    FutureOpportunity.find({
      status: 'PUBLISHED',
      type: { $in: POSTGRAD_TYPES },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }).sort({ applicationDeadline: 1, title: 1 }).lean(),
    listPublishedFuturePathways(),
    getAcademicEvidenceMap(studentId),
    StudentFutureProfile.findOne({ studentId }).select('preferences').lean(),
  ]);
  return buildPostgraduateRouteComparison({
    opportunities,
    pathways,
    academicEvidence,
    student,
    preferences: profile?.preferences ?? {},
  });
}

export async function updateStudentOpportunityTracker({ studentId, opportunityId, status }) {
  if (status === null) {
    await StudentOpportunityTracker.deleteOne({ studentId, opportunityId });
    return { opportunityId: String(opportunityId), status: null };
  }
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
  const students = await Student.find({ assignedAdvisorId: advisorUserId, studentType: 'ADVISING' })
    .select('_id userId studentNumber faculty major currentSemester')
    .lean();
  if (!students.length) return [];
  const [profiles, upcomingTerms] = await Promise.all([
    StudentFutureProfile.find({
      studentId: { $in: students.map((item) => item._id) },
    }).select('studentId pathwaySharing updatedAt').lean(),
    AcademicTerm.find({ termEndDate: { $gte: new Date() } }).sort({ termStartDate: 1 }).select('academicYear season').lean(),
  ]);
  if (!profiles.length) return [];

  // Consolidate by studentId in chronological order so legacy duplicate profiles
  // never render the same student multiple times and latest share state wins.
  const orderedProfiles = [...profiles].sort(
    (left, right) => new Date(left.updatedAt ?? 0).getTime() - new Date(right.updatedAt ?? 0).getTime(),
  );
  const sharesByStudentId = new Map();
  for (const profile of orderedProfiles) {
    const sid = String(profile.studentId);
    const pathwayMap = sharesByStudentId.get(sid) ?? new Map();
    for (const share of profile.pathwaySharing ?? []) {
      const pid = String(share.pathwayId);
      const prev = pathwayMap.get(pid);
      pathwayMap.set(pid, {
        pathwayId: pid,
        sharedWithAdvisor: Boolean(share.sharedWithAdvisor),
        preparationGoal: share.preparationGoal || prev?.preparationGoal || '',
      });
    }
    sharesByStudentId.set(sid, pathwayMap);
  }

  const userIds = students.map((item) => item.userId);
  const sharedPathwayIds = [...new Set(
    [...sharesByStudentId.values()].flatMap((pathwayMap) => [...pathwayMap.values()]
      .filter((share) => share.sharedWithAdvisor)
      .map((share) => share.pathwayId)),
  )];
  if (!sharedPathwayIds.length) return [];

  const [users, pathways] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select('fullName').lean(),
    FuturePathway.find({ _id: { $in: sharedPathwayIds }, status: 'PUBLISHED' })
      .select('title summary category competencyKeys futureRoutes')
      .lean(),
  ]);

  const allKeys = [...new Set(pathways.flatMap((pathway) => pathway.competencyKeys ?? []))];
  const competencies = allKeys.length
    ? await FutureCompetency.find({ key: { $in: allKeys } }).select('key label').lean()
    : [];
  const labelByKey = new Map(competencies.map((comp) => [comp.key, comp.label]));
  const userById = new Map(users.map((item) => [String(item._id), item]));
  const studentById = new Map(students.map((item) => [String(item._id), item]));
  const pathwayById = new Map(pathways.map((item) => [String(item._id), item]));

  return [...sharesByStudentId.entries()].map(([sid, pathwayMap]) => {
    const student = studentById.get(sid);
    if (!student) return null;
    const shared = [...pathwayMap.values()]
      .filter((share) => share.sharedWithAdvisor)
      .map((share) => {
        const pathway = pathwayById.get(share.pathwayId);
        if (!pathway) return null;
        return {
          id: String(pathway._id),
          title: pathway.title,
          summary: pathway.summary ?? '',
          category: pathway.category,
          preparationGoal: share.preparationGoal ?? '',
          futureRoutes: pathway.futureRoutes ?? [],
          competencies: (pathway.competencyKeys ?? []).map((key) => ({
            key,
            label: labelByKey.get(key) ?? readableCompetency(key),
          })),
        };
      })
      .filter(Boolean);
    if (!shared.length) return null;
    return {
      studentId: String(student._id),
      studentNumber: student.studentNumber,
      studentName: userById.get(String(student.userId))?.fullName ?? 'Advising student',
      faculty: student.faculty ?? null,
      major: student.major ?? null,
      currentSemester: student.currentSemester ?? null,
      pathways: shared,
      upcomingTerms: upcomingTerms.map((term) => ({ id: String(term._id), label: `${term.season} ${term.academicYear}` })),
    };
  }).filter(Boolean).sort((left, right) => left.studentName.localeCompare(right.studentName));
}

async function computeElectiveRelevance({ studentId, pathwayId, termId }) {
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
  const electiveCourses = eligibility.courses.filter((course) => course.courseType === 'ELECTIVE');
  const pathwayKeys = pathway.competencyKeys ?? [];
  const mappings = electiveCourses.length && pathwayKeys.length
    ? await CourseCompetencyMap.find({ courseId: { $in: electiveCourses.map((course) => course.courseId) }, competencyKey: { $in: pathwayKeys }, retiredAt: null }).lean()
    : [];
  const keysByCourse = new Map();
  const coveredSet = new Set();
  for (const mapping of mappings) {
    const courseId = String(mapping.courseId);
    const existing = keysByCourse.get(courseId) ?? [];
    if (!existing.includes(mapping.competencyKey)) existing.push(mapping.competencyKey);
    keysByCourse.set(courseId, existing);
    coveredSet.add(mapping.competencyKey);
  }
  const matchedCourses = electiveCourses
    .map((course) => ({ ...course, relevantCompetencyKeys: keysByCourse.get(course.courseId) ?? [] }))
    .filter((course) => course.relevantCompetencyKeys.length);

  return {
    pathway: { id: String(pathway._id), title: pathway.title, competencyKeys: pathwayKeys },
    term: { id: String(term._id), academicYear: term.academicYear, season: term.season },
    totalEligibleElectives: electiveCourses.length,
    coveredCompetencyKeys: pathwayKeys.filter((key) => coveredSet.has(key)),
    uncoveredCompetencyKeys: pathwayKeys.filter((key) => !coveredSet.has(key)),
    courses: matchedCourses,
    note: 'Read-only guidance based on the existing eligible-course result. It does not determine official eligibility or add a course to a schedule.',
  };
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
  return computeElectiveRelevance({ studentId, pathwayId, termId });
}

export async function getCoordinatorPathwayCourseRelevance({ studentId, pathwayId, termId }) {
  const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' }).select('_id').lean();
  if (!student) {
    const error = new Error('No advising student was found.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  return computeElectiveRelevance({ studentId, pathwayId, termId });
}

export async function listCoordinatorElectiveContext() {
  const [students, pathways, upcomingTerms] = await Promise.all([
    Student.find({ studentType: 'ADVISING' }).select('_id userId studentNumber faculty major currentSemester').sort({ studentNumber: 1 }).lean(),
    listPublishedFuturePathways(),
    AcademicTerm.find({ termEndDate: { $gte: new Date() } }).sort({ termStartDate: 1 }).select('academicYear season').lean(),
  ]);
  const users = students.length
    ? await User.find({ _id: { $in: students.map((s) => s.userId) } }).select('fullName').lean()
    : [];
  const userById = new Map(users.map((u) => [String(u._id), u]));
  return {
    students: students.map((student) => ({
      id: String(student._id),
      studentNumber: student.studentNumber,
      studentName: userById.get(String(student.userId))?.fullName ?? 'Advising student',
      faculty: student.faculty,
      major: student.major,
      currentSemester: student.currentSemester,
    })),
    pathways: pathways.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      competencyKeys: p.competencyKeys ?? [],
    })),
    upcomingTerms: upcomingTerms.map((term) => ({ id: String(term._id), label: `${term.season} ${term.academicYear}` })),
  };
}

export async function getPrivacySafeFutureInsights() {
  const MIN_DISTINCT_STUDENTS = 5;
  const [pathwayGroups, opportunityGroups] = await Promise.all([
    StudentFutureProfile.aggregate([
      { $unwind: '$savedPathwayIds' },
      { $group: { _id: '$savedPathwayIds', studentIds: { $addToSet: '$studentId' } } },
      { $project: { studentCount: { $size: '$studentIds' } } },
      { $match: { studentCount: { $gte: MIN_DISTINCT_STUDENTS } } },
      { $sort: { studentCount: -1 } },
    ]),
    StudentOpportunityTracker.aggregate([
      { $group: { _id: '$opportunityId', studentIds: { $addToSet: '$studentId' } } },
      { $project: { studentCount: { $size: '$studentIds' } } },
      { $match: { studentCount: { $gte: MIN_DISTINCT_STUDENTS } } },
      { $sort: { studentCount: -1 } },
    ]),
  ]);

  const safePathwayGroups = (pathwayGroups ?? []).filter((group) => group.studentCount >= MIN_DISTINCT_STUDENTS);
  const safeOpportunityGroups = (opportunityGroups ?? []).filter((group) => group.studentCount >= MIN_DISTINCT_STUDENTS);

  const [pathways, opportunities] = await Promise.all([
    FuturePathway.find({ _id: { $in: safePathwayGroups.map((group) => group._id) } }).select('title category').lean(),
    FutureOpportunity.find({ _id: { $in: safeOpportunityGroups.map((group) => group._id) } }).select('title type country').lean(),
  ]);
  const pathwayById = new Map(pathways.map((pathway) => [String(pathway._id), pathway]));
  const opportunityById = new Map(opportunities.map((opp) => [String(opp._id), opp]));

  return {
    minimumDistinctStudents: MIN_DISTINCT_STUDENTS,
    pathways: safePathwayGroups.map((group) => ({
      pathway: pathwayById.get(String(group._id))?.title ?? 'Retired pathway',
      category: pathwayById.get(String(group._id))?.category ?? null,
      studentCount: group.studentCount,
    })),
    opportunities: safeOpportunityGroups.map((group) => ({
      opportunity: opportunityById.get(String(group._id))?.title ?? 'Archived opportunity',
      type: opportunityById.get(String(group._id))?.type ?? null,
      country: opportunityById.get(String(group._id))?.country ?? null,
      studentCount: group.studentCount,
    })),
  };
}

export async function createFutureOpportunity(input, userId) {
  assertTemporalConsistency(input);
  const now = new Date();
  if (input.status === 'PUBLISHED' && input.expiresAt && new Date(input.expiresAt) <= now) {
    const error = new Error('Cannot publish an expired opportunity. Provide a future expiry date first.');
    error.code = 'FUTURE_OPPORTUNITY_EXPIRED';
    throw error;
  }
  const [requiredCompetencyKeys, pathwayIds] = await Promise.all([
    requireActiveCompetencyKeys(input.eligibilityRules.requiredCompetencyKeys),
    requireValidPathwayIds(input.pathwayIds),
  ]);
  const opportunity = await FutureOpportunity.create({
    ...input,
    industries: dedupeStrings(input.industries),
    pathwayIds,
    eligibilityRules: {
      ...input.eligibilityRules,
      eligibleMajors: dedupeStrings(input.eligibilityRules.eligibleMajors),
      requiredCompetencyKeys,
    },
    publishedAt: input.status === 'PUBLISHED' ? now : null,
    lastVerifiedAt: input.status === 'PUBLISHED' ? now : null,
    lastVerifiedByUserId: input.status === 'PUBLISHED' ? userId : null,
    createdByUserId: userId,
  });
  return { id: String(opportunity._id), title: opportunity.title, status: opportunity.status };
}

export async function updateFutureOpportunity({ resourceId, input, userId }) {
  const existing = await FutureOpportunity.findById(resourceId).lean();
  if (!existing) {
    const error = new Error('The selected GUC Futures opportunity was not found.');
    error.code = 'FUTURE_OPPORTUNITY_NOT_FOUND';
    throw error;
  }
  const { reverify, ...fields } = input;
  const effectiveDeadline = fields.applicationDeadline !== undefined ? fields.applicationDeadline : existing.applicationDeadline;
  const effectiveExpiry = fields.expiresAt !== undefined ? fields.expiresAt : existing.expiresAt;
  const effectiveStart = fields.scheduleStartTime !== undefined ? fields.scheduleStartTime : existing.scheduleStartTime;
  const effectiveEnd = fields.scheduleEndTime !== undefined ? fields.scheduleEndTime : existing.scheduleEndTime;
  assertTemporalConsistency({
    applicationDeadline: effectiveDeadline,
    expiresAt: effectiveExpiry,
    scheduleStartTime: effectiveStart,
    scheduleEndTime: effectiveEnd,
  });

  const update = { ...fields };
  if (fields.industries !== undefined) update.industries = dedupeStrings(fields.industries);
  if (fields.pathwayIds !== undefined) {
    update.pathwayIds = await requireValidPathwayIds(fields.pathwayIds, existing.pathwayIds);
  }
  if (fields.eligibilityRules !== undefined) {
    const requiredCompetencyKeys = fields.eligibilityRules.requiredCompetencyKeys !== undefined
      ? await requireActiveCompetencyKeys(
        fields.eligibilityRules.requiredCompetencyKeys,
        existing.eligibilityRules?.requiredCompetencyKeys,
      )
      : (existing.eligibilityRules?.requiredCompetencyKeys ?? []);
    update.eligibilityRules = {
      ...existing.eligibilityRules,
      ...fields.eligibilityRules,
      eligibleMajors: fields.eligibilityRules.eligibleMajors !== undefined
        ? dedupeStrings(fields.eligibilityRules.eligibleMajors)
        : (existing.eligibilityRules?.eligibleMajors ?? []),
      requiredCompetencyKeys,
    };
  }
  const transitioningToPublished = existing.status !== 'PUBLISHED' && fields.status === 'PUBLISHED';
  if (reverify || transitioningToPublished) {
    const now = new Date();
    if (effectiveExpiry && new Date(effectiveExpiry) <= now) {
      const error = new Error('Cannot publish or re-verify an expired opportunity. Provide a future expiry date first.');
      error.code = 'FUTURE_OPPORTUNITY_EXPIRED';
      throw error;
    }
    update.lastVerifiedAt = now;
    update.lastVerifiedByUserId = userId;
    if (transitioningToPublished) update.publishedAt = existing.publishedAt ?? now;
  }
  const opportunity = await FutureOpportunity.findByIdAndUpdate(resourceId, { $set: update }, { new: true, runValidators: true }).lean();
  if (existing.status !== 'ARCHIVED' && fields.status === 'ARCHIVED') {
    try { await notifyOpportunityLifecycleChange({ opportunity, reason: 'ARCHIVED' }); }
    catch { /* Reminder service will retry if immediate notification fails */ }
  }
  return { id: String(opportunity._id), title: opportunity.title, status: opportunity.status, expiresAt: opportunity.expiresAt, lastVerifiedAt: opportunity.lastVerifiedAt };
}

export async function deleteFutureOpportunity({ resourceId }) {
  const existing = await FutureOpportunity.findById(resourceId).lean();
  if (!existing) {
    const error = new Error('The selected GUC Futures opportunity was not found.');
    error.code = 'FUTURE_OPPORTUNITY_NOT_FOUND';
    throw error;
  }
  try {
    await notifyOpportunityLifecycleChange({ opportunity: existing, reason: 'REMOVED' });
  } catch { /* Proceed with removal even if notification fails */ }
  await FutureOpportunity.findByIdAndDelete(resourceId).lean();
  await StudentOpportunityTracker.deleteMany({ opportunityId: resourceId });
  return { id: String(existing._id), removed: true };
}

export async function listFutureCatalog() {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - VERIFICATION_STALE_DAYS * 86400000);
  const expirySoonCutoff = new Date(now.getTime() + EXPIRY_WARNING_DAYS * 86400000);

  const [pathways, opportunities, competencies, courseMappings, milestoneMappings] = await Promise.all([
    FuturePathway.find({}).populate('createdByUserId', 'fullName').sort({ updatedAt: -1 }).lean(),
    FutureOpportunity.find({})
      .populate('lastVerifiedByUserId', 'fullName')
      .populate('createdByUserId', 'fullName')
      .sort({ updatedAt: -1 })
      .lean(),
    FutureCompetency.find({}).sort({ category: 1, label: 1 }).lean(),
    CourseCompetencyMap.find({ retiredAt: null }).select('competencyKey').lean(),
    AcademicMilestoneCompetencyMap.find({ retiredAt: null }).select('competencyKey').lean(),
  ]);

  const usageByKey = new Map();
  const ensureUsage = (key) => {
    if (!usageByKey.has(key)) {
      usageByKey.set(key, { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 });
    }
    return usageByKey.get(key);
  };
  for (const pathway of pathways) {
    for (const key of pathway.competencyKeys ?? []) ensureUsage(key).pathwayCount += 1;
  }
  for (const opp of opportunities) {
    for (const key of opp.eligibilityRules?.requiredCompetencyKeys ?? []) ensureUsage(key).opportunityCount += 1;
  }
  for (const map of courseMappings) ensureUsage(map.competencyKey).courseMappingCount += 1;
  for (const map of milestoneMappings) ensureUsage(map.competencyKey).milestoneMappingCount += 1;

  return {
    pathways: pathways.map((pathway) => ({
      ...presentPathway(pathway),
      status: pathway.status,
      publishedAt: pathway.publishedAt,
      createdByName: pathway.createdByUserId?.fullName ?? null,
      updatedAt: pathway.updatedAt,
    })),
    opportunities: opportunities.map((opportunity) => {
      const isExpired = Boolean(opportunity.expiresAt && new Date(opportunity.expiresAt) <= now);
      const isExpiringSoon = Boolean(opportunity.expiresAt && new Date(opportunity.expiresAt) > now && new Date(opportunity.expiresAt) <= expirySoonCutoff);
      const isStale = !opportunity.lastVerifiedAt || new Date(opportunity.lastVerifiedAt) <= staleCutoff;
      const verificationReasons = [];
      if (opportunity.status === 'DRAFT') verificationReasons.push('DRAFT');
      if (opportunity.status === 'PUBLISHED') {
        if (isExpired) verificationReasons.push('EXPIRED');
        if (isExpiringSoon) verificationReasons.push('EXPIRING_SOON');
        if (isStale) verificationReasons.push('STALE_VERIFICATION');
      }
      const awaitingVerification = verificationReasons.length > 0;
      const verificationStatus = opportunity.status === 'ARCHIVED'
        ? 'ARCHIVED'
        : opportunity.status === 'DRAFT'
          ? 'AWAITING_VERIFICATION'
          : isExpired
            ? 'EXPIRED'
            : (isStale || isExpiringSoon)
              ? 'NEEDS_REVERIFICATION'
              : 'VERIFIED';

      return {
        id: String(opportunity._id),
        title: opportunity.title,
        summary: opportunity.summary,
        type: opportunity.type,
        gucRelationship: opportunity.gucRelationship,
        sourceUrl: opportunity.sourceUrl,
        country: opportunity.country,
        city: opportunity.city,
        workMode: opportunity.workMode ?? null,
        stage: opportunity.stage ?? 'ANY',
        fundingType: opportunity.fundingType ?? 'UNSPECIFIED',
        entryExpectations: opportunity.entryExpectations ?? null,
        industries: opportunity.industries ?? [],
        scheduleDays: opportunity.scheduleDays ?? [],
        scheduleStartTime: opportunity.scheduleStartTime ?? null,
        scheduleEndTime: opportunity.scheduleEndTime ?? null,
        applicationDeadline: opportunity.applicationDeadline,
        expiresAt: opportunity.expiresAt,
        estimatedWeeklyHours: opportunity.estimatedWeeklyHours,
        durationWeeks: opportunity.durationWeeks ?? null,
        scadSource: opportunity.scadSource ?? null,
        applicationInstructions: opportunity.applicationInstructions ?? null,
        pathwayIds: (opportunity.pathwayIds ?? []).map(String),
        eligibilityRules: opportunity.eligibilityRules ?? {},
        status: opportunity.status,
        isExpired,
        isExpiringSoon,
        isStale,
        awaitingVerification,
        verificationStatus,
        verificationReasons,
        lastVerifiedAt: opportunity.lastVerifiedAt,
        lastVerifiedByName: opportunity.lastVerifiedByUserId?.fullName ?? null,
        createdByName: opportunity.createdByUserId?.fullName ?? null,
        updatedAt: opportunity.updatedAt,
      };
    }),
    competencies: competencies.map((competency) => ({
      key: competency.key,
      label: competency.label,
      description: competency.description,
      category: competency.category,
      retiredAt: competency.retiredAt,
      usage: usageByKey.get(competency.key) ?? { pathwayCount: 0, opportunityCount: 0, courseMappingCount: 0, milestoneMappingCount: 0 },
    })),
  };
}

export async function createFutureCompetency(input) {
  const normalizedKey = input.key.trim().toUpperCase();
  const existing = await FutureCompetency.findOne({ key: normalizedKey }).select('key retiredAt').lean();
  if (existing) {
    const stateNote = existing.retiredAt ? ' It is currently retired — reactivate or edit it instead.' : ' Edit the existing definition instead.';
    const error = new Error(`Controlled competency "${normalizedKey}" already exists.${stateNote}`);
    error.code = 'FUTURE_COMPETENCY_EXISTS';
    throw error;
  }
  const competency = await FutureCompetency.create({
    ...input,
    key: normalizedKey,
    retiredAt: null,
  });
  return {
    key: competency.key,
    label: competency.label,
    description: competency.description,
    category: competency.category,
    retiredAt: competency.retiredAt,
  };
}

export async function updateFutureCompetency({ key, input }) {
  const normalizedKey = key.trim().toUpperCase();
  const existing = await FutureCompetency.findOne({ key: normalizedKey }).lean();
  if (!existing) {
    const error = new Error('That controlled competency was not found.');
    error.code = 'FUTURE_COMPETENCY_NOT_FOUND';
    throw error;
  }
  const { retired, ...fields } = input;
  const retiredAt = retired ? (existing.retiredAt ?? new Date()) : null;
  const competency = await FutureCompetency.findOneAndUpdate(
    { key: normalizedKey },
    { $set: { ...fields, retiredAt } },
    { new: true, runValidators: true },
  ).lean();
  return {
    key: competency.key,
    label: competency.label,
    description: competency.description,
    category: competency.category,
    retiredAt: competency.retiredAt,
  };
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
  const existing = await Model.findById(resourceId).lean();
  if (!existing) {
    const error = new Error('The selected GUC Futures resource was not found.');
    error.code = 'FUTURE_RESOURCE_NOT_FOUND';
    throw error;
  }
  const update = { status };
  const now = new Date();
  if (status === 'PUBLISHED') {
    if (!isPathway && existing.expiresAt && new Date(existing.expiresAt) <= now) {
      const error = new Error('This opportunity has expired. Extend its expiry date before publishing.');
      error.code = 'FUTURE_OPPORTUNITY_EXPIRED';
      throw error;
    }
    update.publishedAt = existing.publishedAt ?? now;
    if (!isPathway) {
      update.lastVerifiedAt = now;
      update.lastVerifiedByUserId = userId;
    }
  }
  const resource = await Model.findByIdAndUpdate(resourceId, { $set: update }, { new: true }).lean();
  if (!isPathway && existing.status !== 'ARCHIVED' && status === 'ARCHIVED') {
    try { await notifyOpportunityLifecycleChange({ opportunity: resource, reason: 'ARCHIVED', now }); }
    catch { /* Reminder service will retry if immediate notification fails */ }
  }
  return { id: String(resource._id), status: resource.status };
}

export async function reverifyFutureOpportunity({ resourceId, userId, expiresAt, applicationDeadline }) {
  const now = new Date();
  const existing = await FutureOpportunity.findOne({
    _id: resourceId,
    status: { $in: ['DRAFT', 'PUBLISHED'] },
  }).lean();
  if (!existing) {
    const error = new Error('Only a draft or published opportunity can be verified.');
    error.code = 'FUTURE_OPPORTUNITY_NOT_FOUND';
    throw error;
  }

  const effectiveExpiresAt = expiresAt !== undefined ? expiresAt : existing.expiresAt;
  const effectiveDeadline = applicationDeadline !== undefined ? applicationDeadline : existing.applicationDeadline;

  if (expiresAt !== undefined && expiresAt !== null && new Date(expiresAt) <= now) {
    const error = new Error('Extended expiry date must be in the future.');
    error.code = 'FUTURE_OPPORTUNITY_EXPIRED';
    throw error;
  }
  if (effectiveExpiresAt && new Date(effectiveExpiresAt) <= now) {
    const error = new Error('This opportunity has expired. Provide a future expiry date to extend and re-verify it.');
    error.code = 'FUTURE_OPPORTUNITY_EXPIRED';
    throw error;
  }
  assertTemporalConsistency({ applicationDeadline: effectiveDeadline, expiresAt: effectiveExpiresAt });

  const update = {
    lastVerifiedAt: now,
    lastVerifiedByUserId: userId,
    status: 'PUBLISHED',
    publishedAt: existing.publishedAt ?? now,
  };
  if (expiresAt !== undefined) update.expiresAt = expiresAt;
  if (applicationDeadline !== undefined) update.applicationDeadline = applicationDeadline;

  const opportunity = await FutureOpportunity.findByIdAndUpdate(
    resourceId,
    { $set: update },
    { new: true },
  ).lean();
  return {
    id: String(opportunity._id),
    status: opportunity.status,
    lastVerifiedAt: opportunity.lastVerifiedAt,
    expiresAt: opportunity.expiresAt,
    applicationDeadline: opportunity.applicationDeadline,
  };
}

export async function listCoordinatorCourseMappings() {
  const [courses, mappings, milestoneMappings, allCompetencies, publishedPathways] = await Promise.all([
    Course.find({}).select('courseCode name courseType creditHours curriculumPlacements').sort({ courseCode: 1 }).lean(),
    CourseCompetencyMap.find({ retiredAt: null }).populate('courseId', 'courseCode name courseType creditHours curriculumPlacements').sort({ competencyKey: 1 }).lean(),
    AcademicMilestoneCompetencyMap.find({ retiredAt: null }).sort({ milestoneType: 1, competencyKey: 1 }).lean(),
    FutureCompetency.find({}).select('key label category description retiredAt').sort({ category: 1, key: 1 }).lean(),
    FuturePathway.find({ status: 'PUBLISHED' }).select('title category competencyKeys').sort({ title: 1 }).lean(),
  ]);

  const compByKey = new Map(allCompetencies.map((c) => [c.key, c]));
  const pathwaysByKey = new Map();
  for (const pathway of publishedPathways) {
    for (const key of pathway.competencyKeys ?? []) {
      const list = pathwaysByKey.get(key) ?? [];
      list.push({ id: String(pathway._id), title: pathway.title, category: pathway.category });
      pathwaysByKey.set(key, list);
    }
  }

  return {
    courses: courses.map((course) => ({
      id: String(course._id),
      courseCode: course.courseCode,
      name: course.name,
      courseType: course.courseType ?? null,
      creditHours: course.creditHours ?? null,
      faculties: [...new Set((course.curriculumPlacements ?? []).map((p) => p.faculty).filter(Boolean))],
    })),
    competencies: allCompetencies
      .filter((c) => !c.retiredAt)
      .map((c) => ({
        key: c.key,
        label: c.label,
        category: c.category,
        description: c.description,
        pathways: pathwaysByKey.get(c.key) ?? [],
      })),
    allCompetencies: allCompetencies.map((c) => ({
      key: c.key,
      label: c.label,
      category: c.category,
      retiredAt: c.retiredAt ?? null,
      pathways: pathwaysByKey.get(c.key) ?? [],
    })),
    mappings: mappings.filter((map) => map.courseId).map((map) => {
      const def = compByKey.get(map.competencyKey);
      return {
        id: String(map._id),
        competencyKey: map.competencyKey,
        competencyLabel: def?.label ?? readableCompetency(map.competencyKey),
        competencyRetired: Boolean(def?.retiredAt),
        pathways: pathwaysByKey.get(map.competencyKey) ?? [],
        course: {
          id: String(map.courseId._id),
          courseCode: map.courseId.courseCode,
          name: map.courseId.name,
          courseType: map.courseId.courseType ?? null,
          creditHours: map.courseId.creditHours ?? null,
          faculties: [...new Set((map.courseId.curriculumPlacements ?? []).map((p) => p.faculty).filter(Boolean))],
        },
      };
    }),
    milestoneMappings: milestoneMappings.map((m) => {
      const def = compByKey.get(m.competencyKey);
      return {
        id: String(m._id),
        milestoneType: m.milestoneType,
        label: m.label,
        faculty: m.faculty,
        competencyKey: m.competencyKey,
        competencyLabel: def?.label ?? readableCompetency(m.competencyKey),
        competencyRetired: Boolean(def?.retiredAt),
        pathways: pathwaysByKey.get(m.competencyKey) ?? [],
      };
    }),
    publishedPathwayCount: publishedPathways.length,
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
  const existing = await CourseCompetencyMap.findOne({ courseId, competencyKey: normalizedCompetencyKey }).select('_id retiredAt').lean();
  const outcome = !existing ? 'created' : existing.retiredAt ? 'reactivated' : 'alreadyActive';
  const map = await CourseCompetencyMap.findOneAndUpdate(
    { courseId, competencyKey: normalizedCompetencyKey },
    { $set: { retiredAt: null }, $setOnInsert: { createdByUserId: userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return { id: String(map._id), competencyKey: map.competencyKey, outcome };
}

export async function retireCourseCompetencyMap({ mappingId }) {
  const map = await CourseCompetencyMap.findByIdAndUpdate(mappingId, { $set: { retiredAt: new Date() } }, { new: true }).lean();
  if (!map) {
    const error = new Error('The selected course-to-competency mapping was not found.');
    error.code = 'MAPPING_NOT_FOUND';
    throw error;
  }
  return { id: String(map._id), retiredAt: map.retiredAt };
}

export async function createMilestoneCompetencyMap({ milestoneType, label, faculty = 'ALL', competencyKey, userId }) {
  const [normalizedCompetencyKey] = await requireActiveCompetencyKeys([competencyKey]);
  const normalizedFaculty = faculty.trim();
  const existing = await AcademicMilestoneCompetencyMap.findOne({
    milestoneType,
    faculty: normalizedFaculty,
    competencyKey: normalizedCompetencyKey,
  }).select('_id retiredAt').lean();
  const outcome = !existing ? 'created' : existing.retiredAt ? 'reactivated' : 'alreadyActive';
  const map = await AcademicMilestoneCompetencyMap.findOneAndUpdate(
    { milestoneType, faculty: normalizedFaculty, competencyKey: normalizedCompetencyKey },
    { $set: { label: label.trim(), retiredAt: null }, $setOnInsert: { createdByUserId: userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  return {
    id: String(map._id),
    milestoneType: map.milestoneType,
    label: map.label,
    faculty: map.faculty,
    competencyKey: map.competencyKey,
    outcome,
  };
}

export async function retireMilestoneCompetencyMap({ mappingId }) {
  const map = await AcademicMilestoneCompetencyMap.findByIdAndUpdate(mappingId, { $set: { retiredAt: new Date() } }, { new: true }).lean();
  if (!map) {
    const error = new Error('The selected academic milestone mapping was not found.');
    error.code = 'MAPPING_NOT_FOUND';
    throw error;
  }
  return { id: String(map._id), retiredAt: map.retiredAt };
}

export async function getAcademicEvidenceMap(studentId) {
  const student = await Student.findById(studentId).select('courseRecords faculty currentSemester academicStanding').lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  const completedCourseIds = (student.courseRecords ?? [])
    .filter((record) => record.status === 'completed')
    .map((record) => record.courseId);
  const schedules = await Schedule.find({ studentId, state: 'PROCESSED' })
    .populate({ path: 'courseAssignments.courseOfferingId', select: 'courseId', populate: { path: 'courseId', select: 'courseCode name' } })
    .lean();
  const currentCourses = schedules.flatMap((schedule) => schedule.courseAssignments
    .map((assignment) => assignment.courseOfferingId?.courseId)
    .filter(Boolean));
  const assignedBachelorProjectIds = new Set(schedules.flatMap((schedule) => schedule.courseAssignments
    .filter((assignment) => assignment.selectionType === 'BACHELOR_PROJECT' && assignment.courseOfferingId?.courseId?._id)
    .map((assignment) => String(assignment.courseOfferingId.courseId._id))));
  const allCourseIds = [...new Set([...completedCourseIds.map(String), ...currentCourses.map((course) => String(course._id))])];
  const acceptedPlan = await GraduationPlan.findOne({ studentId, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED' })
    .select('courseAssignments')
    .lean();
  const plannedCourseIds = (acceptedPlan?.courseAssignments ?? [])
    .filter((assignment) => assignment.fulfillmentType === 'COURSE')
    .map((assignment) => assignment.courseId)
    .filter(Boolean);
  const evidenceCourseIds = [...new Set([...allCourseIds, ...plannedCourseIds.map(String)])];

  const [courses, mappings, personalEvidence, milestoneMappings, approvedExitExam] = await Promise.all([
    Course.find({ _id: { $in: evidenceCourseIds } }).select('courseCode name').lean(),
    CourseCompetencyMap.find({ courseId: { $in: evidenceCourseIds }, retiredAt: null }).lean(),
    StudentPersonalEvidence.find({ studentId, retiredAt: null }).select('title competencyKeys verificationStatus').lean(),
    AcademicMilestoneCompetencyMap.find({ retiredAt: null }).lean(),
    ExitExamRequest.findOne({ studentId, status: 'APPROVED' }).select('_id').lean(),
  ]);

  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const completedIds = new Set(completedCourseIds.map(String));
  const currentIds = new Set(currentCourses.map((course) => String(course._id)));
  const plannedIds = new Set(plannedCourseIds.map(String));
  const hasBachelorProject = assignedBachelorProjectIds.size > 0
    || currentCourses.some((course) => /bachelor[\s-]*project/i.test(course.name ?? ''));
  const result = new Map();

  for (const mapping of mappings) {
    const course = courseById.get(String(mapping.courseId));
    if (!course) continue;
    const sources = result.get(mapping.competencyKey) ?? [];
    const courseId = String(mapping.courseId);
    const kind = completedIds.has(courseId)
      ? 'COMPLETED_COURSE'
      : (assignedBachelorProjectIds.has(courseId) || (/bachelor[\s-]*project/i.test(course.name ?? '') && currentIds.has(courseId)))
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

  for (const milestone of milestoneMappings ?? []) {
    const milestoneFaculty = String(milestone.faculty ?? 'ALL').trim();
    if (milestoneFaculty.toUpperCase() !== 'ALL') {
      if (!student.faculty || milestoneFaculty.localeCompare(student.faculty, undefined, { sensitivity: 'accent' }) !== 0) {
        continue;
      }
    }
    const achieved = (milestone.milestoneType === 'BACHELOR_PROJECT' && hasBachelorProject)
      || (milestone.milestoneType === 'ACCEPTED_GRADUATION_PLAN' && Boolean(acceptedPlan))
      || (milestone.milestoneType === 'EXIT_EXAM_APPROVED' && Boolean(approvedExitExam))
      || (milestone.milestoneType === 'SEMESTER_STANDING' && student.academicStanding === 'good_academic_standing');
    if (!achieved) continue;
    const sources = result.get(milestone.competencyKey) ?? [];
    sources.push({ kind: 'ACADEMIC_MILESTONE', label: milestone.label });
    result.set(milestone.competencyKey, sources);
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

export async function getStudentScadGuide(studentId) {
  const student = await Student.findById(studentId)
    .populate({ path: 'userId', select: 'fullName email' })
    .select('studentNumber faculty major currentSemester studentType academicStanding userId')
    .lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  const facultyRequirement = getFacultyScadRequirement(student.faculty || student.major);
  const fullName = student.userId?.fullName ?? 'Student Name';
  const safeName = fullName.replace(/[^A-Za-z0-9 ]+/g, '').trim().replace(/\s+/g, '_');
  const safeId = String(student.studentNumber ?? 'GUC-ID').trim();
  const postSemester4 = Number(student.currentSemester) > 4;

  return {
    student: {
      fullName,
      studentNumber: student.studentNumber,
      faculty: student.faculty,
      major: student.major,
      currentSemester: student.currentSemester,
      postSemester4Eligible: postSemester4,
      suggestedPdfFilename: `${safeName}_${safeId}.pdf`,
    },
    facultyRequirement,
    guidelines: SCAD_GUIDELINES,
    faqs: SCAD_FAQS,
  };
}

export async function checkStudentScadInternship(studentId, input) {
  const student = await Student.findById(studentId).select('faculty major currentSemester').lean();
  if (!student) {
    const error = new Error('An active student profile is required.');
    error.code = 'STUDENT_NOT_FOUND';
    throw error;
  }
  return evaluateScadInternshipEligibility({
    faculty: student.faculty || student.major,
    currentSemester: student.currentSemester,
    ...input,
  });
}

export async function parseAdminScadBooklet({
  pdfBase64,
  rawText,
  bookletName,
  facultyFilter,
  maxItems = 25,
  extendPastDeadlinesDays = 60,
}) {
  const competencies = await FutureCompetency.find({ retiredAt: null }).select('key').lean();
  const availableCompetencyKeys = competencies.map((item) => item.key);
  const options = {
    bookletName: bookletName || 'SCAD Booklet',
    facultyFilter: facultyFilter || null,
    maxItems,
    extendPastDeadlinesDays,
    availableCompetencyKeys,
  };

  if (pdfBase64) {
    const cleaned = pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
    const buffer = Buffer.from(cleaned, 'base64');
    if (!buffer.length || !buffer.subarray(0, 8).toString('latin1').includes('%PDF')) {
      const error = new Error('Uploaded file does not appear to be a valid PDF document.');
      error.code = 'SCAD_PDF_INVALID';
      throw error;
    }
    return parseScadBookletPdfBuffer(buffer, options);
  }

  return {
    pageCount: 1,
    ...parseScadBookletText(rawText ?? '', options),
  };
}

export async function importAdminScadOpportunities({ items, status = 'PUBLISHED', pathwayIds = [], userId }) {
  const competencies = await FutureCompetency.find({ retiredAt: null }).select('key').lean();
  const activeKeys = new Set(competencies.map((c) => c.key));
  const now = new Date();
  let defaultPathwayIds = pathwayIds.length ? await requireValidPathwayIds(pathwayIds) : [];
  if (!defaultPathwayIds.length) {
    const careerLaunch = await FuturePathway.findOne({ title: 'GUC Career Launch' }).select('_id').lean();
    if (careerLaunch) defaultPathwayIds = [careerLaunch._id];
  }

  const imported = [];
  for (const item of items) {
    const cleanCompetencies = (item.eligibilityRules?.requiredCompetencyKeys ?? [])
      .map((k) => String(k).trim().toUpperCase())
      .filter((k) => activeKeys.has(k));

    const payload = {
      title: item.title,
      summary: item.summary,
      type: item.type ?? 'INTERNSHIP',
      gucRelationship: item.gucRelationship ?? 'OFFICIALLY_VERIFIED',
      sourceUrl: item.sourceUrl,
      country: item.country || 'Egypt',
      city: item.city ?? null,
      workMode: item.workMode ?? null,
      stage: item.stage ?? 'DURING_STUDY',
      fundingType: item.fundingType ?? 'UNSPECIFIED',
      entryExpectations: item.entryExpectations ?? null,
      industries: item.industries ?? [],
      applicationDeadline: item.applicationDeadline ?? null,
      expiresAt: item.expiresAt ?? null,
      estimatedWeeklyHours: item.estimatedWeeklyHours ?? null,
      durationWeeks: item.durationWeeks ?? null,
      scadSource: item.scadSource ?? 'SCAD Booklet Import',
      applicationInstructions: item.applicationInstructions ?? null,
      pathwayIds: item.pathwayIds?.length ? item.pathwayIds : defaultPathwayIds,
      eligibilityRules: {
        minimumSemester: item.eligibilityRules?.minimumSemester ?? null,
        maximumSemester: item.eligibilityRules?.maximumSemester ?? null,
        minimumGpa: item.eligibilityRules?.minimumGpa ?? null,
        studentTypes: item.eligibilityRules?.studentTypes?.length ? item.eligibilityRules.studentTypes : ['NORMAL', 'ADVISING'],
        eligibleMajors: item.eligibilityRules?.eligibleMajors ?? [],
        requiredCompetencyKeys: cleanCompetencies,
        languageRequirement: item.eligibilityRules?.languageRequirement ?? null,
      },
      status,
      publishedAt: status === 'PUBLISHED' ? now : null,
      lastVerifiedAt: status === 'PUBLISHED' ? now : null,
      lastVerifiedByUserId: status === 'PUBLISHED' ? userId : null,
      createdByUserId: userId,
    };

    const doc = await FutureOpportunity.findOneAndUpdate(
      { title: payload.title, scadSource: payload.scadSource },
      { $set: payload },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    ).lean();
    imported.push({ id: String(doc._id), title: doc.title, status: doc.status });
  }

  return { importedCount: imported.length, items: imported };
}
