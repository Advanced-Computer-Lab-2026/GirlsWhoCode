import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  eligibilityFor,
  assessWilCompatibility,
  buildPathwayGuidance,
  buildFutureSimulation,
  buildPostgraduateRouteComparison,
  getAcademicEvidenceMap,
  loadStudentTimetableSummary,
  simulateStudentPathways,
  importAdminScadOpportunities,
  getAdvisorPathwayCourseRelevance,
  getCoordinatorPathwayCourseRelevance,
  getPrivacySafeFutureInsights,
  getStudentFutureProfile,
  updateStudentFutureMug,
  updateStudentOpportunityTracker,
} from '../src/services/gucFuturesService.js';
import { sendGucFuturesOpportunityReminders } from '../src/services/gucFuturesReminderService.js';
import { Student } from '../src/models/Student.js';
import { Schedule } from '../src/models/Schedule.js';
import { GraduationPlan } from '../src/models/graduationPlan.js';
import { Course } from '../src/models/Course.js';
import { CourseCompetencyMap } from '../src/models/CourseCompetencyMap.js';
import { StudentPersonalEvidence } from '../src/models/StudentPersonalEvidence.js';
import { StudentFutureProfile } from '../src/models/StudentFutureProfile.js';
import { FuturePathway } from '../src/models/FuturePathway.js';
import { FutureCompetency } from '../src/models/FutureCompetency.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { MandatoryCourseRemovalRequest } from '../src/models/MandatoryCourseRemovalRequest.js';
import { FutureOpportunity } from '../src/models/FutureOpportunity.js';
import { StudentOpportunityTracker } from '../src/models/StudentOpportunityTracker.js';
import { Notification } from '../src/models/Notification.js';
import { updateFutureMugSchema } from '../src/validation/gucFuturesSchemas.js';

const id = (digit) => String(digit).repeat(24);

test('future mug: a legacy profile gets a classic mug and an unset tour', async (t) => {
  t.mock.method(StudentFutureProfile, 'findOne', () => ({ lean: async () => ({ preferences: {} }) }));
  const profile = await getStudentFutureProfile(id(1));
  assert.equal(profile.onboardingCompleted, false);
  assert.deepEqual(profile.mug, { name: '', design: 'CLASSIC' });
});

test('future mug: finishing and editing persist independently on the student’s own profile', async (t) => {
  const studentId = id(1);
  const mug = { name: 'Winter Cocoa', design: 'SNOWMAN' };
  const update = t.mock.method(StudentFutureProfile, 'updateOne', async () => ({}));
  t.mock.method(StudentFutureProfile, 'findOne', () => ({ lean: async () => ({ mug, onboardingCompleted: true }) }));

  await updateStudentFutureMug(studentId, { onboardingCompleted: true });
  const profile = await updateStudentFutureMug(studentId, { mug });

  assert.deepEqual(update.mock.calls[0].arguments.slice(0, 2), [{ studentId }, { $set: { onboardingCompleted: true } }]);
  assert.deepEqual(update.mock.calls[1].arguments.slice(0, 2), [{ studentId }, { $set: { 'mug.name': mug.name, 'mug.design': mug.design } }]);
  assert.deepEqual(profile.mug, mug);
  assert.equal(profile.onboardingCompleted, true);
  assert.equal(updateFutureMugSchema.safeParse({ params: {}, query: {}, body: { onboardingCompleted: false } }).success, false);
  assert.equal(updateFutureMugSchema.safeParse({ params: {}, query: {}, body: { mug, studentId: id(2) } }).success, false);
});

test('Req 208: clearing tracking removes only the current student’s tracker row', async (t) => {
  const studentId = id(1);
  const opportunityId = id(2);
  const remove = t.mock.method(StudentOpportunityTracker, 'deleteOne', async () => ({ deletedCount: 1 }));
  const lookup = t.mock.method(FutureOpportunity, 'findOne', () => assert.fail('Untracking must work after expiry'));

  assert.deepEqual(await updateStudentOpportunityTracker({ studentId, opportunityId, status: null }), {
    opportunityId,
    status: null,
  });
  assert.deepEqual(remove.mock.calls.map((call) => call.arguments), [[{ studentId, opportunityId }]]);
  assert.equal(lookup.mock.callCount(), 0);
});

