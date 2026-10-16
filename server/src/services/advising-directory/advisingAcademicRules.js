
// Requirement 59: derived, read-only academic policy.
// No database writes.

export function creditHourAllowance(semester, gpa) {
  if (
    !Number.isInteger(semester) ||
    semester < 3 ||
    !Number.isFinite(gpa)
  ) {
    return null;
  }

  const standardHours =
    semester <= 4 ? 34 :
    semester <= 6 ? 30 :
    semester === 7 ? 28 : 24;

  const probation = gpa >= 3.70;

  return {
    standardHours,
    allowedHours: probation
      ? Math.ceil(standardHours * 0.75)
      : standardHours,
    probation,
    increaseAllowed: !probation,
  };
}

export function bachelorProjectEligibility(student, courses) {
  if (!Array.isArray(courses) || courses.length === 0) {
    return {
      eligible: null,
      reason: 'Curriculum catalogue unavailable.',
    };
  }

  const required = courses.filter((course) =>
    course.curriculumPlacements?.some((placement) =>
      placement.faculty === student.faculty &&
      placement.major === student.major &&
      placement.recommendedSemester >= 1 &&
      placement.recommendedSemester <= 6
    ) ||
    course.isEnglishRequirement ||
    /^RPW/i.test(course.courseCode ?? '')
  );

  if (!required.length) {
    return {
      eligible: null,
      reason: 'Required curriculum courses are not configured.',
    };
  }

  const completed = new Set(
    student.courseRecords
      .filter((record) => record.status === 'completed')
      .map((record) => String(record.courseId))
  );

  const failed = new Set(
    student.courseRecords
      .filter((record) => record.status === 'failed')
      .map((record) => String(record.courseId))
  );

  const missing = required.filter(
    (course) => !completed.has(String(course._id))
  );

  const missingEnglish = missing.filter(
    (course) =>
      course.isEnglishRequirement ||
      /^RPW/i.test(course.courseCode ?? '')
  );

  const missingOther = missing.filter(
    (course) => !missingEnglish.includes(course)
  );

  const eligible =
    missingEnglish.length === 0 &&
    missingOther.length <= 2 &&
    missingOther.every((course) =>
      failed.has(String(course._id))
    );

  return {
    eligible,
    missingEnglishCourses: missingEnglish.map(
      (course) => course.courseCode
    ),
    missingOtherCourses: missingOther.map(
      (course) => course.courseCode
    ),
    reason: eligible
      ? 'All English requirements complete; no more than two failed semester 1–6 courses outstanding.'
      : 'Required courses or English requirements remain incomplete.',
  };
}
