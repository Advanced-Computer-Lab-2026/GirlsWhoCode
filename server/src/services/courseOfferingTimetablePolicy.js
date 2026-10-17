import { CourseOffering } from '../models/CourseOffering.js';

// Same half-open interval and room/instructor rules as Req22/25. Unpublished
// offerings participate too: publication cannot turn two conflicting drafts live.
export function offeringConflicts(candidate, others = []) {
  const conflicts = [];
  const compare = (left, right, otherId) => {
    if (left.day !== right.day || left.startTime >= right.endTime || right.startTime >= left.endTime) return;
    const codes = [];
    if (left.room === right.room) codes.push('ROOM_CONFLICT');
    const instructorIds = left.instructorIds.map(String).filter(id => right.instructorIds.map(String).includes(id));
    if (instructorIds.length) codes.push('INSTRUCTOR_CONFLICT');
    for (const code of codes) conflicts.push({ code, offeringId: otherId ? String(otherId) : null,
      slotId: left._id ? String(left._id) : null, conflictingSlotId: right._id ? String(right._id) : null,
      instructorIds: code === 'INSTRUCTOR_CONFLICT' ? instructorIds : [], room: left.room, day: left.day,
      startTime: left.startTime > right.startTime ? left.startTime : right.startTime,
      endTime: left.endTime < right.endTime ? left.endTime : right.endTime });
  };
  candidate.slots.forEach((slot, index) => {
    candidate.slots.slice(index + 1).forEach(other => compare(slot, other, candidate._id));
    others.filter(other => String(other._id) !== String(candidate._id) || !candidate._id)
      .forEach(offering => offering.slots.forEach(other => compare(slot, other, offering._id)));
  });
  return conflicts;
}

export function assertOfferingTimetable(candidate, others) {
  const conflicts = offeringConflicts(candidate, others);
  if (conflicts.length) throw Object.assign(new Error('Resolve room and instructor timetable conflicts before publishing or scheduling this offering.'), {
    status: 409, code: 'OFFERING_TIMETABLE_CONFLICT', details: conflicts.map(conflict => ({ ...conflict,
      field: 'body.isPublished', message: `${conflict.code}: day ${conflict.day}, ${conflict.startTime}–${conflict.endTime}, ${conflict.room}` })),
  });
}

export async function assertSchedulableOffering(offering, session = null) {
  if (!offering.isPublished) throw Object.assign(new Error('Only published offerings can be scheduled.'), { status: 409, code: 'OFFERING_UNPUBLISHED' });
  const others = await CourseOffering.find({ academicTermId: offering.academicTermId }).session(session).lean();
  assertOfferingTimetable(offering, others);
}

// Labels only: conflict detection remains exclusively in offeringConflicts.
export function describeOfferingConflicts(conflicts, candidate, others, courses, instructors) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const courseFor = offering => courses.find(course => String(course._id) === String(offering?.courseId));
  return conflicts.map(conflict => {
    const source = courseFor(candidate);
    const target = courseFor(others.find(offering => String(offering._id) === conflict.offeringId));
    const instructorNames = (conflict.instructorIds ?? []).map(id => instructors.find(item => String(item._id) === id)?.fullName ?? 'Instructor name unavailable');
    const resource = conflict.code === 'ROOM_CONFLICT' ? `room ${conflict.room}` : `instructor ${instructorNames.join(', ')}`;
    return { ...conflict, sourceCourseCode: source?.courseCode, sourceCourseName: source?.name,
      targetCourseCode: target?.courseCode, targetCourseName: target?.name, instructorNames,
      dayLabel: days[conflict.day - 1] ?? `Day ${conflict.day}`,
      message: `${conflict.code === 'ROOM_CONFLICT' ? 'Room' : 'Instructor'} conflict: ${source?.courseCode ?? 'Selected course'} and ${target?.courseCode ?? 'another meeting'} share ${resource} on ${days[conflict.day - 1] ?? conflict.day}, ${conflict.startTime}–${conflict.endTime}. Resolve before publication.` };
  });
}

export async function assertPublicationTimetable(candidate, others, lookups) {
  try { assertOfferingTimetable(candidate, others); }
  catch (error) {
    const ids = [...new Set([candidate, ...others].map(item => String(item.courseId)))];
    const instructorIds = [...new Set(error.details.flatMap(item => item.instructorIds ?? []))];
    const [courses, instructors] = await Promise.all([lookups.courses(ids), lookups.instructors(instructorIds)]);
    error.details = describeOfferingConflicts(error.details, candidate, [candidate, ...others], courses, instructors)
      .map(detail => ({ ...detail, field: 'body.isPublished' }));
    throw error;
  }
}