test('Req 209: missing timetable and capacity remain informational', () => {
  const result = assessWilCompatibility({ type: 'INTERNSHIP', estimatedWeeklyHours: 10 }, { hasSchedule: false });
  assert.equal(result.status, 'SCHEDULE_MISSING');
  assert.equal(result.warnings.length, 2);
});

test('Req 218: eligibilityFor treats missing student data as NEEDS_CONFIRMATION rather than NOT_ELIGIBLE', () => {
  const opportunity = {
    estimatedWeeklyHours: 10,
    eligibilityRules: {
      minimumSemester: 4,
      eligibleMajors: ['MET', 'CS'],
      requiredCompetencyKeys: ['DATA_ANALYSIS'],
    },
  };

  const missingDataResult = eligibilityFor(
    opportunity,
    { studentType: 'NORMAL', currentSemester: null, gpa: null, major: null },
    new Set(['DATA_ANALYSIS']),
  );
  assert.equal(missingDataResult.state, 'NEEDS_CONFIRMATION');
  assert.equal(missingDataResult.reasons.length, 2);

  const failedResult = eligibilityFor(
    opportunity,
    { studentType: 'NORMAL', currentSemester: 2, gpa: 3.5, major: 'MET' },
    new Set(['DATA_ANALYSIS']),
  );
  assert.equal(failedResult.state, 'NOT_ELIGIBLE');
  assert.match(failedResult.reasons[0], /semester 4/i);

  const eligibleResult = eligibilityFor(
    opportunity,
    { studentType: 'NORMAL', currentSemester: 6, gpa: 3.5, major: 'CS' },
    new Set(['DATA_ANALYSIS']),
  );
  assert.equal(eligibleResult.state, 'ELIGIBLE');
  const gpaThreshold = eligibilityFor({ ...opportunity, eligibilityRules: { minimumGpa: 3 } }, { gpa: 1.3 });
  assert.equal(gpaThreshold.state, 'NEEDS_CONFIRMATION');
  assert.match(gpaThreshold.reasons[0], /grading scale/);
});

test('Req 209: assessWilCompatibility warns on missing schedule without inferring free time and detects conflicts/overload', () => {
  const wilOpp = {
    type: 'INTERNSHIP',
    estimatedWeeklyHours: 20,
    scheduleDays: [2, 3],
    scheduleStartTime: '10:00',
    scheduleEndTime: '14:00',
  };

  const noSchedule = assessWilCompatibility(wilOpp, { hasSchedule: false, scheduledWeeklyHours: null, busyDays: [], slots: [] }, { sustainableWeeklyHours: 20 });
  assert.equal(noSchedule.status, 'SCHEDULE_MISSING');
  assert.match(noSchedule.warnings[0], /never inferred/i);

  const conflict = assessWilCompatibility(
    wilOpp,
    { hasSchedule: true, scheduledWeeklyHours: 18, busyDays: [2, 4], slots: [{ day: 2, startTime: '10:30', endTime: '12:00', startMin: 630, endMin: 720 }] },
    { sustainableWeeklyHours: 15 },
  );
  assert.equal(conflict.status, 'OVERLOAD_OR_CONFLICT');
  assert.ok(conflict.warnings.some((w) => /conflict/i.test(w)));
  assert.ok(conflict.warnings.some((w) => /exceeding your declared sustainable capacity/i.test(w)));

  const ok = assessWilCompatibility(
    { type: 'INTERNSHIP', estimatedWeeklyHours: 10 },
    { hasSchedule: true, scheduledWeeklyHours: 18, busyDays: [1, 3], slots: [{ day: 1, startTime: '08:30', endTime: '10:00', startMin: 510, endMin: 600 }] },
    { sustainableWeeklyHours: 12 },
  );
  assert.equal(ok.status, 'COMPATIBLE');
});

