
import { ScheduleActivityHistory } from "../../models/ScheduleActivityHistory.js";

export async function recordScheduleActivity({
  studentId,
  schedule,
  action,
  staff,
  reopeningReason = null,
  session,
}) {
  if (!schedule?._id || schedule.scheduleType !== "ADVISING") {
    throw new Error(
      "History can only be recorded for an advising schedule.",
    );
  }

  if (String(schedule.studentId) !== String(studentId)) {
    throw new Error(
      "The schedule does not belong to the supplied student.",
    );
  }

  if (!["PROCESSED", "REOPENED"].includes(action)) {
    throw new Error("Unsupported schedule history action.");
  }

  if (!Number.isInteger(schedule.version) || schedule.version < 1) {
    throw new Error("A valid schedule version is required.");
  }

  if (
    !staff?._id ||
    !staff.fullName?.trim() ||
    !staff.gucEmail?.trim() ||
    !["COORDINATOR", "ADMINISTRATOR"].includes(staff.role)
  ) {
    throw new Error("Valid coordinator or administrator details are required.");
  }

  const reason =
    typeof reopeningReason === "string"
      ? reopeningReason.trim()
      : null;

  if (action === "REOPENED" && !reason) {
    throw new Error("A reopening reason is required.");
  }

  if (action === "PROCESSED" && reason) {
    throw new Error("A processed action cannot have a reopening reason.");
  }

  const entry = {
    studentId,
    scheduleId: schedule._id,
    scheduleVersion: schedule.version,
    action,
    staffUserId: staff._id,
    staffName: staff.fullName,
    staffEmail: staff.gucEmail,
    staffRole: staff.role,
    occurredAt: new Date(),
    reopeningReason: action === "REOPENED" ? reason : null,
  };

  // When the caller supplies a MongoDB transaction session,
  // the history insert participates in that same transaction.
  const [created] = await ScheduleActivityHistory.create(
    [entry],
    session ? { session } : {},
  );

  return created;
}
