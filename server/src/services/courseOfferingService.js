import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { assertCanUnpublish } from "./courseOfferingPublicationPolicy.js";
import { publishCourseOffering } from './courseOfferingPublishService.js';

export async function assertOfferingCanBeUnpublished(courseOffering) {
  const reference = {
    "courseAssignments.courseOfferingId": courseOffering._id,
  };
  const [referencedSchedule, publishedTemplate] = await Promise.all([
    Schedule.exists(reference),
    StandardScheduleTemplate.exists({ ...reference, publicationStatus: "PUBLISHED" }),
  ]);
  assertCanUnpublish({
    referencedSchedule: Boolean(referencedSchedule),
    publishedTemplate: Boolean(publishedTemplate),
  });
}

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
  { beforeMutation } = {},
) {
  if (isPublished) return publishCourseOffering(offeringId, { beforeMutation });
  const courseOffering = await CourseOffering.findById(offeringId);
  if (!courseOffering) return null;

  if (beforeMutation) await beforeMutation(courseOffering.toObject());
  if (!courseOffering.isPublished) return courseOffering;
  await assertOfferingCanBeUnpublished(courseOffering);

  // Mochi uses a compare-and-set guard against changes to this offering.
  // Existing manual controllers retain their current save path.
  if (beforeMutation) {
    const saved = await CourseOffering.findOneAndUpdate({
      _id: courseOffering._id,
      academicTermId: courseOffering.academicTermId,
      updatedAt: courseOffering.updatedAt,
      isPublished: true,
      slots: courseOffering.toObject().slots,
    }, { $set: { isPublished: false } }, { new: true, runValidators: true });
    if (!saved) throw Object.assign(new Error('The offering changed during publication.'), { status: 409, code: 'OFFERING_CHANGED' });
    return saved;
  }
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