test('Reqs 205 & 220: buildPathwayGuidance produces transparent gap actions and future-term milestones', () => {
  const guidance = buildPathwayGuidance({
    pathways: [{
      id: id(1),
      title: 'AI & Data Career',
      category: 'CAREER',
      competencyKeys: ['DATA_ANALYSIS', 'ML_BASICS'],
      suggestedExperiences: ['Build a data portfolio'],
    }],
    savedPathwayIds: [id(1)],
    academicEvidence: [{ competencyKey: 'DATA_ANALYSIS', sources: [{ kind: 'COMPLETED_COURSE', label: 'CSEN301' }] }],
    courseMappings: [{ competencyKey: 'ML_BASICS', courseId: { _id: id(2), courseCode: 'CSEN901', name: 'Machine Learning' } }],
    upcomingTerms: [
      { academicYear: '2026/2027', season: 'SPRING' },
      { academicYear: '2027/2028', season: 'WINTER' },
      { academicYear: '2027/2028', season: 'SPRING' },
    ],
  });

  assert.equal(guidance.length, 1);
  assert.equal(guidance[0].readinessPercent, 50);
  assert.equal(guidance[0].recommendedActions[0].actionType, 'COURSE_RELEVANCE');
  assert.match(guidance[0].recommendedActions[0].reason, /does not determine official course eligibility/i);
  assert.deepEqual(guidance[0].milestones.map((m) => m.stage), ['Foundation', 'Experience-ready', 'Postgraduate-ready']);
  assert.equal(guidance[0].milestones[0].termHorizon, 'SPRING 2026/2027');
  assert.equal(guidance[0].milestones[0].status, 'REACHED');
});

test('Req 206: buildFutureSimulation compares up to 3 pathways with unlocked opportunities and workload', () => {
  const sim = buildFutureSimulation({
    selectedPathways: [
      { id: id(1), title: 'Career Launch', category: 'CAREER', competencyKeys: ['CV_PORTFOLIO'], suggestedExperiences: ['Workshop'] },
      { id: id(2), title: 'Research Route', category: 'RESEARCH', competencyKeys: ['RESEARCH_EXPERIENCE'], suggestedExperiences: ['Thesis'] },
    ],
    academicEvidence: [
      { competencyKey: 'CV_PORTFOLIO', sources: [{ kind: 'COMPLETED_COURSE' }] },
      { competencyKey: 'RESEARCH_EXPERIENCE', sources: [{ kind: 'SELF_REPORTED_EVIDENCE' }] },
    ],
    opportunities: [
      { id: id(3), type: 'INTERNSHIP', pathwayIds: [id(1)], estimatedWeeklyHours: 16, eligibilityRules: {} },
      { id: id(4), type: 'RESEARCH', pathwayIds: [id(2)], estimatedWeeklyHours: 25, eligibilityRules: { minimumSemester: 8 } },
    ],
    timetableSummary: { hasSchedule: true, scheduledWeeklyHours: 16, busyDays: [1, 2], slots: [] },
    preferences: { sustainableWeeklyHours: 20 },
    student: { currentSemester: 6 },
  });

  assert.equal(sim.comparisons.length, 2);
  assert.equal(sim.comparisons[0].readinessPercent, 100);
  assert.equal(sim.comparisons[1].readinessPercent, 0);
  assert.deepEqual(sim.comparisons[0].opportunityTypesUnlocked, ['INTERNSHIP']);
  assert.deepEqual(sim.comparisons[1].linkedOpportunityTypes, ['RESEARCH']);
  assert.deepEqual(sim.comparisons[1].opportunityTypesUnlocked, []);
  assert.match(sim.comparisons[1].workloadImplication, /exceed your declared capacity/i);
  assert.match(sim.disclaimer, /never modifies/i);
});

