import { offeringConflicts, assertOfferingTimetable } from './courseOfferingTimetablePolicy.js';
import { validateSlotGroups } from './advisingSlotGroupPolicy.js';
import mongoose from 'mongoose';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { serializeAvailableSlots } from './advisingAvailableSlotsPolicy.js';

export const assignmentError = (status, code, message) => Object.assign(new Error(message), { status, code });
const fail = (status, code, message) => { throw assignmentError(status, code, message); };
const id = value => String(value);
export const slotsOverlap = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;

function storeFor(session) {
  return {
    student: studentId => Student.findById(studentId).select('_id studentNumber studentType assignedAdvisorId userId').populate('userId', 'fullName').session(session).lean(),
    term: termId => AcademicTerm.findById(termId).select('_id academicYear season').session(session).lean(),
    schedule: (studentId, termId) => Schedule.findOne({ studentId, academicTermId: termId }).session(session).lean(),
    offering: (offeringId, termId) => CourseOffering.findOne({ _id: offeringId, academicTermId: termId }).session(session).lean(),
    termOfferings: termId => CourseOffering.find({ academicTermId: termId }).session(session).lean(),
    course: courseId => Course.findById(courseId).select('_id courseCode name').session(session).lean(),
    reserve: async (offering, slots) => {
      const increments = Object.fromEntries(slots.map((slot, index) => [`slots.$[seat${index}].assignedStudentCount`, 1]));
      const result = await CourseOffering.updateOne({ _id: offering._id, academicTermId: offering.academicTermId,
        isPublished: true, slots: offering.slots }, { $inc: increments }, {
        session, runValidators: true, arrayFilters: slots.map((slot, index) => ({ [`seat${index}._id`]: slot._id })),
      });
      return result.matchedCount === 1;
    },
    assign: async (schedule, offeringId, slotIds) => {
      const result = await Schedule.updateOne({ _id: schedule._id, studentId: schedule.studentId,
        academicTermId: schedule.academicTermId, state: 'DRAFT', scheduleType: 'ADVISING',
        updatedAt: schedule.updatedAt, courseAssignments: schedule.courseAssignments }, {
        $set: { 'courseAssignments.$[course].assignedSlotIds': slotIds },
      }, { session, runValidators: true, arrayFilters: [{ 'course.courseOfferingId': offeringId }] });
      return result.matchedCount === 1;
    },
  };
}
async function transaction(operation) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await operation(storeFor(session)); });
    return result;
  } finally { await session.endSession(); }
}

async function context(store, { actor, userId, studentId, termId }) {
  if (!['advisor', 'coordinator'].includes(actor)) fail(403, 'FORBIDDEN', 'Advisor or Coordinator access is required.');
  const student = await store.student(studentId);
  if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'Advising student not found.');
  if (actor === 'advisor' && id(student.assignedAdvisorId) !== id(userId)) fail(403, 'ASSIGNED_ADVISOR_REQUIRED', 'Only the currently assigned Advisor may assign this student’s slots.');
  const term = await store.term(termId);
  if (!term) fail(404, 'ACADEMIC_TERM_NOT_FOUND', 'Academic term not found.');
  const schedule = await store.schedule(studentId, termId);
  if (!schedule || schedule.scheduleType !== 'ADVISING') fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft for this term first.');
  if (schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Only an advising DRAFT can receive initial slot assignments.');
  const offerings = new Map();
  for (const assignment of schedule.courseAssignments) {
    const offeringId = id(assignment.courseOfferingId);
    if (offerings.has(offeringId)) fail(409, 'INVALID_DRAFT_REFERENCE', 'The draft contains a duplicate course assignment.');
    const offering = await store.offering(offeringId, termId);
    if (!offering) fail(409, 'INVALID_DRAFT_REFERENCE', 'A draft course offering no longer exists in this term.');
    offerings.set(offeringId, offering);
  }
  const existingSlots = [];
  for (const assignment of schedule.courseAssignments) {
    const offering = offerings.get(id(assignment.courseOfferingId));
    for (const slotId of assignment.assignedSlotIds) {
      const slot = offering.slots.find(candidate => id(candidate._id) === id(slotId));
      if (!slot) fail(409, 'INVALID_DRAFT_REFERENCE', 'A saved slot reference is no longer valid.');
      existingSlots.push(slot);
    }
  }
  return { student, term, schedule, offerings, existingSlots };
}

