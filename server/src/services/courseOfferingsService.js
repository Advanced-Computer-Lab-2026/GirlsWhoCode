import { CalendarIntegration } from '../models/CalendarIntegration.js';
import { StudentSchedulingPreference } from '../models/StudentSchedulingPreferences.js';
import { GraduationPlan } from '../models/graduationPlan.js';
import { Schedule } from '../models/Schedule.js';
import { StandardScheduleTemplate } from '../models/StandardScheduleTemplate.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { courseOfferingCreateSchema } from '../validators/courseOfferingCreateSchema.js';
import { assertCanUnpublish } from './courseOfferingPublicationPolicy.js';
import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Instructor } from '../models/Instructor.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { assertPublicationTimetable } from './courseOfferingTimetablePolicy.js';

export class CourseOfferingError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

// Only canonical Instructor records are selectable; instructors are not user accounts.
export async function listOfferingInstructors({ page, pageSize }, model = Instructor) {
  const [records, total] = await Promise.all([
    model.find({}).select('_id fullName').sort({ fullName: 1, _id: 1 })
      .skip((page - 1) * pageSize).limit(pageSize).lean(),
    model.countDocuments({}),
  ]);
  return { data: records.map(({ _id, fullName }) => ({ _id: String(_id), fullName })),
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

const id = (value) => String(value).toLowerCase();

export function serializeCourseOffering(document) {
  const value = document.toObject ? document.toObject() : document;
  return {
    _id: String(value._id),
    courseId: String(value.courseId),
    academicTermId: String(value.academicTermId),
    eligibleGroups: value.eligibleGroups.map(({ major, semester }) => ({ major, semester })),
    isPublished: value.isPublished,
    slots: value.slots.map((slot) => ({
      _id: String(slot._id), type: slot.type, groupNumber: slot.groupNumber,
      instructorIds: slot.instructorIds.map(String), day: slot.day,
      startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
      maximumCapacity: slot.maximumCapacity, assignedStudentCount: slot.assignedStudentCount,
      remainingCapacity: slot.maximumCapacity - slot.assignedStudentCount,
    })),
    createdAt: new Date(value.createdAt).toISOString(),
    updatedAt: new Date(value.updatedAt).toISOString(),
  };
}

function checkConflict(left, right, field) {
  if (left.day !== right.day || left.startTime >= right.endTime || right.startTime >= left.endTime) return;
  if (left.room === right.room) {
    throw new CourseOfferingError(409, 'ROOM_CONFLICT', 'The room is already booked during this time.', [{ field: `${field}.room`, message: 'Overlapping room booking.' }]);
  }
  const instructors = new Set(right.instructorIds.map(id));
  if (left.instructorIds.some((value) => instructors.has(id(value)))) {
    throw new CourseOfferingError(409, 'INSTRUCTOR_CONFLICT', 'An instructor is already booked during this time.', [{ field: `${field}.instructorIds`, message: 'Overlapping instructor booking.' }]);
  }
}

const repository = {
  courseExists: (courseId) => Course.exists({ _id: courseId }),
  termExists: (termId) => AcademicTerm.exists({ _id: termId }),
  instructors: (ids) => Instructor.find({ _id: { $in: ids } }).select('_id').lean(),
  offerings: (termId) => CourseOffering.find({ academicTermId: termId }).lean(),
  create: (value) => CourseOffering.create(value),
  publicationReferences: async (offeringId) => {
    const reference = { 'courseAssignments.courseOfferingId': offeringId };
    const [referencedSchedule, publishedTemplate] = await Promise.all([
      Schedule.exists(reference),
      StandardScheduleTemplate.exists({ ...reference, publicationStatus: 'PUBLISHED' }),
    ]);
    return { referencedSchedule: !!referencedSchedule, publishedTemplate: !!publishedTemplate };
  },
//slotReferences() currently returns only a boolean indicating whether a reference exists. To check clashes, you need the actual schedules and their other assigned slots.
 assignedSchedulesForSlot: (termId, offeringId, slotId) =>
  Schedule.find({
    academicTermId: termId,
    courseAssignments: {
      $elemMatch: {
        courseOfferingId: offeringId,
        assignedSlotIds: slotId,
      },
    },
  }).lean(),
  slotReferences: async (offeringId, slotId) => {
    const assignment = { courseAssignments: { $elemMatch: { courseOfferingId: offeringId, assignedSlotIds: slotId } } };
    const references = await Promise.all([
      Schedule.exists(assignment), StandardScheduleTemplate.exists(assignment),
      SlotChangeRequest.exists({ courseOfferingId: offeringId, $or: [{ currentSlotId: slotId }, { replacementSlotId: slotId }] }),
    ]);
    return references.some(Boolean);
  },
  deletionReferences: async (offering, slot) => {
    const offeringId = offering._id;
    const assignment = slot
      ? { courseAssignments: { $elemMatch: { courseOfferingId: offeringId, assignedSlotIds: slot._id } } }
      : { 'courseAssignments.courseOfferingId': offeringId };
    const request = { courseOfferingId: offeringId,
      ...(slot ? { $or: [{ currentSlotId: slot._id }, { replacementSlotId: slot._id }] } : {}) };
    const mapping = { eventMappings: { $elemMatch: { courseOfferingId: offeringId,
      ...(slot ? { slotId: slot._id } : {}) } } };
    // Preferences identify group numbers, not component types or slot IDs.
    const groupSurvives = slot && offering.slots.some((other) => id(other._id) !== id(slot._id) && other.groupNumber === slot.groupNumber);
    const results = await Promise.all([
      Schedule.exists(assignment), StandardScheduleTemplate.exists(assignment),
      SlotChangeRequest.exists(request), CalendarIntegration.exists(mapping),
      groupSurvives ? null : StudentSchedulingPreference.exists({ preferredGroups: { $elemMatch: {
        courseOfferingId: offeringId, ...(slot ? { groupNumber: slot.groupNumber } : {}),
      } } }),
      slot ? null : GraduationPlan.exists({ courseAssignments: { $elemMatch: {
        courseId: offering.courseId, targetAcademicTermId: offering.academicTermId, fulfillmentType: 'COURSE',
      } } }),
    ]);
    return ['schedule', 'template', 'slot-change request', 'calendar mapping', 'preferred group', 'graduation plan']
      .filter((_name, index) => !!results[index]);
  },
  remove: async (previous, slotId) => {
    const filter = { _id: previous._id, courseId: previous.courseId, academicTermId: previous.academicTermId,
      slots: previous.slots, eligibleGroups: previous.eligibleGroups,
      isPublished: previous.isPublished, updatedAt: previous.updatedAt };
    // The snapshot includes every count and slot; concurrent changes match nothing.
    if (slotId) return CourseOffering.findOneAndUpdate(filter, { $pull: { slots: { _id: slotId } } },
      { new: true, runValidators: true }).lean();
    return CourseOffering.findOneAndDelete(filter).lean();
  },
  addSlot: async (previous, slot) => {
    const filter = { _id: previous._id, courseId: previous.courseId, academicTermId: previous.academicTermId,
      slots: previous.slots, eligibleGroups: previous.eligibleGroups,
      isPublished: previous.isPublished, updatedAt: previous.updatedAt };
    return CourseOffering.findOneAndUpdate(filter, { $push: { slots: { ...slot, assignedStudentCount: 0 } } },
      { new: true, runValidators: true }).lean();
  },
  update: async (previous, patch, slotId) => {
    // Compare the authoritative snapshot on write: concurrent seat/count or
    // offering changes must never be overwritten by an earlier read.
    const filter = { _id: previous._id, courseId: previous.courseId, academicTermId: previous.academicTermId,
      slots: previous.slots, eligibleGroups: previous.eligibleGroups,
      isPublished: previous.isPublished, updatedAt: previous.updatedAt };
    let fields = patch;
    const options = { new: true, runValidators: true };
    if (slotId) {
      options.arrayFilters = [{ 'target._id': slotId }];
      fields = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`slots.$[target].${key}`, value]));
    }
    const query = CourseOffering.findOneAndUpdate(filter, { $set: fields }, options);
    if (slotId) {
      // The canonical capacity validator reads this.assignedStudentCount.
      // Update validators bind `this` to the Query, not the stored subdocument.
      // Supply only the server-read count as validation context; it is not a
      // database update field. The snapshot filter rechecks this count on write.
      query.assignedStudentCount = previous.slots.find((slot) => id(slot._id) === id(slotId)).assignedStudentCount;
    }
    return query.lean();
  },
  list: async (termId, page, pageSize) => {
    const filter = { academicTermId: termId };
    const [documents, total] = await Promise.all([
      CourseOffering.find(filter).sort({ _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      CourseOffering.countDocuments(filter),
    ]);
    return { documents, total };
  },
  offering: (offeringId, termId) => CourseOffering.findOne({ _id: offeringId, academicTermId: termId }).lean(),
  courses: (ids) => Course.find({ _id: { $in: ids } }).select('_id courseCode name creditHours').lean(),
  term: (termId) => AcademicTerm.findById(termId).select('_id academicYear season').lean(),
  instructorDetails: (ids) => Instructor.find({ _id: { $in: ids } }).select('_id fullName').lean(),
};

export function createCourseOfferingsService(store = repository) {
  // Serialize check-and-create inside this process. The database unique index
  // protects course/term duplicates across processes. Distributed timetable
  // conflict protection needs the team's approved shared locking strategy.
  let pending = Promise.resolve();
  function serializeMutation(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }
  async function update({ termId, offeringId, slotId, patch }) {
    return serializeMutation(async () => {
      const term = await selectedTerm(termId);
      const current = await store.offering(offeringId, termId);
      if (!current) throw new CourseOfferingError(404, 'COURSE_OFFERING_NOT_FOUND', 'Course offering not found in the selected term.');
      if (!await store.courseExists(current.courseId)) throw new CourseOfferingError(404, 'COURSE_NOT_FOUND', 'Catalogue course not found.');
      if (slotId) {
        const existing = current.slots.find((slot) => id(slot._id) === id(slotId));
        if (!existing) throw new CourseOfferingError(404, 'SLOT_NOT_FOUND', 'Slot not found in the selected offering.');
        const merged = { ...existing, ...patch };
        const publicSlot = Object.fromEntries(Object.keys(courseOfferingCreateSchema.shape.slots.element.shape).map((key) => [key, merged[key]]));
        publicSlot.instructorIds = publicSlot.instructorIds.map(String);
        const parsed = courseOfferingCreateSchema.shape.slots.element.safeParse(publicSlot);
        if (!parsed.success) throw new CourseOfferingError(400, 'VALIDATION_ERROR', 'Check the submitted fields.',
          parsed.error.issues.map((issue) => ({ field: ['body', ...issue.path].join('.'), message: issue.message })));
        if (merged.maximumCapacity < existing.assignedStudentCount) throw new CourseOfferingError(409, 'CAPACITY_CONFLICT', 'Maximum capacity cannot be less than the assigned student count.');
        const ids = [...new Set(merged.instructorIds.map(id))];
        const found = new Set((await store.instructors(ids)).map((value) => id(value._id)));
        if (ids.some((value) => !found.has(value))) throw new CourseOfferingError(404, 'INSTRUCTOR_NOT_FOUND', 'One or more instructors do not exist.');
        if (merged.type !== existing.type && (existing.assignedStudentCount > 0 || await store.slotReferences(offeringId, slotId))) {
          throw new CourseOfferingError(409, 'SLOT_IN_USE', 'Changing the type would invalidate existing slot assignments or request references.');
        }
                const offerings = await store.offerings(termId);

        // Existing room and instructor conflict validation.
        for (const offering of offerings) {
          for (const other of offering.slots) {
            if (
              id(offering._id) === id(offeringId) &&
              id(other._id) === id(slotId)
            ) {
              continue;
            }

            checkConflict(merged, other, 'body');
          }
        }

        // New validation: prevent clashes in assigned student schedules.
       const affectedSchedules = await store.assignedSchedulesForSlot(
  termId,
  offeringId,
  slotId
);

        for (const schedule of affectedSchedules) {
          for (const assignment of schedule.courseAssignments ?? []) {
            for (const assignedSlotId of assignment.assignedSlotIds ?? []) {
              // Skip the slot currently being updated.
              if (
                id(assignment.courseOfferingId) === id(offeringId) &&
                id(assignedSlotId) === id(slotId)
              ) {
                continue;
              }

              const assignedOffering = offerings.find(
                (item) =>
                  id(item._id) === id(assignment.courseOfferingId)
              );

              const otherSlot = assignedOffering?.slots.find(
                (slot) => id(slot._id) === id(assignedSlotId)
              );

              if (!otherSlot) {
                throw new CourseOfferingError(
                  409,
                  'INVALID_SCHEDULE_REFERENCE',
                  'An assigned schedule references a slot that could not be found.'
                );
              }

              const overlaps =
                merged.day === otherSlot.day &&
                merged.startTime < otherSlot.endTime &&
                otherSlot.startTime < merged.endTime;

              if (overlaps) {
                throw new CourseOfferingError(
                  409,
                  'STUDENT_TIMETABLE_CONFLICT',
                  'Updating this slot would create a timetable clash for an assigned student.'
                );
              }
            }
          }
        }

      } else if (patch.isPublished === true) {
        try { await assertPublicationTimetable(current, await store.offerings(termId), { courses: store.courses, instructors: store.instructorDetails }); }
        catch (error) { throw new CourseOfferingError(error.status, error.code, error.message, error.details); }
      } else if (current.isPublished && patch.isPublished === false) {
        assertCanUnpublish(await store.publicationReferences(offeringId));
      }
      let saved;
      try { saved = await store.update(current, patch, slotId); }
      catch (error) {
        if (error.code === 11000) throw new CourseOfferingError(409, 'COURSE_OFFERING_EXISTS', 'This course already has an offering in the selected term.');
        throw error;
      }
      if (!saved) throw new CourseOfferingError(409, 'STALE_OFFERING', 'The offering changed during this update. Reload it and try again.');
      return (await enrich([saved], term))[0];
    });
  }
  async function addSlot({ termId, offeringId, slot }) {
    return serializeMutation(async () => {
      const term = await selectedTerm(termId);
      const current = await store.offering(offeringId, termId);
      if (!current) throw new CourseOfferingError(404, 'COURSE_OFFERING_NOT_FOUND', 'Course offering not found in the selected term.');
      if (!await store.courseExists(current.courseId)) throw new CourseOfferingError(404, 'COURSE_NOT_FOUND', 'Catalogue course not found.');
      // Revalidate inside the service as well as at the route boundary.
      const parsed = courseOfferingCreateSchema.shape.slots.element.safeParse(slot);
      if (!parsed.success) throw new CourseOfferingError(400, 'VALIDATION_ERROR', 'Check the submitted fields.',
        parsed.error.issues.map(issue => ({ field: ['body', ...issue.path].join('.'), message: issue.message })));
      const ids = [...new Set(slot.instructorIds.map(id))];
      const found = new Set((await store.instructors(ids)).map(value => id(value._id)));
      if (ids.some(value => !found.has(value))) throw new CourseOfferingError(404, 'INSTRUCTOR_NOT_FOUND', 'One or more instructors do not exist.');
      const offerings = await store.offerings(termId);
      for (const offering of offerings) for (const other of offering.slots) checkConflict(slot, other, 'body');
      const saved = await store.addSlot(current, slot);
      if (!saved) throw new CourseOfferingError(409, 'STALE_OFFERING', 'The offering changed during this update. Reload it and try again.');
      return (await enrich([saved], term))[0];
    });
  }
  async function remove({ termId, offeringId, slotId }) {
    return serializeMutation(async () => {
      await selectedTerm(termId);
      const current = await store.offering(offeringId, termId);
      if (!current) throw new CourseOfferingError(404, 'COURSE_OFFERING_NOT_FOUND', 'Course offering not found in the selected term.');
      const slot = slotId ? current.slots.find((value) => id(value._id) === id(slotId)) : undefined;
      if (slotId && !slot) throw new CourseOfferingError(404, 'SLOT_NOT_FOUND', 'Slot not found in the selected offering.');
      const code = slot ? 'SLOT_IN_USE' : 'OFFERING_IN_USE';
      if ((slot ? [slot] : current.slots).some((value) => value.assignedStudentCount !== 0)) {
        throw new CourseOfferingError(409, code, 'Move or remove assigned students before deleting this resource.');
      }
      if (slot && current.slots.length <= 1) throw new CourseOfferingError(409, 'FINAL_SLOT_REQUIRED', 'The final teaching slot cannot be deleted.');
      const references = await store.deletionReferences(current, slot);
      if (references.length) throw new CourseOfferingError(409, code,
        `Deletion is blocked by an existing ${references.join(', ')} reference.`);
      if (!await store.remove(current, slotId)) throw new CourseOfferingError(409, 'STALE_OFFERING', 'The offering changed during deletion. Reload it and try again.');
    });
  }
  async function selectedTerm(termId) {
    const term = await store.term(termId);
    if (!term) throw new CourseOfferingError(404, 'ACADEMIC_TERM_NOT_FOUND', 'Academic term not found.');
    return { _id: String(term._id), academicYear: term.academicYear, season: term.season };
  }
  async function enrich(documents, academicTerm) {
    const courseIds = [...new Set(documents.map((value) => id(value.courseId)))];
    const instructorIds = [...new Set(documents.flatMap((value) => value.slots.flatMap((slot) => slot.instructorIds.map(id))))];
    const [courses, instructors] = documents.length ? await Promise.all([
      store.courses(courseIds), store.instructorDetails(instructorIds),
    ]) : [[], []];
    const courseMap = new Map(courses.map((value) => [id(value._id), { _id: String(value._id), courseCode: value.courseCode, name: value.name, ...(value.creditHours !== undefined ? { creditHours: value.creditHours } : {}) }]));
    const instructorMap = new Map(instructors.map((value) => [id(value._id), { _id: String(value._id), fullName: value.fullName }]));
    return documents.map((document) => {
      const value = serializeCourseOffering(document);
      // Missing references are represented explicitly, never as invented names.
      return { ...value, course: courseMap.get(id(value.courseId)) ?? null, academicTerm,
        slots: value.slots.map((slot) => ({ ...slot,
          instructors: slot.instructorIds.map((instructorId) => instructorMap.get(id(instructorId)) ?? null),
        })) };
    });
  }
  return {
    addSlot,
    deleteOffering: ({ termId, offeringId }) => remove({ termId, offeringId }),
    deleteSlot: (input) => remove(input),
    updateOffering: ({ termId, offeringId, patch }) => update({ termId, offeringId, patch }),
    updateSlot: (input) => update(input),
    async list({ termId, page, pageSize }) {
      const term = await selectedTerm(termId);
      const { documents, total } = await store.list(termId, page, pageSize);
      return { data: await enrich(documents, term), meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    },
    async detail({ termId, offeringId }) {
      const term = await selectedTerm(termId);
      const document = await store.offering(offeringId, termId);
      if (!document) throw new CourseOfferingError(404, 'COURSE_OFFERING_NOT_FOUND', 'Course offering not found in the selected term.');
      return (await enrich([document], term))[0];
    },
    create(input) {
      const operation = pending.then(async () => {
        const [course, term] = await Promise.all([
          store.courseExists(input.courseId), store.termExists(input.termId),
        ]);
        if (!course) throw new CourseOfferingError(404, 'COURSE_NOT_FOUND', 'Catalogue course not found.');
        if (!term) throw new CourseOfferingError(404, 'ACADEMIC_TERM_NOT_FOUND', 'Academic term not found.');
        const ids = [...new Set(input.slots.flatMap((slot) => slot.instructorIds.map(id)))];
        const found = new Set((await store.instructors(ids)).map((value) => id(value._id)));
        if (ids.some((value) => !found.has(value))) {
          throw new CourseOfferingError(404, 'INSTRUCTOR_NOT_FOUND', 'One or more instructors do not exist.');
        }
        const offerings = await store.offerings(input.termId);
        if (offerings.some((value) => id(value.courseId) === id(input.courseId))) {
          throw new CourseOfferingError(409, 'COURSE_OFFERING_EXISTS', 'This course already has an offering in the selected term.');
        }
        input.slots.forEach((slot, index) => {
          for (const other of input.slots.slice(0, index)) checkConflict(slot, other, `body.slots.${index}`);
          for (const offering of offerings) {
            for (const other of offering.slots) checkConflict(slot, other, `body.slots.${index}`);
          }
        });
        try {
          const saved = await store.create({
            courseId: input.courseId, academicTermId: input.termId,
            eligibleGroups: input.eligibleGroups, isPublished: input.isPublished,
            slots: input.slots.map((slot) => ({ ...slot, assignedStudentCount: 0 })),
          });
          return serializeCourseOffering(saved);
        } catch (error) {
          if (error.code === 11000) throw new CourseOfferingError(409, 'COURSE_OFFERING_EXISTS', 'This course already has an offering in the selected term.');
          throw error;
        }
      });
      pending = operation.catch(() => {});
      return operation;
    },
  };
}
