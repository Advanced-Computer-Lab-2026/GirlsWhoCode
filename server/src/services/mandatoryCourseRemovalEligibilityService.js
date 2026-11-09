export const REMOVAL_REASONS = Object.freeze({
  FIRST_MAKEUP: "FIRST_MAKEUP",
  SECOND_MAKEUP: "SECOND_MAKEUP",
  OVER_157_HOURS: "OVER_157_HOURS",
  RESTRICTED_COURSE_PAIR: "RESTRICTED_COURSE_PAIR",
});

function reject(message) {
  return { eligible: false, message };
}

export function evaluateMandatoryRemovalEligibility({
  student,
  courseId,
  reasonCode,
  restrictedPairs = null,
  selectedCourseIds = [],
}) {
  const records = student.courseRecords ?? [];

  const courseRecords = records.filter(
    (record) => String(record.courseId) === String(courseId)
  );

  const failedCourseIds = new Set(
    records
      .filter((record) =>
        ["failed", "unattended"].includes(record.status)
      )
      .map((record) => String(record.courseId))
  );

  const completedCourseIds = new Set(
    records
      .filter((record) => record.status === "completed")
      .map((record) => String(record.courseId))
  );

  for (const id of completedCourseIds) {
    failedCourseIds.delete(id);
  }

  const hasFirstMakeup = courseRecords.some(
    (record) => record.attemptType === "FIRST_MAKEUP"
  );

  const hasSecondMakeup = courseRecords.some(
    (record) => record.attemptType === "SECOND_MAKEUP"
  );

  switch (reasonCode) {
    case REMOVAL_REASONS.FIRST_MAKEUP: {
      if (courseRecords.length === 0) {
        return reject("No academic attempt exists for this course.");
      }

      if (hasFirstMakeup || hasSecondMakeup) {
        return reject(
          "The student has already received a first makeup for this course."
        );
      }

      return {
        eligible: true,
        message: "First-makeup entitlement is available.",
      };
    }

    case REMOVAL_REASONS.SECOND_MAKEUP: {
      if (failedCourseIds.size < 1 || failedCourseIds.size > 2) {
        return reject(
          "Second makeup requires exactly one or two currently failed courses."
        );
      }

      if (!hasFirstMakeup) {
        return reject(
          "A first-makeup attempt must exist before a second makeup."
        );
      }

      if (hasSecondMakeup) {
        return reject(
          "The student has already received a second makeup for this course."
        );
      }

      return {
        eligible: true,
        message: "Second-makeup conditions are satisfied.",
      };
    }

    case REMOVAL_REASONS.OVER_157_HOURS: {
      if (
        !Number.isFinite(student.completedHours) ||
        student.completedHours <= 157
      ) {
        return reject(
          "Deferral requires more than 157 completed credit hours."
        );
      }

      return {
        eligible: true,
        message: "The completed-hours threshold is satisfied.",
      };
    }

    case REMOVAL_REASONS.RESTRICTED_COURSE_PAIR: {
      if (!Array.isArray(restrictedPairs)) {
        return reject(
          "Restricted-course pairing policy is not configured."
        );
      }

      const selected = new Set(selectedCourseIds.map(String));

      const conflict = restrictedPairs.some(
        ([first, second]) =>
          (String(first) === String(courseId) &&
            selected.has(String(second))) ||
          (String(second) === String(courseId) &&
            selected.has(String(first)))
      );

      if (!conflict) {
        return reject(
          "No officially restricted course pairing was found."
        );
      }

      return {
        eligible: true,
        message: "A restricted course pairing was found.",
      };
    }

    default:
      return reject("Invalid mandatory-course removal reason.");
  }
}