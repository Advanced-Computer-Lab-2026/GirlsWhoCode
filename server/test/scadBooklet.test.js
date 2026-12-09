import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assessOpportunityScadCredit,
  evaluateScadInternshipEligibility,
  getFacultyScadRequirement,
  matchesFacultyOrMajor,
  parseScadBookletPdfBuffer,
  parseScadBookletText,
} from '../src/services/scadBookletService.js';
import { eligibilityFor } from '../src/services/gucFuturesService.js';

test('SCAD faculty & major matching handles GUC faculties, sub-majors, and All Majors accurately', () => {
  const metCs = { faculty: 'MET', major: 'CS', currentSemester: 6, studentType: 'NORMAL', gpa: 1.9 };
  const metDmet = { faculty: 'MET', major: 'DMET', currentSemester: 6, studentType: 'NORMAL', gpa: 2.1 };
  const mgtStudent = { faculty: 'MGT', major: 'Finance', currentSemester: 6, studentType: 'NORMAL', gpa: 2.0 };

  assert.equal(matchesFacultyOrMajor(['MET', 'IET'], metCs).matched, true);
  assert.equal(matchesFacultyOrMajor(['MET', 'IET'], metDmet).matched, true);
  assert.equal(matchesFacultyOrMajor(['MET', 'IET'], mgtStudent).matched, false);

  // Sub-major specificity: CS-only listing should NOT match DMET
  assert.equal(matchesFacultyOrMajor(['CS'], metCs).matched, true);
  assert.equal(matchesFacultyOrMajor(['CS'], metDmet).matched, false);

  // All Majors matches everyone
  assert.equal(matchesFacultyOrMajor(['All Majors'], mgtStudent).matched, true);

  // End-to-end eligibilityFor uses student.faculty too
  const metListing = { eligibilityRules: { eligibleMajors: ['MET', 'BI'], minimumSemester: 5, studentTypes: ['NORMAL', 'ADVISING'] } };
  assert.equal(eligibilityFor(metListing, metCs).state, 'ELIGIBLE');
  assert.equal(eligibilityFor(metListing, mgtStudent).state, 'NOT_ELIGIBLE');
});

test('SCAD faculty requirements distinguish 12-week ENG/AA vs 6-week BI/MGT/LAW/PH&BIO', () => {
  assert.equal(getFacultyScadRequirement('MET').requiredWeeks, 12);
  assert.equal(getFacultyScadRequirement('MET').minConsecutiveWeeks, 4);
  assert.equal(getFacultyScadRequirement('AA').requiredWeeks, 12);
  assert.equal(getFacultyScadRequirement('BI').requiredWeeks, 6);
  assert.equal(getFacultyScadRequirement('MGT').requiredWeeks, 6);
  assert.equal(getFacultyScadRequirement('PH & BIO').requiredWeeks, 6);
  assert.equal(getFacultyScadRequirement('LAW').requiredWeeks, 6);
});

test('SCAD internship checker enforces semester-4, non-practical rejections, full-time term rule, part-time 20h cap & 120h conversion', () => {
  // Valid summer full-time 4-week internship for Sem 6 MET student
  const ok = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'SUMMER_VACATION', durationWeeks: 4, daysPerWeek: 5, hoursPerDay: 8,
  });
  assert.equal(ok.verdict, 'COUNTS');
  assert.equal(ok.countedWeeksEstimate, 4);

  // Pre-semester-5 -> EXPERIENCE_ONLY
  const preSem5 = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 3, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'SUMMER_VACATION', durationWeeks: 4, daysPerWeek: 5, hoursPerDay: 8,
  });
  assert.equal(preSem5.verdict, 'EXPERIENCE_ONLY');
  assert.equal(preSem5.countedWeeksEstimate, 0);

  // Job shadowing -> NOT_COUNTED
  const shadow = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'JOB_SHADOWING',
    workArrangement: 'FULL_TIME', timing: 'SUMMER_VACATION', durationWeeks: 4,
  });
  assert.equal(shadow.verdict, 'NOT_COUNTED');

  // Full-time parallel to regular semester -> NOT_COUNTED
  const parallelFt = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'PARALLEL_SEMESTER', durationWeeks: 8, daysPerWeek: 5, hoursPerDay: 8,
  });
  assert.equal(parallelFt.verdict, 'NOT_COUNTED');

  // Full-time during Bachelor semester without courses -> COUNTS; with courses -> NOT_COUNTED
  const bscOk = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 9, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'BACHELOR_SEMESTER', durationWeeks: 8, daysPerWeek: 5, hoursPerDay: 8, hasCoursesDuringBachelor: false,
  });
  assert.equal(bscOk.verdict, 'COUNTS');
  const bscWithCourses = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 9, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'BACHELOR_SEMESTER', durationWeeks: 8, daysPerWeek: 5, hoursPerDay: 8, hasCoursesDuringBachelor: true,
  });
  assert.equal(bscWithCourses.verdict, 'NOT_COUNTED');

  // Part-time parallel to semester > 20 hrs/wk -> NOT_COUNTED
  const ptTooHigh = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'PART_TIME', timing: 'PARALLEL_SEMESTER', consecutiveHours: 120, weeklyHours: 25,
  });
  assert.equal(ptTooHigh.verdict, 'NOT_COUNTED');

  // Part-time 120 consecutive hrs at 15 hrs/wk -> converts to 4 weeks
  const ptOk = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'PART_TIME', timing: 'PARALLEL_SEMESTER', consecutiveHours: 120, weeklyHours: 15,
  });
  assert.equal(ptOk.countedWeeksEstimate, 4);
  assert.ok(['COUNTS', 'COUNTS_WITH_CONDITIONS'].includes(ptOk.verdict));

  // MET 2-week internship rejected unless petroleum engineering
  const met2w = evaluateScadInternshipEligibility({
    faculty: 'MET', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'SUMMER_VACATION', durationWeeks: 2, daysPerWeek: 5, hoursPerDay: 8,
  });
  assert.equal(met2w.verdict, 'NOT_COUNTED');
  const pet2w = evaluateScadInternshipEligibility({
    faculty: 'EMS', currentSemester: 6, activityKind: 'PRACTICAL_WORK',
    workArrangement: 'FULL_TIME', timing: 'SUMMER_VACATION', durationWeeks: 2, daysPerWeek: 5, hoursPerDay: 8, isPetroleumEngineering: true,
  });
  assert.equal(pet2w.verdict, 'COUNTS');
});

