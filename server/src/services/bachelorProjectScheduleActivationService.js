
import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { validateBachelorProjectSelection } from "./bachelorProjectPolicy.js";

const sid = (value) => String(value?._id ?? value);

function fail(code, message) {
  throw Object.assign(new Error(message), {
    status: 409,
    code,
  });
}

/**
 * Activates Bachelor Project additional courses after payment.
 *
 * Must run in the SAME MongoDB transaction as the successful
 * payment settlement.
 *
 * Ordinary extra-hours requests are left unchanged.
 */
export async function activateBachelorProjectAdditionalCourses({
  request,
  session,
}) {
  const checks = request.eligibilitySnapshot?.checks;

  if (checks?.source !== "BACHELOR_PROJECT") {
    return { activated: false, reason: "NOT_BACHELOR_PROJECT" };
  }

  if (
    request.requestStatus !== "SUBMITTED" ||
    request.coordinatorDecision !== "APPROVED" ||
    request.paymentChoice !== "PAY_NOW"
  ) {
    fail(
      "PROJECT_REQUEST_NOT_APPROVED",
      "Bachelor Project additional courses require an approved Pay Now request.",
    );
  }

  if (!session) {
    fail(
      "TRANSACTION_REQUIRED",
      "Schedule activation must run inside a payment transaction.",
    );
  }

  const ids = checks.selectedOfferingIds;

  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 4 ||
    new Set(ids.map(sid)).size !== ids.length
  ) {
    fail(
      "INVALID_PROJECT_OFFERINGS",
      "The Bachelor Project offering selection is invalid.",
    );
  }

  const offerings = await CourseOffering.find({
    _id: { $in: ids },
    academicTermId: request.academicTermId,
    isPublished: true,
  })
    .populate("courseId")
    .session(session)
    .lean();

  if (offerings.length !== ids.length) {
    fail(
      "PROJECT_OFFERINGS_UNAVAILABLE",
      "One or more additional course offerings are unavailable.",
    );
  }

  const courses = offerings.map((offering) => offering.courseId);

  if (courses.some((course) => !course)) {
    fail(
      "PROJECT_COURSE_MISSING",
      "An additional course could not be found.",
    );
  }

  const validation = validateBachelorProjectSelection({
    eligible: true,
    season: checks.termSeason,
    additionalCourses: courses,
  });

  if (!validation.valid) {
    fail(
      "INVALID_PROJECT_SELECTION",
      validation.errors.join(" "),
    );
  }

  const requestedCourseIds = request.requestedCourses.map(
    (item) => sid(item.courseId),
  );

  const selectedCourseIds = courses.map((course) => sid(course));

  if (
    requestedCourseIds.length !== selectedCourseIds.length ||
    new Set(requestedCourseIds).size !== requestedCourseIds.length ||
    selectedCourseIds.some(
      (id) => !requestedCourseIds.includes(id),
    )
  ) {
    fail(
      "PROJECT_REQUEST_MISMATCH",
      "The selected offerings do not match the approved courses.",
    );
  }

  const schedule = await Schedule.findOne({
    studentId: request.studentId,
    academicTermId: request.academicTermId,
    scheduleType: "ADVISING",
  })
    .session(session)
    .lean();

  if (!schedule || schedule.state !== "DRAFT") {
    fail(
      "PROJECT_SCHEDULE_UNAVAILABLE",
      "An editable advising draft is required to activate additional courses.",
    );
  }

  const assignments = schedule.courseAssignments ?? [];

  const projectExists = assignments.some(
    (item) => item.selectionType === "BACHELOR_PROJECT",
  );

  if (!projectExists) {
    fail(
      "BACHELOR_PROJECT_NOT_ASSIGNED",
      "The Bachelor Project must already be assigned.",
    );
  }

  const existingOfferingIds = new Set(
    assignments.map((item) => sid(item.courseOfferingId)),
  );

  const alreadyActivated = assignments.filter(
    (item) =>
      item.addedByExtraHoursRequestId &&
      sid(item.addedByExtraHoursRequestId) === sid(request),
  );

  if (alreadyActivated.length > 0) {
    if (
      alreadyActivated.length === ids.length &&
      ids.every((id) => existingOfferingIds.has(sid(id)))
    ) {
      return { activated: false, reason: "ALREADY_ACTIVATED" };
    }

    fail(
      "PARTIAL_PROJECT_ACTIVATION",
      "The schedule contains an incomplete activation that requires review.",
    );
  }

  if (ids.some((id) => existingOfferingIds.has(sid(id)))) {
    fail(
      "PROJECT_COURSE_ALREADY_ASSIGNED",
      "An additional course is already assigned to the schedule.",
    );
  }

  const newAssignments = ids.map((id) => ({
    courseOfferingId: id,
    assignedSlotIds: [],
    selectionType: "NON_MANDATORY",
    addedByExtraHoursRequestId: request._id,
  }));

  const result = await Schedule.updateOne(
    {
      _id: schedule._id,
      version: schedule.version,
      state: "DRAFT",
      "courseAssignments.addedByExtraHoursRequestId": {
        $ne: request._id,
      },
      "courseAssignments.courseOfferingId": {
        $nin: ids,
      },
    },
    {
      $push: {
        courseAssignments: { $each: newAssignments },
      },
      $inc: { version: 1 },
    },
    { session, runValidators: true },
  );

  if (result.modifiedCount !== 1) {
    fail(
      "PROJECT_SCHEDULE_CHANGED",
      "The schedule changed. Activation requires reconciliation.",
    );
  }

  return {
    activated: true,
    addedCourses: newAssignments.length,
  };
}
