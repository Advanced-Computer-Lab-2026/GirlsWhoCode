function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function validateReopeningReason(reason) {
  if (typeof reason !== 'string' || !reason.trim()) {
    fail(400, 'REOPENING_REASON_REQUIRED', 'A reopening reason is required.');
  }
  const clean = reason.trim();
  if (clean.length > 2000) {
    fail(400, 'REOPENING_REASON_TOO_LONG', 'The reopening reason must be at most 2000 characters.');
  }
  return clean;
}

export function assertScheduleCanBeReopened(schedule, student, actor, userId) {
  if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Advisor or Coordinator access required.');
  if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
  if (actor === 'advisor' && String(student.assignedAdvisorId) !== String(userId)) {
    fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may reopen this schedule.');
  }
  if (!schedule) fail(404, 'SCHEDULE_NOT_FOUND', 'Advising schedule not found.');
  if (schedule.state !== 'PROCESSED') fail(409, 'SCHEDULE_NOT_PROCESSED', 'Only a processed advising schedule can be reopened.');
  if (!Number.isInteger(schedule.version) || schedule.version < 1) {
    fail(409, 'INVALID_SCHEDULE_VERSION', 'A processed schedule must have a valid version.');
  }
}
