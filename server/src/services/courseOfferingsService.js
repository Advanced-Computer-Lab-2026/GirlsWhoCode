import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { Instructor } from '../models/Instructor.js';
import { CourseOffering } from '../models/CourseOffering.js';

export class CourseOfferingError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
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
  list: async (termId, page, pageSize) => {
    const filter = { academicTermId: termId };
    const [documents, total] = await Promise.all([
      CourseOffering.find(filter).sort({ _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      CourseOffering.countDocuments(filter),
    ]);
    return { documents, total };
  },
  offering: (offeringId, termId) => CourseOffering.findOne({ _id: offeringId, academicTermId: termId }).lean(),
  courses: (ids) => Course.find({ _id: { $in: ids } }).select('_id courseCode name').lean(),
  term: (termId) => AcademicTerm.findById(termId).select('_id academicYear season').lean(),
  instructorDetails: (ids) => Instructor.find({ _id: { $in: ids } }).select('_id fullName').lean(),
};

export function createCourseOfferingsService(store = repository) {
  // Serialize check-and-create inside this process. The database unique index
  // protects course/term duplicates across processes. Distributed timetable
  // conflict protection needs the team's approved shared locking strategy.
  let pending = Promise.resolve();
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
    const courseMap = new Map(courses.map((value) => [id(value._id), { _id: String(value._id), courseCode: value.courseCode, name: value.name }]));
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
