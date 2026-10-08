import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
// TODO: Confirm with Yasmin whether DRAFT schedules also count as
// "active schedules" for Requirement 27.
const PROTECTED_SCHEDULE_STATES = [
  "READY_FOR_STUDENT_REVIEW",
  "PROCESSED",
];

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
) {
  const courseOffering = await CourseOffering.findById(offeringId);

  if (!courseOffering) {
    return null;
  }

  // Publishing does not need the schedule-use check.
  if (isPublished) {
    courseOffering.isPublished = true;
    await courseOffering.save();

    return courseOffering;
  }

  // Before unpublishing, check whether a protected schedule
  // currently uses this course offering.
  const usedBySchedule = await Schedule.exists({
    state: { $in: PROTECTED_SCHEDULE_STATES },
    "courseAssignments.courseOfferingId": courseOffering._id,
  });

  if (usedBySchedule) {
    const error = new Error(
      "Course offering cannot be unpublished because it is used by an active or processed schedule.",
    );

    error.code = "COURSE_OFFERING_IN_USE";

    throw error;
  }

  courseOffering.isPublished = false;
  await courseOffering.save();

  return courseOffering;
}