test('Req 206: simulation preserves selection order and rejects pathways the student has not saved', async (t) => {
  t.after(() => mock.restoreAll());
  const first = id(1), second = id(2), unsaved = id(3);
  const select = (value) => ({ select: () => ({ lean: async () => value }) });
  mock.method(FuturePathway, 'find', () => ({ lean: async () => [
    { _id: first, title: 'AI', competencyKeys: [] },
    { _id: second, title: 'Research', competencyKeys: [] },
    { _id: unsaved, title: 'Exchange', competencyKeys: [] },
  ] }));
  mock.method(StudentFutureProfile, 'findOne', () => select({ savedPathwayIds: [first, second] }));
  mock.method(Student, 'findById', () => select({ courseRecords: [] }));
  mock.method(Course, 'find', () => select([]));
  mock.method(CourseCompetencyMap, 'find', () => ({ lean: async () => [] }));
  mock.method(StudentPersonalEvidence, 'find', () => select([]));
  mock.method(FutureOpportunity, 'find', () => ({ lean: async () => [] }));
  mock.method(AcademicTerm, 'findOne', () => ({ sort: () => select(null) }));
  const result = await simulateStudentPathways(id(4), [second, first]);
  assert.deepEqual(result.comparisons.map(({ pathwayId }) => pathwayId), [second, first]);
  await assert.rejects(simulateStudentPathways(id(4), [first, unsaved]), { code: 'FUTURE_PATHWAY_NOT_FOUND' });
});

test('Booklet import validates the entire batch before publishing any rows', async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(FutureCompetency, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  const persist = mock.method(FutureOpportunity, 'findOneAndUpdate', () => assert.fail('Invalid batch attempted a write'));
  const live = { title: 'Live listing' };
  await assert.rejects(importAdminScadOpportunities({
    items: [live, { title: 'Expired listing', expiresAt: new Date('2020-01-01') }],
  }), { code: 'FUTURE_OPPORTUNITY_EXPIRED' });
  await assert.rejects(importAdminScadOpportunities({
    items: [live, { title: 'Listing with an unknown skill', eligibilityRules: { requiredCompetencyKeys: ['UNKNOWN'] } }],
  }), { code: 'FUTURE_COMPETENCY_NOT_FOUND' });
  assert.equal(persist.mock.callCount(), 0);
});

test('Req 210: buildPostgraduateRouteComparison compares postgrad routes without predicting admission', () => {
  const comparison = buildPostgraduateRouteComparison({
    opportunities: [{
      _id: id(1),
      title: 'DAAD Master Scholarship',
      type: 'SCHOLARSHIP',
      gucRelationship: 'OFFICIALLY_VERIFIED',
      sourceUrl: 'https://daad.de',
      country: 'Germany',
      city: 'Berlin',
      fundingType: 'FULL_SCHOLARSHIP',
      entryExpectations: 'Bachelor degree and research proposal',
      applicationDeadline: new Date('2027-03-01'),
      pathwayIds: [id(2)],
      eligibilityRules: { minimumGpa: 3.2, languageRequirement: 'English C1', requiredCompetencyKeys: ['RESEARCH_EXPERIENCE'] },
    }],
    pathways: [{ id: id(2), competencyKeys: ['RESEARCH_EXPERIENCE', 'POSTGRADUATE_PREPARATION'] }],
    academicEvidence: [{ competencyKey: 'RESEARCH_EXPERIENCE', sources: [{ kind: 'ASSIGNED_BACHELOR_PROJECT', label: 'CSEN899' }] }],
    student: { currentSemester: 8, gpa: 3.5, studentType: 'NORMAL', major: 'CS' },
  });

  assert.equal(comparison.routes.length, 1);
  assert.equal(comparison.routes[0].fundingType, 'FULL_SCHOLARSHIP');
  assert.equal(comparison.routes[0].academicEvidenceHeld.length, 1);
  assert.ok(comparison.routes[0].remainingPreparation.some((item) => /Postgraduate Preparation/i.test(item)));
  assert.match(comparison.disclaimer, /never predicts/i);
});

