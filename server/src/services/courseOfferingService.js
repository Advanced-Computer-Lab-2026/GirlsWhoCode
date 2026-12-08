import { CourseOffering } from "../models/CourseOffering.js";
import { Schedule } from "../models/Schedule.js";
import { StandardScheduleTemplate } from "../models/StandardScheduleTemplate.js";
import { assertCanUnpublish } from "./courseOfferingPublicationPolicy.js";
import { publishCourseOffering } from './courseOfferingPublishService.js';

export async function assertOfferingCanBeUnpublished(courseOffering, session) {
  const reference = {
    "courseAssignments.courseOfferingId": courseOffering._id,
  };
  const scheduleQuery = Schedule.exists(reference);
  const templateQuery = StandardScheduleTemplate.exists({ ...reference, publicationStatus: "PUBLISHED" });
  const [referencedSchedule, publishedTemplate] = session
    ? [await scheduleQuery.session(session), await templateQuery.session(session)]
    : await Promise.all([scheduleQuery, templateQuery]);
  assertCanUnpublish({
    referencedSchedule: Boolean(referencedSchedule),
    publishedTemplate: Boolean(publishedTemplate),
  });
}

export async function updateCourseOfferingPublication(
  offeringId,
  isPublished,
  { beforeMutation, session } = {},
) {
  if (isPublished) return publishCourseOffering(offeringId, { beforeMutation, session });
  const query = CourseOffering.findById(offeringId);
  const courseOffering = await (session ? query.session(session) : query);
  if (!courseOffering) return null;

  if (beforeMutation) await beforeMutation(courseOffering.toObject());
  if (!courseOffering.isPublished) return courseOffering;
  await assertOfferingCanBeUnpublished(courseOffering, session);

  // Mochi uses a compare-and-set guard against changes to this offering.
  // Existing manual controllers retain their current save path.
  if (beforeMutation) {
    const saved = await CourseOffering.findOneAndUpdate({
      _id: courseOffering._id,
      academicTermId: courseOffering.academicTermId,
      updatedAt: courseOffering.updatedAt,
      isPublished: true,
      slots: courseOffering.toObject().slots,
    }, { $set: { isPublished: false } }, { new: true, runValidators: true, ...(session ? { session } : {}) });
    if (!saved) throw Object.assign(new Error('The offering changed during publication.'), { status: 409, code: 'OFFERING_CHANGED' });
    return saved;
  }
  courseOffering.isPublished = false;
  if (session) await courseOffering.save({ session });
  else await courseOffering.save();
  return courseOffering;
}
export async function listCourseOfferingsByTerm(
  termId,
  page = 1,
  pageSize = 20,
  { isPublished } = {},
) {
  const skip = (page - 1) * pageSize;
  const filter = { academicTermId: termId, ...(typeof isPublished === 'boolean' ? { isPublished } : {}) };

  const [offerings, total] = await Promise.all([
    CourseOffering.find(filter)
      .populate("courseId", "courseCode name creditHours")
      .sort({ _id: 1 })
      .skip(skip)
      .limit(pageSize),

    CourseOffering.countDocuments(filter),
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
