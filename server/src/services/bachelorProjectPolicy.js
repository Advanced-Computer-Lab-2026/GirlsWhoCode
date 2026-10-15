
const MAX_CORE_COURSES = 2;
const MAX_HUMANITIES_COURSES = 2;
const MAX_ADDITIONAL_COURSES = 4;

const HUMANITIES_NAMES = new Set([
  'seminar',
  'introduction to management',
  'project management',
]);

export function isBachelorProjectSeason(season) {
  return season === 'WINTER' || season === 'SPRING';
}

export function classifyBachelorCourse(course) {
  const name = String(course?.name ?? "")
    .trim()
    .toLowerCase();

  const isAllowedHumanity =
    name.startsWith("german") ||
    [
      "seminar",
      "introduction to management",
      "project management",
    ].includes(name);

  if (course?.courseType === "HUMA" && isAllowedHumanity) {
    return "HUMANITIES";
  }

  if (course?.courseType === "CORE") {
    return "CORE";
  }

  return "NOT_ALLOWED";
}

export function validateBachelorProjectSelection({
  eligible,
  season,
  additionalCourses,
}) {
  const errors = [];

  if (eligible !== true) {
    errors.push(
      'The student must be eligible for the bachelor project.'
    );
  }

  if (!isBachelorProjectSeason(season)) {
    errors.push(
      'The bachelor project must be taken in Winter or Spring.'
    );
  }

  if (!Array.isArray(additionalCourses)) {
    errors.push('Additional courses must be an array.');

    return {
      valid: false,
      errors,
    };
  }

  if (additionalCourses.length > MAX_ADDITIONAL_COURSES) {
    errors.push(
      'A maximum of four additional courses is allowed.'
    );
  }

  const coreCount = additionalCourses.filter(
    (course) => classifyBachelorCourse(course) === 'CORE'
  ).length;

  const humanitiesCount = additionalCourses.filter(
    (course) =>
      classifyBachelorCourse(course) === 'HUMANITIES'
  ).length;

  const invalidCourses = additionalCourses.filter(
    (course) =>
      classifyBachelorCourse(course) === 'NOT_ALLOWED'
  );

  if (coreCount > MAX_CORE_COURSES) {
    errors.push('A maximum of two core courses is allowed.');
  }

  if (humanitiesCount > MAX_HUMANITIES_COURSES) {
    errors.push(
      'A maximum of two humanities courses is allowed.'
    );
  }

  if (invalidCourses.length > 0) {
    errors.push(
      'Only core courses and the specified humanities are allowed.'
    );
  }

  const courseIds = additionalCourses.map(
    (course) => String(course._id)
  );

  if (new Set(courseIds).size !== courseIds.length) {
    errors.push('Duplicate courses are not allowed.');
  }

  return {
    valid: errors.length === 0,
    errors,
    coreCount,
    humanitiesCount,
    requiresExtraHoursApproval: additionalCourses.length > 0,
  };
}


