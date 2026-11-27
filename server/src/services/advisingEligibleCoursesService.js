import { AcademicTerm } from '../models/AcademicTerm.js';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { toMandatoryCandidates } from './studentFeaturePolicy.js';
import { eligibleOtherCourses } from './advisingEligibilityPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export async function getAdvisingEligibleCourses({ studentId, termId, session = null, requireDraft = true }) {
  const [student, term] = await Promise.all([
    Student.findById(studentId).select('_id studentType faculty major currentSemester courseRecords').session(session).lean(),
    AcademicTerm.findById(termId).select('_id season').session(session).lean(),
  ]);
  if (!student || student.studentType !== 'ADVISING') fail(404, 'STUDENT_NOT_FOUND', 'No advising student was found.');
  if (!term) fail(404, 'TERM_NOT_FOUND', 'The selected academic term was not found.');

  const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' })
    .select('state courseAssignments.courseOfferingId').session(session).lean();
  if (requireDraft && !schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising draft for this term first.');
  if (requireDraft && schedule.state !== 'DRAFT') fail(409, 'DRAFT_NOT_EDITABLE', 'Eligible course planning requires an open advising draft.');

  const approvedRemovals = await MandatoryCourseRemovalRequest.find({
    studentId, academicTermId: termId, status: 'APPROVED',
  }).select('courseId').session(session).lean();
  const failedIds = [...new Set(student.courseRecords
    .filter(record => ['failed', 'unattended'].includes(record.status))
    .map(record => String(record.courseId)))];
  const failedCourses = await Course.find({ _id: { $in: failedIds } })
    .select('_id courseCode name creditHours').session(session).lean();
  const mandatoryIds = toMandatoryCandidates(student.courseRecords,
    new Map(failedCourses.map(course => [String(course._id), course])),
    approvedRemovals.map(item => item.courseId)).map(course => course.courseId);

  const offerings = await CourseOffering.find({ academicTermId: termId, isPublished: true })
    .select('_id academicTermId courseId isPublished eligibleGroups')
    .populate({ path: 'courseId', select: '_id courseCode name creditHours courseType curriculumPlacements prerequisites offeringSeasons' })
    .session(session).lean();
  const assignedOfferingIds = schedule?.courseAssignments?.map(a => a.courseOfferingId) ?? [];
  const assignedOfferings = assignedOfferingIds.length
    ? await CourseOffering.find({ _id: { $in: assignedOfferingIds } }).select('courseId').session(session).lean()
    : [];
  return {
    studentId: String(student._id), termId: String(term._id),
    courses: eligibleOtherCourses({ student, term, offerings, mandatoryCourseIds: mandatoryIds,
      selectedCourseIds: assignedOfferings.map(item => item.courseId) }),
  };
}
