import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { assertCanUnpublish } from "./courseOfferingPublicationPolicy.js";
import { publishCourseOffering } from './courseOfferingPublishService.js';

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
) {
  if (isPublished) return publishCourseOffering(offeringId);
  const courseOffering = await CourseOffering.findById(offeringId);

  if (!courseOffering) {
    return null;
  }

  // No unpublication check is needed if already unpublished.
  if (!courseOffering.isPublished) {
    return courseOffering;
  }

  // Use the same reference checks as courseOfferingsService.js.
  const reference = {
    "courseAssignments.courseOfferingId": courseOffering._id,
  };

  const [referencedSchedule, publishedTemplate] = await Promise.all([
    Schedule.exists(reference),
    StandardScheduleTemplate.exists({
      ...reference,
      publicationStatus: "PUBLISHED",
    }),
  ]);

  // Same shared policy as the other service.
  assertCanUnpublish({
    referencedSchedule: Boolean(referencedSchedule),
    publishedTemplate: Boolean(publishedTemplate),
  });

  courseOffering.isPublished = false;
  await courseOffering.save();

  return courseOffering;
}
export async function listCourseOfferingsByTerm(
  termId,
  page = 1,
  pageSize = 20,
) {
  const skip = (page - 1) * pageSize;

  const [offerings, total] = await Promise.all([
    CourseOffering.find({
      academicTermId: termId,
    })
      .populate("courseId", "courseCode name creditHours")
      .sort({ _id: 1 })
      .skip(skip)
      .limit(pageSize),

    CourseOffering.countDocuments({
      academicTermId: termId,
    }),
  ]);

  return {
    offerings,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}
