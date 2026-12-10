import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';
import { Course } from '../../models/Course.js';
import { AcademicTerm } from '../../models/AcademicTerm.js';
import { Schedule } from '../../models/Schedule.js';
import { CourseOffering } from '../../models/CourseOffering.js';
import { buildAcademicRecords } from './records.js';

function validateId(value) {
    if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new TypeError('Invalid record ID.');
}

// Unmounted internal service. Call only after authentication and resource access
// checks. Remaining-course policy is intentionally not inferred from placements.
export async function readAcademicRecords(studentId, { termId } = {}) {
    validateId(studentId);
    if (termId !== undefined) validateId(termId);
    const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .select('_id userId studentNumber major gpa completedHours currentSemester assignedAdvisorId courseRecords').lean();
    if (!student) return null;
    let currentCourseIds = null;
    if (termId !== undefined) {
        if (!await AcademicTerm.exists({ _id: termId })) throw new RangeError('Academic term does not exist.');
        const schedule = await Schedule.findOne({ studentId, academicTermId: termId, scheduleType: 'ADVISING', state: 'PROCESSED' })
            .select('courseAssignments.courseOfferingId').lean();
        const offeringIds = [...new Set((schedule?.courseAssignments ?? []).map((item) => String(item.courseOfferingId)))];
        const offerings = await CourseOffering.find({ _id: { $in: offeringIds }, academicTermId: termId }).select('_id courseId').lean();
        if (offerings.length !== offeringIds.length) throw new Error('Schedule contains unresolved course offerings.');
        currentCourseIds = offerings.map((offering) => offering.courseId);
    }
    const courseIds = [...student.courseRecords.map((record) => record.courseId), ...(currentCourseIds ?? [])];
    const [courses, terms, user, advisor] = await Promise.all([
        Course.find({ _id: { $in: courseIds } }).select('_id courseCode name creditHours prerequisites offeringSeasons').lean(),
        AcademicTerm.find({ _id: { $in: student.courseRecords.map((record) => record.academicTermId) } }).select('_id academicYear season').lean(),
        User.findById(student.userId).select('_id fullName').lean(),
        student.assignedAdvisorId ? User.findById(student.assignedAdvisorId).select('_id fullName').lean() : null,
    ]);
    return {
        ...buildAcademicRecords({ student, courses, terms, currentCourseIds }),
        fullName: user?.fullName ?? null, advisorName: advisor?.fullName ?? null,
        currentTermId: termId ?? null,
    };
}