test('Reqs 201 & 204: only completed mapped courses count as academic skill evidence', async (t) => {
  t.after(() => mock.restoreAll());
  const thesis = id(1), failed = id(2), unattended = id(3), planned = id(4);
  mock.method(Student, 'findById', () => ({ select: () => ({ lean: async () => ({ courseRecords: [
    { courseId: thesis, status: 'completed' },
    { courseId: failed, status: 'failed' },
    { courseId: unattended, status: 'unattended' },
  ] }) }) }));
  mock.method(Course, 'find', () => ({ select: () => ({ lean: async () => [
    { _id: thesis, courseCode: 'CSEN899', name: 'Senior Capstone' },
  ] }) }));
  mock.method(CourseCompetencyMap, 'find', (filter) => {
    assert.deepEqual(filter, { courseId: { $in: [thesis] }, retiredAt: null });
    return { lean: async () => [
      { courseId: thesis, competencyKey: 'RESEARCH' },
      { courseId: failed, competencyKey: 'SYSTEMS' },
      { courseId: unattended, competencyKey: 'ALGORITHMS' },
      { courseId: planned, competencyKey: 'AI_FOUNDATIONS' },
    ] };
  });
  mock.method(StudentPersonalEvidence, 'find', () => ({ select: () => ({ lean: async () => [
    { title: 'AWS Certificate', competencyKeys: ['CLOUD'] },
  ] }) }));
  assert.deepEqual(await getAcademicEvidenceMap(id(9)), [
    { competencyKey: 'CLOUD', sources: [{ kind: 'SELF_REPORTED_EVIDENCE', label: 'AWS Certificate' }] },
    { competencyKey: 'RESEARCH', sources: [{ kind: 'COMPLETED_COURSE', label: 'CSEN899 — Senior Capstone' }] },
  ]);
});

