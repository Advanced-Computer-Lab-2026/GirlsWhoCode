
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  creditHourAllowance,
  bachelorProjectEligibility,
} from '../src/services/advising-directory/advisingAcademicRules.js';

// =============================================
// 1. STANDARD CREDIT-HOUR ALLOWANCE
// =============================================

for (const [semester, hours] of [
  [3, 34],
  [4, 34],
  [5, 30],
  [6, 30],
  [7, 28],
  [8, 24],
  [9, 24],
]) {
  test(`semester ${semester} allows ${hours} hours without probation`, () => {
    const actual = creditHourAllowance(semester, 2.5);

    assert.equal(actual.standardHours, hours);
    assert.equal(actual.allowedHours, hours);
    assert.equal(actual.probation, false);
    assert.equal(actual.increaseAllowed, true);
  });
}

// =============================================
// 2. PROBATION — 25% REDUCTION
// =============================================

for (const [semester, hours] of [
  [3, 26],
  [4, 26],
  [5, 23],
  [6, 23],
  [7, 21],
  [8, 18],
]) {
  test(`probation semester ${semester} allows ${hours} hours and no increase`, () => {
    const actual = creditHourAllowance(semester, 3.70);

    assert.equal(actual.allowedHours, hours);
    assert.equal(actual.probation, true);
    assert.equal(actual.increaseAllowed, false);
  });
}

test('GPA below 3.70 does not trigger probation', () => {
  assert.equal(creditHourAllowance(5, 3.69).probation, false);
});

test('GPA above 3.70 triggers probation', () => {
  assert.equal(creditHourAllowance(5, 3.90).probation, true);
});

test('invalid semester and GPA are rejected', () => {
  assert.equal(creditHourAllowance(2, 2.5), null);
  assert.equal(creditHourAllowance(4.5, 2.5), null);
  assert.equal(creditHourAllowance(5, NaN), null);
});

// =============================================
// 3. TEST COURSE CATALOGUE
// =============================================

const catalogue = [
  ...['CSEN101', 'MATH201', 'CSEN301'].map(
    (courseCode, index) => ({
      _id: `c${index + 1}`,
      courseCode,
      curriculumPlacements: [
        {
          faculty: 'MET',
          major: 'CS',
          recommendedSemester: index + 1,
        },
      ],
    })
  ),

  {
    _id: 'eng',
    courseCode: 'ENGL101',
    isEnglishRequirement: true,
  },

  {
    _id: 'rpw',
    courseCode: 'RPW401',
  },
];

const record = (courseId, status) => ({
  courseId,
  status,
});

const evaluate = (records, courses = catalogue) =>
  bachelorProjectEligibility(
    {
      faculty: 'MET',
      major: 'CS',
      courseRecords: records,
    },
    courses
  );

const completed = (excluded = []) =>
  catalogue
    .filter((course) => !excluded.includes(course._id))
    .map((course) => record(course._id, 'completed'));

// =============================================
// 4. BACHELOR-PROJECT ELIGIBILITY
// =============================================

test('all semester 1–6 and English requirements complete: eligible', () => {
  assert.equal(evaluate(completed()).eligible, true);
});

test('one failed non-English requirement: eligible', () => {
  assert.equal(
    evaluate([
      ...completed(['c1']),
      record('c1', 'failed'),
    ]).eligible,
    true
  );
});

test('two failed non-English requirements: eligible', () => {
  assert.equal(
    evaluate([
      ...completed(['c1', 'c2']),
      record('c1', 'failed'),
      record('c2', 'failed'),
    ]).eligible,
    true
  );
});

test('three failed non-English requirements: ineligible', () => {
  assert.equal(
    evaluate([
      ...completed(['c1', 'c2', 'c3']),
      ...['c1', 'c2', 'c3'].map((id) =>
        record(id, 'failed')
      ),
    ]).eligible,
    false
  );
});

test('RPW missing: ineligible', () => {
  const result = evaluate(completed(['rpw']));

  assert.equal(result.eligible, false);
  assert.deepEqual(result.missingEnglishCourses, ['RPW401']);
});

test('English missing: ineligible', () => {
  assert.equal(evaluate(completed(['eng'])).eligible, false);
});

test('incomplete non-English course without failed status: ineligible', () => {
  assert.equal(evaluate(completed(['c1'])).eligible, false);
});

test('empty catalogue: eligibility unknown', () => {
  assert.equal(evaluate(completed(), []).eligible, null);
});

test('catalogue with no required courses: eligibility unknown', () => {
  assert.equal(
    evaluate([], [
      {
        _id: 'elective',
        courseCode: 'ELEC700',
      },
    ]).eligible,
    null
  );
});
