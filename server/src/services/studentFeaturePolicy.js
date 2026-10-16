const SCHEDULE_STATES_VISIBLE_TO_STUDENT = new Set([
  "READY_FOR_STUDENT_REVIEW",
  "PROCESSED",
]);

export function isScheduleVisibleToStudent(studentType, schedule) {
  if (!schedule) return false;

  if (studentType === "NORMAL") {
    return (
      schedule.scheduleType === "STANDARD" &&
      schedule.state === "PROCESSED"
    );
  }

  if (studentType === "ADVISING") {
    return (
      schedule.scheduleType === "ADVISING" &&
      SCHEDULE_STATES_VISIBLE_TO_STUDENT.has(schedule.state)
    );
  }

  return false;
}

export function sameCourseCodeSet(left, right) {
  const a = new Set(left);
  const b = new Set(right);

  return (
    a.size > 0 &&
    a.size === b.size &&
    [...a].every((code) => b.has(code))
  );
}

export function clockTimeToMinutes(value) {
  if (
    typeof value !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new TypeError(
      "Schedule slot time must use HH:mm.",
    );
  }

  const [hour, minute] = value.split(":").map(Number);

  return hour * 60 + minute;
}

export function findDaysOff(courses) {
  const scheduledDays = new Set(
    courses.flatMap((course) =>
      course.slots.map((slot) => slot.day),
    ),
  );

  return [1, 2, 3, 4, 5, 6, 7].filter(
    (day) => !scheduledDays.has(day),
  );
}

export function isAdvisingDeadlineOpen(
  now,
  deadline,
) {
  const cairoDate = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    },
  ).format(now);

  return (
    cairoDate <=
    new Date(deadline).toISOString().slice(0, 10)
  );
}

export function isWholeScheduleSwapDeadlineOpen(
  now,
  deadline,
) {
  if (!deadline) return false;

  const cairoDate = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    },
  ).format(now);

  return (
    cairoDate <=
    new Date(deadline).toISOString().slice(0, 10)
  );
}

export function toMandatoryCandidates(
  courseRecords,
  coursesById,
  approvedRemovalCourseIds,
) {
  const approvedRemovals = new Set(
    approvedRemovalCourseIds.map(String),
  );

  const completedCourseIds = new Set(
    courseRecords
      .filter(
        (record) =>
          record.status?.toLowerCase() === "completed",
      )
      .map((record) => String(record.courseId)),
  );

  const candidates = new Map();

  for (const record of courseRecords) {
    const status = record.status?.toLowerCase();

    if (
      !["failed", "unattended"].includes(status)
    ) {
      continue;
    }

    const courseId = String(record.courseId);

    if (
      approvedRemovals.has(courseId) ||
      completedCourseIds.has(courseId)
    ) {
      continue;
    }

    const course = coursesById.get(courseId);

    if (!course) {
      throw new Error(
        "A course record references a missing course.",
      );
    }

    if (!candidates.has(courseId)) {
      candidates.set(courseId, {
        courseId,
        courseCode: course.courseCode,
        name: course.name,
        creditHours: course.creditHours,
        attempts: [],
      });
    }

    candidates.get(courseId).attempts.push({
      status,
      attemptType: record.attemptType,
      academicTermId: String(
        record.academicTermId,
      ),
    });
  }

  return [...candidates.values()].sort((a, b) =>
    a.courseCode.localeCompare(b.courseCode),
  );
}