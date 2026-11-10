import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';

const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, code });
};
const id = (value) => String(value);

// Requirement 72. Releasing reserved seats and deleting the assignment are
// part of the same MongoDB transaction: either both commit or neither does.
export async function removeNonMandatoryCourseFromDraft({ studentId, termId, offeringId, actor, userId }) {
  const session = await mongoose.startSession();
  try {
    let output;
    await session.withTransaction(async () => {
      if (!['advisor', 'coordinator'].includes(actor)) {
        fail(403, 'FORBIDDEN', 'Advisor or Coordinator access is required.');
      }
      const student = await Student.findById(studentId)
        .select('_id studentType assignedAdvisorId').session(session).lean();
      if (!student || student.studentType !== 'ADVISING') {
        fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
      }
      // Match the existing Req71 / Req76 policy until the team decides otherwise.
      if (actor === 'advisor' && id(student.assignedAdvisorId) !== id(userId)) {
        fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may edit this draft.');
      }
      const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' })
        .session(session).lean();
      if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft first.');
      if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Only a DRAFT can be edited.');
      const matching = schedule.courseAssignments.filter(item => id(item.courseOfferingId) === offeringId);
      if (!matching.length) fail(404, 'COURSE_NOT_IN_DRAFT', 'The course is not in this draft.');
      if (matching.length !== 1) fail(409, 'INVALID_DRAFT_REFERENCE', 'The draft contains duplicate course assignments.');
      const assignment = matching[0];
      if (assignment.selectionType !== 'NON_MANDATORY') {
        fail(409, 'MANDATORY_COURSE', 'Only non-mandatory courses can be removed using this action.');
      }
      const slotIds = (assignment.assignedSlotIds ?? []).map(id);
      if (new Set(slotIds).size !== slotIds.length) {
        fail(409, 'INVALID_DRAFT_REFERENCE', 'The course contains duplicate slot assignments.');
      }
      if (slotIds.length) {
        const offering = await CourseOffering.findOne({ _id: offeringId, academicTermId: termId })
          .session(session).lean();
        if (!offering) fail(409, 'INVALID_DRAFT_REFERENCE', 'The assigned offering no longer exists.');
        const slots = slotIds.map(slotId => offering.slots.find(slot => id(slot._id) === slotId));
        if (slots.some(slot => !slot)) fail(409, 'INVALID_DRAFT_REFERENCE', 'An assigned slot no longer exists.');
        if (slots.some(slot => !Number.isInteger(slot.assignedStudentCount) || slot.assignedStudentCount <= 0 ||
          !Number.isInteger(slot.maximumCapacity) || slot.maximumCapacity < slot.assignedStudentCount)) {
          fail(409, 'INCONSISTENT_CAPACITY', 'Assigned slot capacity counts are inconsistent.');
        }
        const changes = Object.fromEntries(slots.map((slot, index) => [`slots.$[seat${index}].assignedStudentCount`, -1]));
        const release = await CourseOffering.updateOne(
          { _id: offering._id, academicTermId: termId, slots: offering.slots },
          { $inc: changes },
          { session, runValidators: true, arrayFilters: slots.map((slot, index) => ({ [`seat${index}._id`]: slot._id })) },
        );
        if (release.matchedCount !== 1) {
          fail(409, 'CAPACITY_CHANGED', 'Slot reservations changed. Reload and try again.');
        }
      }
      const remove = await Schedule.updateOne(
        { _id: schedule._id, studentId, academicTermId: termId, state: 'DRAFT',
          scheduleType: 'ADVISING', updatedAt: schedule.updatedAt,
          courseAssignments: schedule.courseAssignments },
        { $pull: { courseAssignments: { courseOfferingId: assignment.courseOfferingId } } },
        { session, runValidators: true },
      );
      if (remove.modifiedCount !== 1) {
        fail(409, 'SCHEDULE_CHANGED', 'The draft changed. Reload and try again.');
      }
      output = { scheduleId: id(schedule._id), courseOfferingId: offeringId, releasedSlotCount: slotIds.length };
    });
    return output;
  } finally {
    await session.endSession();
  }
}
