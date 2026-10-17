import mongoose from 'mongoose';
import { CourseOffering } from '../models/CourseOffering.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Course } from '../models/Course.js';
import { Instructor } from '../models/Instructor.js';
import { CourseOfferingError } from './courseOfferingsService.js';
import { courseOfferingCreateSchema } from '../validators/courseOfferingCreateSchema.js';

const fail = (status, code, message, details) => { throw new CourseOfferingError(status, code, message, details); };
export { offeringConflicts } from './courseOfferingTimetablePolicy.js';
import { offeringConflicts, describeOfferingConflicts } from './courseOfferingTimetablePolicy.js';

async function transaction(operation) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation({
        term: id => AcademicTerm.findById(id).session(session).lean(),
        offerings: termId => CourseOffering.find({ academicTermId: termId }).session(session).lean(),
        course: id => Course.findById(id).select('_id courseCode name').session(session).lean(),
        instructors: ids => Instructor.find({ _id: { $in: ids } }).select('_id fullName').session(session).lean(),
        create: async value => (await CourseOffering.create([value], { session }))[0],
      });
    });
    return result;
  } finally { await session.endSession(); }
}

async function prepareDuplication(store, { sourceTermId, targetTermId, offeringIds }) {
        const source = await store.term(sourceTermId);
        const target = await store.term(targetTermId);
        if (!source || !target) fail(404, 'ACADEMIC_TERM_NOT_FOUND', 'Source or target academic term does not exist.');
        if (sourceTermId === targetTermId || !(new Date(source.termStartDate) < new Date(target.termStartDate))) {
          fail(400, 'INVALID_SOURCE_TERM', 'Choose a source term that starts before the target term.');
        }
        const sourceOfferings = await store.offerings(sourceTermId);
        const targets = await store.offerings(targetTermId);
        const chosen = offeringIds.map(id => sourceOfferings.find(item => String(item._id) === id));
        if (chosen.some(item => !item)) fail(404, 'SOURCE_OFFERING_NOT_FOUND', 'A selected offering does not belong to the source term.');
        const skipped = [], prepared = [], conflicts = [];
        for (const original of chosen) {
          const course = await store.course(original.courseId);
          if (targets.some(item => String(item.courseId) === String(original.courseId))) {
            skipped.push({ sourceOfferingId: String(original._id), courseId: String(original.courseId),
              courseCode: course?.courseCode ?? 'Course reference unavailable', name: course?.name ?? '', reason: 'ALREADY_EXISTS' });
            continue;
          }
          if (!course) fail(409, 'INVALID_SOURCE_REFERENCE', 'A source catalogue course no longer exists.');
          const value = { courseId: String(original.courseId), termId: targetTermId, isPublished: false,
            eligibleGroups: original.eligibleGroups.map(({ major, semester }) => ({ major, semester })),
            slots: original.slots.map(slot => ({ type: slot.type, groupNumber: slot.groupNumber,
              instructorIds: slot.instructorIds.map(String), day: slot.day, startTime: slot.startTime,
              endTime: slot.endTime, room: slot.room, maximumCapacity: slot.maximumCapacity })) };
          if (!courseOfferingCreateSchema.safeParse(value).success) fail(409, 'INVALID_SOURCE_OFFERING', 'A source offering must be corrected before duplication.');
          const ids = [...new Set(value.slots.flatMap(slot => slot.instructorIds))];
          const found = new Set((await store.instructors(ids)).map(item => String(item._id)));
          if (ids.some(id => !found.has(id))) fail(409, 'INVALID_SOURCE_REFERENCE', 'A source instructor no longer exists.');
          const copy = { _id: new mongoose.Types.ObjectId(), courseId: value.courseId, academicTermId: targetTermId, eligibleGroups: value.eligibleGroups,
            isPublished: false, slots: value.slots.map(slot => ({ ...slot, _id: new mongoose.Types.ObjectId(), assignedStudentCount: 0 })) };
          prepared.push({ copy, original, course });
        }
        const related = [...targets, ...prepared.map(entry => entry.copy)];
        const courseDetails = prepared.map(entry => entry.course);
        for (const offering of targets) {
          if (!courseDetails.some(course => String(course._id) === String(offering.courseId))) {
            const course = await store.course(offering.courseId);
            if (course) courseDetails.push(course);
          }
        }
        const instructorDetails = await store.instructors([...new Set(related.flatMap(offering => offering.slots.flatMap(slot => slot.instructorIds.map(String))))]);
        for (const item of prepared) {
          item.warnings = describeOfferingConflicts(offeringConflicts(item.copy, related), item.copy, related, courseDetails, instructorDetails);
          conflicts.push(...item.warnings.map(warning => ({ ...warning, sourceOfferingId: String(item.original._id),
            copiedOfferingId: String(item.copy._id), courseCode: item.course.courseCode })));
        }
  return { prepared, skipped, conflicts };
}

// No connection initialization, transaction, insert or model initialization here.
export function createOfferingDuplicationPreviewService(readStore = {
  term: id => AcademicTerm.findById(id).lean(),
  offerings: termId => CourseOffering.find({ academicTermId: termId }).lean(),
  course: id => Course.findById(id).select('_id courseCode name').lean(),
  instructors: ids => Instructor.find({ _id: { $in: ids } }).select('_id fullName').lean(),
}) {
  return async input => {
    const { prepared, skipped, conflicts } = await prepareDuplication(readStore, input);
    return { sourceTermId: input.sourceTermId, targetTermId: input.targetTermId,
      informational: true, skipped, conflicts,
      copied: prepared.map(item => ({ sourceOfferingId: String(item.original._id), courseCode: item.course.courseCode,
        name: item.course.name, warnings: item.warnings })) };
  };
}

export function createOfferingDuplicationService(runTransaction = transaction) {
  return async ({ sourceTermId, targetTermId, offeringIds }) => {
    try {
      return await runTransaction(async store => {
        const { prepared, skipped, conflicts } = await prepareDuplication(store, { sourceTermId, targetTermId, offeringIds });
        const copied = [];
        for (const { copy, original, course, warnings } of prepared) {
          const saved = await store.create(copy);
          copied.push({ sourceOfferingId: String(original._id), offeringId: String(saved._id), courseId: String(course._id), courseCode: course.courseCode, name: course.name, warnings });
        }
        return { sourceTermId, targetTermId, copied, skipped, conflicts };
      });
    } catch (error) {
      if (error.code === 11000) fail(409, 'TARGET_OFFERINGS_CHANGED', 'The target term changed concurrently. Reload and retry; no copies were committed.');
      throw error;
    }
  };
}
