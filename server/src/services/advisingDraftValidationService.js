
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { toMandatoryCandidates } from './studentFeaturePolicy.js';
import { calculateAdvisingCreditHours } from './advisingCreditHoursPolicy.js';
import { clockTimeToMinutes } from './studentFeaturePolicy.js';

const str = value => String(value);
const issue = (code, message, courseCode = null, componentType = null) => ({ code, message, courseCode, componentType });

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

// Pure rules enable fast tests without changing any actual draft or capacity.
export function analyzeAdvisingDraft({ student, schedule, offerings, mandatoryCourses, extraHoursRequests }) {
  const issues = [];
  const offeringById = new Map(offerings.map(offering => [str(offering._id), offering]));
  const selectedCourseIds = new Set();
  const selectedHours = [];
  const meetings = [];
  const completedIds = new Set(student.courseRecords.filter(record => record.status === 'completed').map(record => str(record.courseId)));
  const requestsById = new Map(extraHoursRequests.map(request => [str(request._id), request]));
  const seenOfferingIds = new Set();

  for (const assignment of schedule.courseAssignments) {
    const offeringId = str(assignment.courseOfferingId);
    const offering = offeringById.get(offeringId);

    if (seenOfferingIds.has(offeringId)) {
      issues.push(issue('DUPLICATE_COURSE', 'This course offering appears more than once in the draft.'));
      continue;
    }

    seenOfferingIds.add(offeringId);

    if (!offering?.courseId || typeof offering.courseId !== 'object') {
      issues.push(issue('INVALID_OFFERING', 'A selected course offering or its course record is missing.'));
      continue;
    }

    const course = offering.courseId;
    const code = course.courseCode;
    selectedCourseIds.add(str(course._id));

    if (Number.isFinite(course.creditHours)) {
      selectedHours.push(course.creditHours);
    } else {
      issues.push(issue('INVALID_CREDIT_HOURS', `Invalid credit hours for ${code}.`, code));
    }

    if (!offering.isPublished) {
      issues.push(issue('UNPUBLISHED_OFFERING', `${code} is not published.`, code));
    }

    if (str(offering.academicTermId) !== str(schedule.academicTermId)) {
      issues.push(issue('WRONG_TERM', `${code} belongs to another term.`, code));
    }

    for (const prerequisite of course.prerequisites ?? []) {
      if (!completedIds.has(str(prerequisite))) {
        issues.push(issue('UNMET_PREREQUISITE', `${code} has an unmet prerequisite (${str(prerequisite)}).`, code));
      }
    }

    if (!(offering.slots ?? []).length) {
      issues.push(issue('MISSING_REQUIRED_SLOTS', `${code} has no available lecture, tutorial or lab slots.`, code));
    }

    const slotMap = new Map((offering.slots ?? []).map(slot => [str(slot._id), slot]));
    const selectedSlots = [];
    const slotIds = assignment.assignedSlotIds.map(str);

    if (new Set(slotIds).size !== slotIds.length) {
      issues.push(issue('DUPLICATE_SLOT', `${code} has duplicate assigned slot references.`, code));
    }

    for (const slotId of new Set(slotIds)) {
      const slot = slotMap.get(slotId);

      if (!slot) {
        issues.push(issue('INVALID_SLOT', `${code} references a slot that no longer exists.`, code));
        continue;
      }

      selectedSlots.push(slot);

      if (!Number.isInteger(slot.maximumCapacity) ||
          !Number.isInteger(slot.assignedStudentCount) ||
          slot.assignedStudentCount < 1 ||
          slot.assignedStudentCount > slot.maximumCapacity) {
        issues.push(issue('CAPACITY_PROBLEM', `${code} ${slot.type} Group ${slot.groupNumber} has inconsistent or exceeded capacity.`, code, slot.type));
      }

      try {
        const start = clockTimeToMinutes(slot.startTime);
        const end = clockTimeToMinutes(slot.endTime);

        if (end <= start) throw Error('Invalid range');

        meetings.push({
          code,
          type: slot.type,
          groupNumber: slot.groupNumber,
          day: slot.day,
          start,
          end,
          slotId,
        });
      } catch {
        issues.push(issue('INVALID_SLOT_TIME', `${code} has an invalid meeting time.`, code, slot.type));
      }
    }

    // A component is required only when that offering defines at least one group for it.
    for (const type of ['LECTURE', 'TUTORIAL', 'LAB']) {
      const available = (offering.slots ?? []).filter(slot => slot.type === type);

      if (!available.length) continue;

      const assigned = selectedSlots.filter(slot => slot.type === type);

      if (!assigned.length) {
        issues.push(issue('MISSING_REQUIRED_SLOTS', `${code} is missing its ${type.toLowerCase()} group.`, code, type));
        continue;
      }

      const groups = new Set(assigned.map(slot => slot.groupNumber));

      if (groups.size !== 1) {
        issues.push(issue('MULTIPLE_GROUPS', `${code} has multiple assigned ${type.toLowerCase()} groups.`, code, type));
      } else {
        const groupNumber = assigned[0].groupNumber;
        const complete = available.filter(slot => slot.groupNumber === groupNumber);

        if (complete.length !== assigned.length ||
            complete.some(slot => !slotIds.includes(str(slot._id)))) {
          issues.push(issue('INCOMPLETE_GROUP', `${code} ${type.toLowerCase()} Group ${groupNumber} is not fully assigned.`, code, type));
        }
      }
    }

    if (assignment.addedByExtraHoursRequestId) {
      const request = requestsById.get(str(assignment.addedByExtraHoursRequestId));

      const valid = request &&
        request.paymentReviewRequired !== true &&
        request.requestStatus === 'SUBMITTED' &&
        request.coordinatorDecision === 'APPROVED' &&
        ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(request.settlementStatus) &&
        (request.requestedCourses ?? []).some(item => str(item.courseId) === str(course._id));

      if (!valid) {
        issues.push(issue('INVALID_EXTRA_HOURS_APPROVAL', `${code} has no valid settled extra-hours authorization.`, code));
      }
    }
  }

  for (const course of mandatoryCourses) {
    if (!selectedCourseIds.has(str(course.courseId))) {
      issues.push(issue('MISSING_MANDATORY_COURSE', `${course.courseCode} is mandatory but missing from the draft.`, course.courseCode));
    }
  }

  for (let i = 0; i < meetings.length; i++) {
    for (let j = i + 1; j < meetings.length; j++) {
      const a = meetings[i];
      const b = meetings[j];

      if (a.day === b.day && a.start < b.end && b.start < a.end) {
        issues.push(issue('TIMETABLE_CLASH', `${a.code} ${a.type} Group ${a.groupNumber} clashes with ${b.code} ${b.type} Group ${b.groupNumber}.`, a.code));
      }
    }
  }

  let creditHours = null;

  try {
    creditHours = calculateAdvisingCreditHours({
      semester: student.currentSemester,
      gpa: student.gpa,
      creditHours: selectedHours,
    });

    if (creditHours.selectedHours > 34) {
      issues.push(issue('MAX_CREDIT_HOURS', 'The draft exceeds the absolute maximum of 34 credit hours.'));
    }

    if (creditHours.extraHours > 0) {
      const authorized = schedule.courseAssignments.some(assignment => {
        const request = requestsById.get(str(assignment.addedByExtraHoursRequestId));

        return request &&
          request.paymentReviewRequired !== true &&
          request.requestStatus === 'SUBMITTED' &&
          request.coordinatorDecision === 'APPROVED' &&
          ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(request.settlementStatus) &&
          request.requestedHours >= creditHours.extraHours;
      });

      if (creditHours.probation || !authorized) {
        issues.push(issue('CREDIT_HOUR_LIMIT', 'Selected credit hours exceed the standard allowance without sufficient settled authorization.'));
      }
    }
  } catch {
    issues.push(issue('INVALID_CREDIT_HOURS', 'The credit-hour allowance cannot be calculated.'));
  }

  return {
    valid: issues.length === 0,
    issueCount: issues.length,
    issues,
    creditHours,
    scheduleVersion: schedule.version,
    updatedAt: schedule.updatedAt,
  };
}

