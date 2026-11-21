import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { getAdvisingEligibleCourses } from './advisingEligibleCoursesService.js';
import { calculateAdvisingCreditHours } from './advisingCreditHoursPolicy.js';
import { selectExtraHoursAuthorization } from './advisingExtraHoursAuthorizationPolicy.js';
import { getRequiredMandatoryCourses } from "./advisingMandatoryCourseSelectionService.js";
function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

// Requirement 71: always recompute eligibility on the server, even when the
// browser obtained an eligible-courses list seconds earlier.
export async function addEligibleCourseToDraft({ studentId, termId, offeringId, actor, userId }) {
  const session = await mongoose.startSession();
  try {
    let output;
    await session.withTransaction(async () => {
      const student = await Student.findById(studentId)
        .select('_id studentType assignedAdvisorId currentSemester gpa courseRecords').session(session).lean();
      if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
      if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Staff access required.');
      if (actor === 'advisor' && String(student.assignedAdvisorId) !== String(userId)) {
        fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may edit this draft.');
      }
      const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' })
        .session(session).lean();
      if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft first.');
      if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Only a DRAFT can be edited.');
      if (schedule.courseAssignments.some(item => String(item.courseOfferingId) === offeringId)) {
        fail(409, 'COURSE_ALREADY_SELECTED', 'The course is already in this draft.');
      }

     const requiredMandatory = await getRequiredMandatoryCourses({
  student,
  termId,
  session,
});

const mandatoryOfferings = await CourseOffering.find({
  academicTermId: termId,
  isPublished: true,
  courseId: {
    $in: requiredMandatory.map((course) => course.courseId),
  },
})
  .select('courseId')
  .session(session)
  .lean();

const selectedOfferings = await CourseOffering.find({
  academicTermId: termId,
  _id: {
    $in: schedule.courseAssignments.map(
      (assignment) => assignment.courseOfferingId
    ),
  },
})
  .select('courseId')
  .session(session)
  .lean();

const selectedCourseIds = new Set(
  selectedOfferings.map((offering) => String(offering.courseId))
);

const hasMissingOfferedMandatoryCourse = mandatoryOfferings.some(
  (offering) => !selectedCourseIds.has(String(offering.courseId))
);

if (hasMissingOfferedMandatoryCourse) {
  fail(
    409,
    'MANDATORY_COURSES_FIRST',
    'Add the mandatory courses offered this term before adding other courses.'
  );
}

      const eligible = await getAdvisingEligibleCourses({ studentId, termId, session });
      const selected = eligible.courses.find(item => item.courseOfferingId === offeringId);
      if (!selected) fail(409, 'COURSE_NOT_ELIGIBLE', 'This offering is not currently eligible for selection. Refresh the list.');

      const existingIds = schedule.courseAssignments.map(item => item.courseOfferingId);
      const assignedOfferings = await CourseOffering.find({ _id: { $in: existingIds }, academicTermId: termId })
        .select('_id courseId').populate({ path: 'courseId', select: 'creditHours' }).session(session).lean();
      const hours = new Map(assignedOfferings.map(item => [String(item._id), item.courseId?.creditHours]));
      const selectedHours = existingIds.map(item => hours.get(String(item)));
      if (selectedHours.some(value => !Number.isFinite(value))) {
        fail(409, 'INVALID_DRAFT_REFERENCE', 'A selected course is missing credit-hour information.');
      }
      const summary = calculateAdvisingCreditHours({
        semester: student.currentSemester, gpa: student.gpa,
        creditHours: [...selectedHours, selected.creditHours],
      });
      let extraHoursRequestId = null;
      if (summary.selectedHours > summary.allowedHours) {
        
        const approvedRequests = await ExtraHoursRequest.find({
          studentId,
          academicTermId: termId,
          requestStatus: 'SUBMITTED',
          coordinatorDecision: 'APPROVED',
          settlementStatus: { $in: ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'] },
        }).select('_id requestedHours requestedCourses requestStatus coordinatorDecision settlementStatus paymentReviewRequired')
          .session(session).lean();

        const authorization = selectExtraHoursAuthorization({
          requests: approvedRequests,
          courseId: selected.courseId,
          courseCreditHours: selected.creditHours,
          selectedHours: summary.selectedHours,
          standardAllowedHours: summary.allowedHours,
          alreadyUsedRequestIds: schedule.courseAssignments
            .map(item => item.addedByExtraHoursRequestId)
            .filter(Boolean),
        });
        if (!authorization) {
          fail(409, 'CREDIT_HOUR_LIMIT', 'This course would exceed the standard allowance without an active, settled, course-specific extra-hours approval.');
        }
        extraHoursRequestId = authorization.requestId;
      }
      const update = await Schedule.updateOne({
        _id: schedule._id, state: 'DRAFT', scheduleType: 'ADVISING',
        updatedAt: schedule.updatedAt, courseAssignments: schedule.courseAssignments,
      }, { $push: { courseAssignments: {
        courseOfferingId: offeringId, assignedSlotIds: [], selectionType: 'NON_MANDATORY',
        addedByExtraHoursRequestId: extraHoursRequestId,
      } } }, { session, runValidators: true });
      if (update.modifiedCount !== 1) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. Refresh and try again.');
      output = { scheduleId: String(schedule._id), courseOfferingId: offeringId, selectionType: 'NON_MANDATORY' };
    });
    return output;
  } finally {
    await session.endSession();
  }
}