export function createAdvisingSlotAssignmentService({ runTransaction = transaction,
  readStore = () => storeFor(null) } = {}) {
  return {
    async options(input) {
      const store = readStore();
      const { student, term, schedule, offerings, existingSlots } = await context(store, input);
      const termOfferings = await store.termOfferings(input.termId);
      const courses = [];
      for (const assignment of schedule.courseAssignments) {
        const offering = offerings.get(id(assignment.courseOfferingId));
        const course = await store.course(offering.courseId);
        if (!course) fail(409, 'INVALID_DRAFT_REFERENCE', 'A catalogue course no longer exists.');
        let slots;
        try { slots = serializeAvailableSlots(offering.slots); }
        catch { fail(409, 'INCONSISTENT_CAPACITY', 'An offering has inconsistent capacity data.'); }
        courses.push({ courseOfferingId: id(offering._id), courseCode: course.courseCode, name: course.name,
          isPublished: offering.isPublished, timetableWarnings: offeringConflicts(offering, termOfferings), assignedSlotIds: assignment.assignedSlotIds.map(id),
          slots: slots.map(slot => ({ ...slot, conflicts: existingSlots.some(existing => id(existing._id) !== slot.slotId && slotsOverlap(existing, slot)) })) });
      }
      return { student: { studentId: id(student._id), studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null }, termId: input.termId, academicTerm: { academicYear: term.academicYear, season: term.season },
        scheduleId: id(schedule._id), updatedAt: new Date(schedule.updatedAt).toISOString(), courses };
    },
    async assign(input) {
      return runTransaction(async store => {
        const { schedule, offerings, existingSlots } = await context(store, input);
        if (new Date(schedule.updatedAt).toISOString() !== input.expectedUpdatedAt) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. Reload before assigning slots.');
        const assignment = schedule.courseAssignments.find(item => id(item.courseOfferingId) === input.offeringId);
        if (!assignment) fail(409, 'COURSE_NOT_IN_DRAFT', 'Add the course through Requirement 63 or 71 before assigning slots.');
        const offering = offerings.get(input.offeringId);
        if (!offering.isPublished) fail(409, 'OFFERING_UNPUBLISHED', 'Only a published offering can receive student assignments.');
        assertOfferingTimetable(offering, await store.termOfferings(input.termId));
        if (new Set(input.slotIds).size !== input.slotIds.length) fail(400, 'DUPLICATE_SLOT', 'Select each slot only once.');
        const oldIds = assignment.assignedSlotIds.map(id);
        if (input.slotIds.some(slotId => oldIds.includes(slotId))) fail(409, 'SLOT_ALREADY_ASSIGNED', 'Initial assignment accepts new slots only; existing assignments are preserved.');
        const added = input.slotIds.map(slotId => offering.slots.find(slot => id(slot._id) === slotId));
        if (added.some(slot => !slot)) fail(400, 'INVALID_SLOT', 'Each slot must belong to the selected offering.');
        const existingTypes = new Set(offering.slots.filter(slot => oldIds.includes(id(slot._id))).map(slot => slot.type));
        if (added.some(slot => existingTypes.has(slot.type))) fail(409, 'COMPONENT_ALREADY_ASSIGNED', 'This component already has an assigned group. Req76 only adds missing components; use the separate replacement/removal workflow to change existing assignments.');
        validateSlotGroups(offering.slots, [...oldIds, ...input.slotIds]);
        for (const slot of added) {
          if (!['LECTURE', 'TUTORIAL', 'LAB'].includes(slot.type) || !Number.isInteger(slot.day) || slot.day < 1 || slot.day > 7 ||
              !Number.isInteger(slot.groupNumber) || slot.groupNumber < 1 || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.startTime) ||
              !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.endTime) || slot.startTime >= slot.endTime) fail(409, 'INVALID_SLOT_DATA', 'A slot has invalid type or time data.');
          if (!Number.isInteger(slot.assignedStudentCount) || !Number.isInteger(slot.maximumCapacity) || slot.assignedStudentCount < 0 || slot.maximumCapacity < slot.assignedStudentCount) fail(409, 'INCONSISTENT_CAPACITY', 'A slot has inconsistent capacity data.');
          if (slot.assignedStudentCount >= slot.maximumCapacity) fail(409, 'SLOT_FULL', 'A selected slot has no remaining seats.');
        }
        for (let index = 0; index < added.length; index++) {
          if ([...existingSlots, ...added.slice(0, index)].some(slot => slotsOverlap(slot, added[index]))) fail(409, 'TIMETABLE_CONFLICT', 'A selected slot overlaps another assigned or selected slot.');
        }
        // Only additions: no decrement, replacement, readiness transition or version increment.
        if (!await store.reserve(offering, added)) fail(409, 'CAPACITY_CHANGED', 'The offering or its capacity changed. Reload and try again.');
        const assignedSlotIds = [...oldIds, ...input.slotIds];
        if (!await store.assign(schedule, input.offeringId, assignedSlotIds)) fail(409, 'SCHEDULE_CHANGED', 'The draft changed. No seats were reserved.');
        return { scheduleId: id(schedule._id), termId: input.termId, courseOfferingId: input.offeringId, assignedSlotIds };
      });
    },
  };
}