export async function validateAdvisingDraft({ studentId, termId, actor, userId, session = null, allowedStates = ['DRAFT'] }) {
  if (!['advisor', 'coordinator'].includes(actor)) {
    fail(403, 'FORBIDDEN', 'Staff access required.');
  }

  const inSession = query => session ? query.session(session) : query;

  // Sequential database reads prevent concurrent operations
  // on the same MongoDB transaction session.
  const student = await inSession(Student.findById(studentId)).lean();

  const term = await inSession(
    AcademicTerm.findById(termId).select('_id')
  ).lean();

  const schedule = await inSession(
    Schedule.findOne({
      studentId,
      academicTermId: termId,
      scheduleType: 'ADVISING',
    })
  ).lean();

  if (!student || student.studentType !== 'ADVISING') {
    fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
  }

  if (actor === 'advisor' && str(student.assignedAdvisorId) !== str(userId)) {
    fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor can validate this draft.');
  }

  if (!term) {
    fail(404, 'TERM_NOT_FOUND', 'Academic term not found.');
  }

  if (!schedule) {
    fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create a draft schedule before validating it.');
  }

  if (!allowedStates.includes(schedule.state)) {
    fail(409, 'DRAFT_NOT_EDITABLE', 'The schedule is not in a state that can be validated.');
  }

  const ids = schedule.courseAssignments.map(a => a.courseOfferingId);

  const candidateIds = [
    ...new Set(
      student.courseRecords
        .filter(r => ['failed', 'unattended'].includes(r.status))
        .map(r => str(r.courseId))
    ),
  ];

  // These queries must also execute sequentially when using
  // the transaction session supplied by Requirement 80.
  const offerings = await inSession(
    CourseOffering.find({
      _id: { $in: ids },
    }).populate({
      path: 'courseId',
      select: '_id courseCode name creditHours prerequisites',
    })
  ).lean();

  const failedCourses = await inSession(
    Course.find({
      _id: { $in: candidateIds },
    }).select('_id courseCode name creditHours')
  ).lean();

  const removals = await inSession(
    MandatoryCourseRemovalRequest.find({
      studentId,
      academicTermId: termId,
      status: 'APPROVED',
    }).select('courseId')
  ).lean();

  const requests = await inSession(
    ExtraHoursRequest.find({
      studentId,
      academicTermId: termId,
    }).select('_id requestStatus coordinatorDecision settlementStatus requestedHours requestedCourses paymentReviewRequired')
  ).lean();

  const mandatoryCourses = toMandatoryCandidates(
    student.courseRecords,
    new Map(failedCourses.map(c => [str(c._id), c])),
    removals.map(r => r.courseId)
  );

  const result = analyzeAdvisingDraft({
    student,
    schedule,
    offerings,
    mandatoryCourses,
    extraHoursRequests: requests,
  });

  return {
    studentId: str(student._id),
    termId: str(term._id),
    scheduleId: str(schedule._id),
    courseAssignmentCount: schedule.courseAssignments.length,
    ...result,
  };
}
