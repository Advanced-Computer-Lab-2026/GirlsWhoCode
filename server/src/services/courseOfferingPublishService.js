import { Course } from '../models/Course.js';
import { Instructor } from '../models/Instructor.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { assertPublicationTimetable } from './courseOfferingTimetablePolicy.js';

export async function publishCourseOffering(offeringId, { beforeMutation } = {}) {
  const current = await CourseOffering.findById(offeringId).lean();
  if (!current) return null;
  const all = await CourseOffering.find({ academicTermId: current.academicTermId }).lean();
  await assertPublicationTimetable(current, all, { courses: ids => Course.find({ _id: { $in: ids } }).select('_id courseCode name').lean(),
    instructors: ids => Instructor.find({ _id: { $in: ids } }).select('_id fullName').lean() });
  if (beforeMutation) await beforeMutation(current);
  const saved = await CourseOffering.findOneAndUpdate({ _id: current._id,
    academicTermId: current.academicTermId, slots: current.slots,
    isPublished: current.isPublished, updatedAt: current.updatedAt },
  { $set: { isPublished: true } }, { new: true, runValidators: true });
  if (!saved) throw Object.assign(new Error('The offering changed during publication. Reload and try again.'), { status: 409, code: 'OFFERING_CHANGED' });
  return saved;
}
