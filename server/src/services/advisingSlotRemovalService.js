import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';

const id = value => String(value);
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

// Requirement 78: remove an entire assigned component group, not the course.
export async function removeAdvisingDraftSlotGroup({ studentId, termId, offeringId, componentType, expectedUpdatedAt, actor, userId }) {
  if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Staff access required.');
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const student = await Student.findById(studentId).select('_id studentType assignedAdvisorId').session(session).lean();
      if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
      if (actor === 'advisor' && id(student.assignedAdvisorId) !== id(userId)) fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may remove slots.');
      if (!await AcademicTerm.exists({ _id: termId }).session(session)) fail(404, 'ACADEMIC_TERM_NOT_FOUND', 'Academic term not found.');
      const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' }).session(session).lean();
      if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft first.');
      if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Only a DRAFT can be edited.');
      if (new Date(schedule.updatedAt).toISOString() !== expectedUpdatedAt) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. Reload before removing slots.');
      const assignments = schedule.courseAssignments.filter(item => id(item.courseOfferingId) === offeringId);
      if (assignments.length !== 1) fail(409, 'COURSE_NOT_IN_DRAFT', 'The course is not uniquely selected in this draft.');
      const assignment = assignments[0];
      const offering = await CourseOffering.findOne({ _id: offeringId, academicTermId: termId }).session(session).lean();
      if (!offering) fail(409, 'INVALID_DRAFT_REFERENCE', 'Course offering no longer exists.');
      const slotById = new Map(offering.slots.map(slot => [id(slot._id), slot]));
      const savedIds = assignment.assignedSlotIds.map(id);
      if (new Set(savedIds).size !== savedIds.length || savedIds.some(slotId => !slotById.has(slotId))) {
        fail(409, 'INVALID_DRAFT_REFERENCE', 'Saved slot references are inconsistent.');
      }
      const componentSlots = savedIds.map(slotId => slotById.get(slotId)).filter(slot => slot.type === componentType);
      if (!componentSlots.length) fail(409, 'COMPONENT_NOT_ASSIGNED', 'There is no assigned group for this component.');
      const groups = new Set(componentSlots.map(slot => slot.groupNumber));
      if (groups.size !== 1) fail(409, 'INVALID_DRAFT_REFERENCE', 'The component has multiple assigned groups.');
      const groupNumber = componentSlots[0].groupNumber;
      const completeGroup = offering.slots.filter(slot => slot.type === componentType && slot.groupNumber === groupNumber);
      if (componentSlots.length !== completeGroup.length || completeGroup.some(slot => !savedIds.includes(id(slot._id)))) {
        fail(409, 'INVALID_DRAFT_REFERENCE', 'The saved component group is incomplete.');
      }
      for (const slot of componentSlots) {
        if (!Number.isInteger(slot.assignedStudentCount) || slot.assignedStudentCount < 1 ||
            !Number.isInteger(slot.maximumCapacity) || slot.maximumCapacity < slot.assignedStudentCount) {
          fail(409, 'INCONSISTENT_CAPACITY', 'The assigned group has invalid reserved seat counts.');
        }
      }
      const retainedIds = savedIds.filter(slotId => slotById.get(slotId).type !== componentType);
      const increments = {};
      const arrayFilters = [];
      componentSlots.forEach((slot, index) => {
        increments[`slots.$[seat${index}].assignedStudentCount`] = -1;
        arrayFilters.push({ [`seat${index}._id`]: slot._id });
      });
      const capacityUpdate = await CourseOffering.updateOne(
        { _id: offering._id, academicTermId: termId, slots: offering.slots },
        { $inc: increments }, { session, runValidators: true, arrayFilters },
      );
      if (capacityUpdate.matchedCount !== 1 || capacityUpdate.modifiedCount !== 1) {
        fail(409, 'CAPACITY_CHANGED', 'Group capacity changed. Reload and try again.');
      }
      const update = await Schedule.updateOne(
        { _id: schedule._id, state: 'DRAFT', scheduleType: 'ADVISING', updatedAt: schedule.updatedAt,
          courseAssignments: schedule.courseAssignments },
        { $set: { 'courseAssignments.$[course].assignedSlotIds': retainedIds } },
        { session, runValidators: true, arrayFilters: [{ 'course.courseOfferingId': assignment.courseOfferingId }] },
      );
      if (update.matchedCount !== 1 || update.modifiedCount !== 1) {
        fail(409, 'SCHEDULE_CHANGED', 'The draft changed. The seat release was rolled back.');
      }
      result = { scheduleId: id(schedule._id), courseOfferingId: offeringId, componentType,
        removedSlotIds: componentSlots.map(slot => id(slot._id)), assignedSlotIds: retainedIds };
    });
    return result;
  } finally {
    await session.endSession();
  }
}
