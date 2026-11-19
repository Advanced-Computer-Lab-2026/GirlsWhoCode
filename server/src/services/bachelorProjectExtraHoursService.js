import { notifyCoordinatorAction } from './workflowNotificationService.js';

import { CourseOffering } from "../models/CourseOffering.js";
import { ExtraHoursRequest } from "../models/ExtraHoursRequest.js";
import { validateBachelorProjectSelection } from "./bachelorProjectPolicy.js";

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

/**
 * Prepares a pending extra-hours request for courses selected
 * alongside a Bachelor Project.
 *
 * Pricing must come from the approved extra-hours pricing service.
 * Do not hardcode a price or accept a price from the frontend.
 */
export async function prepareBachelorProjectExtraHours({
  student,
  term,
  additionalCourseOfferingIds,
  getCostPerHour,
}) {
  if (!Array.isArray(additionalCourseOfferingIds)) {
    fail(400, "INVALID_ADDITIONAL_COURSES", "Expected an array of offering IDs.");
  }

  if (additionalCourseOfferingIds.length === 0) {
    return null;
  }

  if (additionalCourseOfferingIds.length > 4) {
    fail(400, "TOO_MANY_COURSES", "Maximum four additional courses.");
  }

  const ids = additionalCourseOfferingIds.map(String);

  if (
    ids.some((id) => !/^[a-f\d]{24}$/i.test(id)) ||
    new Set(ids).size !== ids.length
  ) {
    fail(400, "INVALID_ADDITIONAL_COURSES", "Invalid or duplicate offering IDs.");
  }

  const offerings = await CourseOffering.find({
    _id: { $in: ids },
    academicTermId: term._id,
    isPublished: true,
  })
    .populate("courseId")
    .lean();

  if (offerings.length !== ids.length) {
    fail(
      400,
      "INVALID_ADDITIONAL_COURSES",
      "Every additional course must have a published offering in the selected term.",
    );
  }

  const courses = offerings.map((offering) => offering.courseId);

  if (courses.some((course) => !course)) {
    fail(400, "COURSE_NOT_FOUND", "An offering has no associated course.");
  }

  const courseIds = courses.map((course) => String(course._id));

  if (new Set(courseIds).size !== courseIds.length) {
    fail(400, "DUPLICATE_COURSE", "Cannot select the same course twice.");
  }

  const selection = validateBachelorProjectSelection({
    eligible: true,
    season: term.season,
    additionalCourses: courses,
  });

  if (!selection.valid) {
    fail(
      400,
      "INVALID_BACHELOR_PROJECT_SELECTION",
      
selection.errors?.join(" ") ||
  "Invalid additional-course selection."

    );
  }

  if (typeof getCostPerHour !== "function") {
    fail(
      503,
      "EXTRA_HOURS_PRICING_UNAVAILABLE",
      "The approved extra-hours pricing service is not connected.",
    );
  }

  const completedIds = new Set(
    student.courseRecords
      .filter((record) => record.status === "completed")
      .map((record) => String(record.courseId)),
  );

  const attemptedIds = new Set(
    student.courseRecords.map((record) => String(record.courseId)),
  );

  const requestedCourses = [];

  for (const course of courses) {
    const requestedHours = course.creditHours;

    if (!Number.isFinite(requestedHours) || requestedHours <= 0) {
      fail(400, "INVALID_CREDIT_HOURS", "Course credit hours must be positive.");
    }

    if (completedIds.has(String(course._id))) {
      fail(409, "COURSE_ALREADY_COMPLETED", "Cannot request a completed course.");
    }

    const courseCategory = attemptedIds.has(String(course._id))
      ? "REPEATED"
      : "NEW";

    const costPerHour = await getCostPerHour({
      student,
      term,
      course,
      courseCategory,
    });

    if (!Number.isFinite(costPerHour) || costPerHour < 0) {
      fail(503, "INVALID_EXTRA_HOURS_PRICE", "No valid extra-hours price is available.");
    }

    requestedCourses.push({
      courseId: course._id,
      requestedHours,
      courseCategory,
      costPerHour,
      calculatedCost: requestedHours * costPerHour,
    });
  }

  return {
    requestedCourses,
    requestedHours: requestedCourses.reduce(
      (sum, course) => sum + course.requestedHours,
      0,
    ),
    eligibilitySnapshot: {
      eligible: true,
      checks: {
        source: "BACHELOR_PROJECT",
        bachelorProjectEligible: true,
        termSeason: term.season,
        additionalCourseCount: courses.length,
        selectedOfferingIds: ids,
      },
    },
  };
}

/**
 * Call only after the related Bachelor Project assignment
 * has been successfully validated.
 */
export async function createBachelorProjectExtraHoursRequest({
  studentId,
  termId,
  requestedByUserId,
  prepared,
  session,
}) {
  if (!prepared) return null;

  const [request] = await ExtraHoursRequest.create(
    [
      {
        studentId,
        academicTermId: termId,
        requestedByUserId,
        ...prepared,
        requestStatus: "SUBMITTED",
        coordinatorDecision: "PENDING",
        settlementStatus: "NOT_STARTED",
        settlementOption: null,
        statusHistory: [
          {
            eventType: "REQUEST_STATUS",
            value: "SUBMITTED",
            changedByUserId: requestedByUserId,
            changedAt: new Date(),
            note: "Bachelor Project additional courses submitted for approval.",
          },
        ],
      },
    ],
    { session },
  );

  await notifyCoordinatorAction({ type: 'EXTRA_HOURS_SUBMITTED', message: 'A Bachelor Project extra-hours request requires your review.',
    entityType: 'ExtraHoursRequest', entityId: request._id, eventKey: `extra-hours:${request._id}:submitted`, session });
  return request;
}