test('assessOpportunityScadCredit flags pre-Sem-5 experience-only, short durations, and countable internships', () => {
  const opp8w = { type: 'INTERNSHIP', durationWeeks: 8, estimatedWeeklyHours: 40 };
  const opp2w = { type: 'INTERNSHIP', durationWeeks: 2, estimatedWeeklyHours: 40 };

  assert.equal(assessOpportunityScadCredit(opp8w, { faculty: 'MET', currentSemester: 6 }).status, 'COUNTS');
  assert.equal(assessOpportunityScadCredit(opp8w, { faculty: 'MET', currentSemester: 3 }).status, 'EXPERIENCE_ONLY');
  assert.equal(assessOpportunityScadCredit(opp2w, { faculty: 'MET', currentSemester: 6 }).status, 'CHECK_CONDITIONS');
  assert.equal(assessOpportunityScadCredit(opp2w, { faculty: 'MGT', currentSemester: 6 }).status, 'COUNTS');
});

test('parseScadBookletText parses Summer Internship Booklet text blocks accurately', () => {
  const sample = `
Summer Internship Booklet 2026
Company
Name
Coligo Edu
Industry
EdTech
Website
web.coligotech.com
Internship Title
QA & Product Testing Intern
Dep.
Engineering
Job Description
Test web and mobile software applications and file bug reports.
Qualifications
Attention to detail and computer science fundamentals.
Required Major
IET ; MET
Target Group
2nd Year ; 3rd Year ; 4th Year
Type
Full-Time
Work Days
5 days
Work Hours
8 hours
Location
Maadi, Cairo
Transportation
Not Provided
Comp.
Paid
Duration in weeks
8 to 12
Start Date
1/7/2026
Deadline
30/5/2026
How to apply
https://forms.gle/ajxjTo3id6VFFy3Z9
`;
  const result = parseScadBookletText(sample, {
    bookletName: 'Summer 2026',
    facultyFilter: 'MET',
    availableCompetencyKeys: ['SOFTWARE_ENGINEERING'],
  });
  assert.equal(result.format, 'SUMMER_INTERNSHIP_BOOKLET');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, 'Coligo Edu: QA & Product Testing Intern');
  assert.deepEqual(result.items[0].eligibilityRules.eligibleMajors.sort(), ['IET', 'MET']);
  assert.equal(result.items[0].eligibilityRules.minimumSemester, 3);
  assert.equal(result.items[0].eligibilityRules.maximumSemester, 8);
  assert.equal(result.items[0].durationWeeks, 8);
  assert.equal(result.items[0].fundingType, 'PAID');
  assert.deepEqual(result.items[0].eligibilityRules.requiredCompetencyKeys, ['SOFTWARE_ENGINEERING']);
});

test('parseScadBookletPdfBuffer parses real SCAD Summer Booklet PDF if available locally', (t) => {
  const samplePdf = 'C:/Users/LEGION/.gemini/antigravity/brain/56f3a752-fc7e-45fc-b2fd-5e7cfefd6739/.user_uploaded/media_1796737061434_a229b848.pdf';
  if (!fs.existsSync(samplePdf)) {
    t.skip('Local SCAD PDF fixture not present in this environment.');
    return;
  }
  const result = parseScadBookletPdfBuffer(fs.readFileSync(samplePdf), {
    bookletName: 'Summer Internship Booklet 2026',
    facultyFilter: 'MET',
    maxItems: 10,
  });
  assert.equal(result.format, 'SUMMER_INTERNSHIP_BOOKLET');
  assert.ok(result.pageCount > 100);
  assert.ok(result.totalParsed > 200);
  assert.equal(result.items.length, 10);
});
