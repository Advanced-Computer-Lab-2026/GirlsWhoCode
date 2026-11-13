import { createHash } from 'node:crypto';

export const UNIVERSITY_TIME_ZONE = 'Africa/Cairo';

export function calendarError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

function utcDay(value) {
  const parsed = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    throw calendarError(409, 'INVALID_TEACHING_PERIOD', 'The academic term has invalid teaching dates.');
  }
  // AcademicTerm stores DATE-ONLY values at UTC midnight. Keep the civil date.
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

function localDate(utcTimestamp) {
  return new Date(utcTimestamp).toISOString().slice(0, 10);
}

function parseTime(value) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? '')) {
    throw calendarError(409, 'INVALID_SCHEDULE_SLOT', 'A scheduled class has an invalid time.');
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function recurringEventForSlot({ studentId, scheduleId, offeringId, slot, course, instructors = [], teachingStartDate, teachingEndDate }) {
  const start = utcDay(teachingStartDate);
  const end = utcDay(teachingEndDate);
  if (end < start) {
    throw calendarError(409, 'INVALID_TEACHING_PERIOD', 'Teaching end cannot precede teaching start.');
  }
  if (!Number.isInteger(slot.day) || slot.day < 1 || slot.day > 7) {
    throw calendarError(409, 'INVALID_SCHEDULE_SLOT', 'A class has an invalid weekday.');
  }
  const startMinute = parseTime(slot.startTime);
  const endMinute = parseTime(slot.endTime);
  if (endMinute <= startMinute) {
    throw calendarError(409, 'INVALID_SCHEDULE_SLOT', 'A class must finish after it starts on the same day.');
  }
  if (!course?.courseCode || !course?.name || !slot?._id) {
    throw calendarError(409, 'INCOMPLETE_SCHEDULE', 'A scheduled class is missing its course or slot information.');
  }
  const firstWeekday = new Date(start).getUTCDay() || 7; // Monday=1, Sunday=7
  const first = start + ((slot.day - firstWeekday + 7) % 7) * 86_400_000;
  if (first > end) return null; // This weekday does not occur within teaching dates.
  const count = Math.floor((end - first) / (7 * 86_400_000)) + 1;
  const date = localDate(first);
  const id = `acl${createHash('sha256').update(`${studentId}:${scheduleId}:${offeringId}:${slot._id}`).digest('hex').slice(0, 48)}`;
  const names = [...new Set(instructors.map((i) => i?.fullName?.trim()).filter(Boolean))];
  return {
    mapping: { scheduleId, courseOfferingId: offeringId, slotId: String(slot._id), externalEventId: id },
    event: {
      id,
      summary: `${course.courseCode} · ${course.name} (${slot.type})`,
      location: slot.room || '',
      description: [
        `Course: ${course.courseCode} — ${course.name}`,
        `Slot: ${slot.type}${slot.groupNumber ? `, Group ${slot.groupNumber}` : ''}`,
        `Room: ${slot.room || 'Not specified'}`,
        `Instructor: ${names.length ? names.join(', ') : 'Not specified'}`,
        'Synced from GUC Academic Scheduling',
      ].join('\n'),
      start: { dateTime: `${date}T${slot.startTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
      end: { dateTime: `${date}T${slot.endTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
      recurrence: [`RRULE:FREQ=WEEKLY;COUNT=${count}`],
      extendedProperties: { private: { aclScheduleId: String(scheduleId), aclSlotId: String(slot._id) } },
    },
  };
}

export function planCalendarEvents({ studentId, schedule, term, offerings, courses, instructors }) {
  if (schedule?.state !== 'PROCESSED') {
    throw calendarError(409, 'SCHEDULE_NOT_PROCESSED', 'Only a processed schedule can be synchronized.');
  }
  const offeringById = new Map(offerings.map((v) => [String(v._id), v]));
  const courseById = new Map(courses.map((v) => [String(v._id), v]));
  const instructorById = new Map(instructors.map((v) => [String(v._id), v]));
  const events = [];
  for (const assignment of schedule.courseAssignments ?? []) {
    const offering = offeringById.get(String(assignment.courseOfferingId));
    const course = courseById.get(String(offering?.courseId));
    if (!offering || !course || String(offering.academicTermId) !== String(schedule.academicTermId)) {
      throw calendarError(409, 'INCOMPLETE_SCHEDULE', 'The processed schedule references an unavailable course offering.');
    }
    for (const slotId of assignment.assignedSlotIds ?? []) {
      const slot = offering.slots.find((s) => String(s._id) === String(slotId));
      if (!slot) throw calendarError(409, 'INCOMPLETE_SCHEDULE', 'The processed schedule references an unavailable class slot.');
      const result = recurringEventForSlot({
        studentId, scheduleId: String(schedule._id), offeringId: String(offering._id), slot, course,
        instructors: (slot.instructorIds ?? []).map((id) => instructorById.get(String(id))),
        teachingStartDate: term.teachingStartDate, teachingEndDate: term.teachingEndDate,
      });
      if (result) events.push(result);
    }
  }
  return events;
}