test('Reqs 204 & 209: preparation context comes from the current term and only assigned valid slots count', async (t) => {
  t.after(() => mock.restoreAll());
  const currentCourse = id(1), project = id(2), plannedCourse = id(3), term = id(4), student = id(5);
  mock.method(Student, 'findById', () => ({ select: () => ({ lean: async () => ({ courseRecords: [] }) }) }));
  mock.method(AcademicTerm, 'findOne', (filter) => {
    assert.ok(filter.termStartDate.$lte instanceof Date);
    assert.ok(filter.termEndDate.$gte instanceof Date);
    return { sort: () => ({ select: () => ({ lean: async () => ({ _id: term }) }) }) };
  });
  mock.method(Schedule, 'findOne', (filter) => {
    assert.deepEqual(filter, { studentId: student, academicTermId: term, state: 'PROCESSED' });
    return { sort: () => ({ populate: () => ({ lean: async () => ({ courseAssignments: [
      { assignedSlotIds: [id(6)], courseOfferingId: { courseId: currentCourse, slots: [
        { _id: id(6), day: 2, startTime: '09:00', endTime: '10:30' },
        { _id: id(7), day: 2, startTime: '11:00', endTime: '12:00' },
      ] } },
      { selectionType: 'BACHELOR_PROJECT', assignedSlotIds: [], courseOfferingId: { courseId: project, slots: [
        { _id: id(8), day: 3, startTime: '11:00', endTime: '12:00' },
      ] } },
    ] }) }) }) };
  });
  mock.method(GraduationPlan, 'findOne', () => ({ sort: () => ({ select: () => ({
    lean: async () => ({ courseAssignments: [{ courseId: plannedCourse, fulfillmentType: 'COURSE' }] }),
  }) }) }));
  mock.method(Course, 'find', () => ({ select: () => ({ lean: async () => [
    { _id: currentCourse, courseCode: 'CSEN701', name: 'Software Engineering' },
    { _id: project, courseCode: 'CSEN899', name: 'Capstone' },
    { _id: plannedCourse, courseCode: 'CSEN901', name: 'Machine Learning' },
  ] }) }));
  mock.method(CourseCompetencyMap, 'find', () => ({ lean: async () => [
    { courseId: currentCourse, competencyKey: 'SOFTWARE' },
    { courseId: project, competencyKey: 'RESEARCH' },
    { courseId: plannedCourse, competencyKey: 'AI' },
  ] }));
  mock.method(StudentPersonalEvidence, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  assert.deepEqual(await getAcademicEvidenceMap(student), []);
  const context = await getAcademicEvidenceMap(student, { includePreparation: true });
  assert.deepEqual(context.map(({ sources }) => sources[0].kind), [
    'ACCEPTED_ACADEMIC_PLAN', 'ASSIGNED_BACHELOR_PROJECT', 'CURRENT_COURSE',
  ]);
  const timetable = await loadStudentTimetableSummary(student);
  assert.equal(timetable.scheduledWeeklyHours, 1.5);
  assert.deepEqual(timetable.busyDays, [2]);
  assert.equal(timetable.slots.length, 1);
});

test('Req 219: Advisor and Coordinator elective relevance returns only eligible ELECTIVE courses mapped to the pathway', async (t) => {
  t.after(() => mock.restoreAll());
  const advisorId = id(1), studentId = id(2), pathwayId = id(3), termId = id(4);
  const coreCourseId = id(5), electiveCourseId = id(6), humaCourseId = id(7);

  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId }) }) }));
  mock.method(StudentFutureProfile, 'findOne', () => ({ lean: async () => ({ studentId }) }));
  mock.method(FuturePathway, 'findOne', () => ({
    select: () => ({ lean: async () => ({ _id: pathwayId, title: 'AI Career', competencyKeys: ['DATA_ANALYSIS'] }) }),
  }));
  mock.method(AcademicTerm, 'findById', () => ({
    select: () => ({
      session: () => ({ lean: async () => ({ _id: termId, academicYear: '2026/2027', season: 'WINTER' }) }),
      lean: async () => ({ _id: termId, academicYear: '2026/2027', season: 'WINTER' }),
    }),
  }));
  mock.method(Student, 'findById', () => ({
    select: () => ({
      session: () => ({
        lean: async () => ({
          _id: studentId, studentType: 'ADVISING', faculty: 'MET', major: 'CS', currentSemester: 7, courseRecords: [],
        }),
      }),
    }),
  }));
  mock.method(Schedule, 'findOne', () => ({
    select: () => ({ session: () => ({ lean: async () => null }) }),
  }));
  mock.method(MandatoryCourseRemovalRequest, 'find', () => ({
    select: () => ({ session: () => ({ lean: async () => [] }) }),
  }));
  mock.method(Course, 'find', () => ({
    select: () => ({ session: () => ({ lean: async () => [] }) }),
  }));
  mock.method(CourseOffering, 'find', () => ({
    select: () => ({
      populate: () => ({
        session: () => ({
          lean: async () => [
            {
              _id: id(8), academicTermId: termId, isPublished: true, eligibleGroups: [],
              courseId: { _id: coreCourseId, courseCode: 'CSEN601', name: 'Core Course', creditHours: 4, courseType: 'CORE', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 6 }], prerequisites: [], offeringSeasons: ['WINTER'] },
            },
            {
              _id: id(9), academicTermId: termId, isPublished: true, eligibleGroups: [],
              courseId: { _id: electiveCourseId, courseCode: 'CSEN915', name: 'Applied Data Science', creditHours: 4, courseType: 'ELECTIVE', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 7 }], prerequisites: [], offeringSeasons: ['WINTER'] },
            },
            {
              _id: 'a'.repeat(24), academicTermId: termId, isPublished: true, eligibleGroups: [],
              courseId: { _id: humaCourseId, courseCode: 'HUMA401', name: 'Ethics', creditHours: 2, courseType: 'HUMA', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 4 }], prerequisites: [], offeringSeasons: ['WINTER'] },
            },
          ],
        }),
      }),
    }),
  }));

  let queriedCourseIds = null;
  mock.method(CourseCompetencyMap, 'find', (filter) => {
    queriedCourseIds = filter.courseId.$in;
    return { lean: async () => [{ courseId: electiveCourseId, competencyKey: 'DATA_ANALYSIS' }] };
  });

  const advisorGuidance = await getAdvisorPathwayCourseRelevance({ advisorUserId: advisorId, studentId, pathwayId, termId });
  assert.deepEqual(queriedCourseIds, [electiveCourseId]);
  assert.equal(advisorGuidance.courses.length, 1);
  assert.equal(advisorGuidance.courses[0].courseType, 'ELECTIVE');

  const coordinatorGuidance = await getCoordinatorPathwayCourseRelevance({ studentId, pathwayId, termId });
  assert.equal(coordinatorGuidance.courses.length, 1);
  assert.equal(coordinatorGuidance.courses[0].courseCode, 'CSEN915');
});

