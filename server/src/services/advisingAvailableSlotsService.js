import { CourseOffering } from '../models/CourseOffering.js';
import { getAdvisingEligibleCourses } from './advisingEligibleCoursesService.js';
import { serializeAvailableSlots } from './advisingAvailableSlotsPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export async function getAdvisingAvailableSlots({ studentId, termId, offeringId }) {
  // Reuse Requirement 70's server-side eligibility and open-draft validation.
  // Never assume that an arbitrary offering ID passed by the browser is eligible.
  const { courses } = await getAdvisingEligibleCourses({ studentId, termId });
  const selectedCourse = courses.find(course => course.courseOfferingId === offeringId);
  if (!selectedCourse) {
    fail(404, 'ELIGIBLE_OFFERING_NOT_FOUND', 'The selected course is not an eligible course for this student and term.');
  }

  const offering = await CourseOffering.findOne({
    _id: offeringId, academicTermId: termId, isPublished: true,
  }).select('_id slots').lean();
  if (!offering) fail(404, 'OFFERING_NOT_FOUND', 'The course offering is not available in this term.');

  let slots;
  try {
    slots = serializeAvailableSlots(offering.slots);
  } catch {
    fail(409, 'INCONSISTENT_CAPACITY', 'One or more slots have inconsistent capacity data.');
  }
  return {
    studentId, termId, courseOfferingId: offeringId,
    courseCode: selectedCourse.courseCode, courseName: selectedCourse.name,
    slots,
  };
}
