import { AcademicTerm } from '../models/AcademicTerm.js';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { calculateAdvisingCreditHours } from './advisingCreditHoursPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export async function getAdvisingCreditHours({ studentId, termId }) {
  const [student, term] = await Promise.all([
    Student.findById(studentId).select('_id studentType currentSemester gpa').lean(),
    AcademicTerm.findById(termId).select('_id').lean(),
  ]);
  if (!student) fail(404, 'STUDENT_NOT_FOUND', 'Student not found.');
  if (student.studentType !== 'ADVISING') fail(409, 'NOT_ADVISING_STUDENT', 'Student is not an advising student.');
  if (!term) fail(404, 'TERM_NOT_FOUND', 'Academic term not found.');

  const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING' })
    .select('_id state courseAssignments.courseOfferingId').lean();
  if (!schedule) fail(409, 'ADVISING_DRAFT_REQUIRED', 'Create an advising schedule draft for the selected term first.');

  // Count each unique course only once, regardless of its lecture/tutorial/lab slots.
  const ids = [...new Set(schedule.courseAssignments.map(a => String(a.courseOfferingId)))];
  const offerings = await CourseOffering.find({ _id: { $in: ids }, academicTermId: termId })
    .select('_id courseId').populate({ path: 'courseId', select: 'creditHours' }).lean();
  const byId = new Map(offerings.map(o => [String(o._id), o]));
  const creditHours = ids.map(id => {
    const offering = byId.get(id);
    if (!offering?.courseId || !Number.isFinite(offering.courseId.creditHours)) {
      fail(409, 'INVALID_SCHEDULE_COURSE', 'A selected course is missing or has invalid credit hours.');
    }
    return offering.courseId.creditHours;
  });
  let summary;
  try {
    summary = calculateAdvisingCreditHours({ semester: student.currentSemester, gpa: student.gpa, creditHours });
  } catch (error) {
    fail(409, 'INVALID_ACADEMIC_HOURS', error.message);
  }
  return {
    studentId: String(student._id), termId: String(term._id),
    scheduleId: String(schedule._id), scheduleState: schedule.state,
    ...summary,
  };
}