test('Req 213: getPrivacySafeFutureInsights aggregates both pathways and opportunities with >= 5 distinct students', async (t) => {
  t.after(() => mock.restoreAll());
  const pId = id(1), oId = id(2);
  mock.method(StudentFutureProfile, 'aggregate', async () => [{ _id: pId, studentCount: 7 }]);
  mock.method(StudentOpportunityTracker, 'aggregate', async () => [{ _id: oId, studentCount: 6 }]);
  mock.method(FuturePathway, 'find', () => ({ select: () => ({ lean: async () => [{ _id: pId, title: 'GUC Career Launch', category: 'CAREER' }] }) }));
  mock.method(FutureOpportunity, 'find', () => ({ select: () => ({ lean: async () => [{ _id: oId, title: 'SCAD Portal', type: 'INTERNSHIP', country: 'Egypt' }] }) }));

  const insights = await getPrivacySafeFutureInsights();
  assert.equal(insights.pathways[0].studentCount, 7);
  assert.equal(insights.opportunities[0].studentCount, 6);
  assert.equal(insights.opportunities[0].opportunity, 'SCAD Portal');
});

test('Req 217: sendGucFuturesOpportunityReminders preserves OFFERED/APPLIED_EXTERNALLY outcomes while auto-closing INTERESTED trackers', async (t) => {
  t.after(() => mock.restoreAll());
  const now = new Date('2026-12-08T12:00:00Z');
  const oppId = id(1), studentA = id(2), studentB = id(3), userA = id(4), userB = id(5);
  const trackerInterested = { _id: id(6), studentId: studentA, opportunityId: oppId, status: 'INTERESTED' };
  const trackerOffered = { _id: id(7), studentId: studentB, opportunityId: oppId, status: 'OFFERED' };

  let findCall = 0;
  mock.method(FutureOpportunity, 'find', () => {
    findCall += 1;
    return {
      select: () => ({
        lean: async () => (findCall === 1 ? [] : [{ _id: oppId, title: 'Berlin Fellowship', status: 'ARCHIVED', expiresAt: null }]),
      }),
    };
  });
  mock.method(StudentOpportunityTracker, 'find', () => ({ lean: async () => [trackerInterested, trackerOffered] }));
  mock.method(Student, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: studentA, userId: userA }, { _id: studentB, userId: userB }] }),
  }));

  const createdNotifications = [];
  mock.method(Notification, 'create', async (doc) => { createdNotifications.push(doc); return doc; });
  const closedFilters = [];
  mock.method(StudentOpportunityTracker, 'updateOne', async (filter) => { closedFilters.push(filter); return { modifiedCount: 1 }; });

  await sendGucFuturesOpportunityReminders(now);

  assert.equal(createdNotifications.length, 2);
  assert.match(createdNotifications[0].message, /archived/i);
  assert.equal(closedFilters.length, 1);
  assert.equal(closedFilters[0]._id, trackerInterested._id);
});
