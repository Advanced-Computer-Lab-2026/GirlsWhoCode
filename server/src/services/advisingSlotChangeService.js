import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { assertOfferingTimetable } from './courseOfferingTimetablePolicy.js';

const id = value => String(value);
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const overlaps = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
const validSlot = slot => ['LECTURE', 'TUTORIAL', 'LAB'].includes(slot.type) && Number.isInteger(slot.day) && slot.day >= 1 && slot.day <= 7 &&
  Number.isInteger(slot.groupNumber) && slot.groupNumber >= 1 && /^\d{2}:\d{2}$/.test(slot.startTime) && /^\d{2}:\d{2}$/.test(slot.endTime) &&
  slot.startTime < slot.endTime && Number.isInteger(slot.assignedStudentCount) && Number.isInteger(slot.maximumCapacity) &&
  slot.assignedStudentCount >= 0 && slot.maximumCapacity >= slot.assignedStudentCount;

// Requirement 77: replace one *complete* lecture/tutorial/lab group atomically.
export async function changeAdvisingDraftSlotGroup({ studentId, termId, offeringId, componentType, newSlotIds, expectedUpdatedAt, actor, userId }) {
  if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Staff access required.');
  const session = await mongoose.startSession();
  try {
    let output;
    await session.withTransaction(async () => {
      const student = await Student.findById(studentId).select('_id studentType assignedAdvisorId').session(session).lean();
      if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
      if (actor === 'advisor' && id(student.assignedAdvisorId) !== id(userId)) fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the assigned Advisor may change slots.');
      if (!await AcademicTerm.exists({ _id: termId }).session(session)) fail(404, 'ACADEMIC_TERM_NOT_FOUND', 'Academic term not found.');
      const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' }).session(session).lean();
      if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft first.');
      if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Only a DRAFT may be changed.');
      if (new Date(schedule.updatedAt).toISOString() !== expectedUpdatedAt) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. Reload before changing slots.');
      const assignments = schedule.courseAssignments.filter(a => id(a.courseOfferingId) === offeringId);
      if (assignments.length !== 1) fail(409, 'COURSE_NOT_IN_DRAFT', 'This course is not uniquely selected in the draft.');
      const assignment = assignments[0];
      const offering = await CourseOffering.findOne({ _id: offeringId, academicTermId: termId }).session(session).lean();
      if (!offering) fail(409, 'INVALID_DRAFT_REFERENCE', 'The course offering no longer exists.');
      if (!offering.isPublished) fail(409, 'OFFERING_UNPUBLISHED', 'Unpublished offerings cannot receive slot changes.');
      const termOfferings = await CourseOffering.find({ academicTermId: termId }).session(session).lean();
      assertOfferingTimetable(offering, termOfferings);
      const oldIds = assignment.assignedSlotIds.map(id);
      const slotsById = new Map(offering.slots.map(s => [id(s._id), s]));
      if (oldIds.some(slotId => !slotsById.has(slotId))) fail(409, 'INVALID_DRAFT_REFERENCE', 'One or more previously saved slots no longer exist.');
      const oldComponent = oldIds.map(s => slotsById.get(s)).filter(s => s.type === componentType);
      if (!oldComponent.length) fail(409, 'COMPONENT_NOT_ASSIGNED', 'Assign this component first using Requirement 76.');
      const oldGroups = new Set(oldComponent.map(s => s.groupNumber));
      if (oldGroups.size !== 1) fail(409, 'INVALID_DRAFT_REFERENCE', 'The currently assigned component has multiple groups.');
      const oldGroupNumber = oldComponent[0].groupNumber;
      const allOldMeetings = offering.slots.filter(s => s.type === componentType && s.groupNumber === oldGroupNumber);
      if (oldComponent.length !== allOldMeetings.length || allOldMeetings.some(s => !oldIds.includes(id(s._id)))) fail(409, 'INVALID_DRAFT_REFERENCE', 'Current group is incomplete.');
      if (new Set(newSlotIds).size !== newSlotIds.length) fail(400, 'DUPLICATE_SLOT', 'Do not repeat slot IDs.');
      const incoming = newSlotIds.map(slotId => slotsById.get(slotId));
      if (!incoming.length || incoming.some(s => !s || s.type !== componentType)) fail(400, 'INVALID_SLOT', 'Select slots from the same component and offering.');
      const targetGroups = new Set(incoming.map(s => s.groupNumber));
      if (targetGroups.size !== 1) fail(409, 'DUPLICATE_COMPONENT', 'Select exactly one target group.');
      const newGroupNumber = incoming[0].groupNumber;
      if (newGroupNumber === oldGroupNumber) fail(409, 'SAME_GROUP', 'Choose a different group.');
      const allNewMeetings = offering.slots.filter(s => s.type === componentType && s.groupNumber === newGroupNumber);
      if (incoming.length !== allNewMeetings.length || allNewMeetings.some(s => !newSlotIds.includes(id(s._id)))) fail(409, 'INCOMPLETE_GROUP', 'Choose every meeting of the target group.');
      const retained = oldIds.filter(slotId => slotsById.get(slotId).type !== componentType);
      const oldSlots = oldComponent;
      if ([...oldSlots, ...incoming].some(s => !validSlot(s))) fail(409, 'INCONSISTENT_CAPACITY', 'A source or target slot has invalid data or capacity.');
      if (oldSlots.some(s => s.assignedStudentCount < 1)) fail(409, 'INCONSISTENT_CAPACITY', 'The old group has no reserved seat to release.');
      if (incoming.some(s => s.assignedStudentCount >= s.maximumCapacity)) fail(409, 'SLOT_FULL', 'The selected group has no remaining seats.');
      const otherSlots = [];
      for (const other of schedule.courseAssignments) {
        const otherOffering = id(other.courseOfferingId) === offeringId
          ? offering
          : await CourseOffering.findOne({ _id: other.courseOfferingId, academicTermId: termId }).session(session).lean();
        if (!otherOffering) fail(409, 'INVALID_DRAFT_REFERENCE', 'Another draft offering no longer exists.');
        for (const slotId of other.assignedSlotIds) {
          if (id(other.courseOfferingId) === offeringId && oldComponent.some(s => id(s._id) === id(slotId))) continue;
          const slot = otherOffering.slots.find(s => id(s._id) === id(slotId));
          if (!slot) fail(409, 'INVALID_DRAFT_REFERENCE', 'Another assigned slot no longer exists.');
          otherSlots.push(slot);
        }
      }
      for (let index = 0; index < incoming.length; index++) {
        if ([...otherSlots, ...incoming.slice(0, index)].some(s => overlaps(s, incoming[index]))) fail(409, 'TIMETABLE_CONFLICT', 'The new group conflicts with another class.');
      }
      const increments = {};
      const arrayFilters = [];
      [...oldSlots.map(s => ({ slot: s, delta: -1 })), ...incoming.map(s => ({ slot: s, delta: 1 }))]
        .forEach(({ slot, delta }, index) => {
          increments[`slots.$[seat${index}].assignedStudentCount`] = delta;
          arrayFilters.push({ [`seat${index}._id`]: slot._id });
        });
      const capacityUpdate = await CourseOffering.updateOne({ _id: offering._id, academicTermId: termId, isPublished: true, slots: offering.slots },
        { $inc: increments }, { session, runValidators: true, arrayFilters });
      if (capacityUpdate.matchedCount !== 1 || capacityUpdate.modifiedCount !== 1) fail(409, 'CAPACITY_CHANGED', 'Group capacity changed. Reload and try again.');
      const assignedSlotIds = [...retained, ...newSlotIds];
      const scheduleUpdate = await Schedule.updateOne({ _id: schedule._id, state: 'DRAFT', scheduleType: 'ADVISING', updatedAt: schedule.updatedAt,
        courseAssignments: schedule.courseAssignments }, { $set: { 'courseAssignments.$[course].assignedSlotIds': assignedSlotIds } },
      { session, runValidators: true, arrayFilters: [{ 'course.courseOfferingId': assignment.courseOfferingId }] });
      if (scheduleUpdate.matchedCount !== 1 || scheduleUpdate.modifiedCount !== 1) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. The capacity change was rolled back.');
      output = { scheduleId: id(schedule._id), courseOfferingId: offeringId, componentType, assignedSlotIds };
    });
    return output;
  } finally { await session.endSession(); }
}
