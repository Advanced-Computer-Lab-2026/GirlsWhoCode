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