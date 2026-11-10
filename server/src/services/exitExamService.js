import mongoose from 'mongoose';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { Student } from '../models/Student.js';
import { Course } from '../models/Course.js';
import { User } from '../models/User.js';

/**
 * Validates whether a student is eligible for an exit exam on a given course (Req 108).
 * Criteria:
 * - Student must be an ADVISING student.
 * - The student has failed the course in their academic record.
 * - The request identifies why the course cannot be repeated before graduation.
 */
export async function createExitExamRequest({
    studentId,
    advisorUserId,
    courseId,
    reason,
}) {
    if (!reason || !reason.trim()) {
        const error = new Error('A reason explaining why this failed course cannot be placed in upcoming terms is required.');
        error.status = 400;
        error.code = 'REASON_REQUIRED';
        throw error;
    }

    const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .populate('courseRecords.courseId', 'courseCode name creditHours')
        .lean();

    if (!student) {
        const error = new Error('Advising student not found.');
        error.status = 404;
        error.code = 'STUDENT_NOT_FOUND';
        throw error;
    }

    const course = await Course.findById(courseId).lean();
    if (!course) {
        const error = new Error('Course not found.');
        error.status = 404;
        error.code = 'COURSE_NOT_FOUND';
        throw error;
    }

    // Check failed records for this course
    const courseIdStr = String(course._id);
    const courseCodeStr = course.courseCode;

    const failedRecords = (student.courseRecords || []).filter((r) => {
        const recCourseId = String(r.courseId?._id || r.courseId);
        const recCode = r.courseId?.courseCode;
        const isThisCourse = recCourseId === courseIdStr || recCode === courseCodeStr;
        const isFailed =
            r.status?.toLowerCase() === 'failed' ||
            r.grade === 'F' ||
            r.grade === 'FAIL';
        return isThisCourse && isFailed;
    });

    const isCompleted = (student.courseRecords || []).some((r) => {
        const recCourseId = String(r.courseId?._id || r.courseId);
        const recCode = r.courseId?.courseCode;
        return (recCourseId === courseIdStr || recCode === courseCodeStr) && r.status?.toLowerCase() === 'completed';
    });

    if (isCompleted) {
        const error = new Error(`Course ${course.courseCode} has already been completed by this student.`);
        error.status = 400;
        error.code = 'COURSE_ALREADY_COMPLETED';
        throw error;
    }

    if (failedRecords.length === 0) {
        const error = new Error(`Student has no record of failing course ${course.courseCode}. Exit exams are reserved for failed courses.`);
        error.status = 400;
        error.code = 'COURSE_NOT_FAILED';
        throw error;
    }

    // Check if an exit exam request already exists for this student and course
    const existing = await ExitExamRequest.findOne({
        studentId: student._id,
        courseId: course._id,
        status: { $in: ['PENDING', 'APPROVED'] },
    });

    if (existing) {
        const msg =
            existing.status === 'APPROVED'
                ? `An approved exit-exam request already exists for ${course.courseCode}.`
                : `A pending exit-exam request already exists for ${course.courseCode}.`;
        const error = new Error(msg);
        error.status = 409;
        error.code = 'EXIT_EXAM_ALREADY_EXISTS';
        throw error;
    }

    const request = await ExitExamRequest.create({
        studentId: student._id,
        courseId: course._id,
        requestedByAdvisorId: advisorUserId,
        reason: reason.trim(),
        status: 'PENDING',
        submittedAt: new Date(),
    });

    const populated = await ExitExamRequest.findById(request._id)
        .populate('courseId', 'courseCode name creditHours')
        .populate('requestedByAdvisorId', 'fullName gucEmail')
        .populate({
            path: 'studentId',
            select: 'studentNumber major currentSemester gpa faculty',
            populate: { path: 'userId', select: 'fullName gucEmail' },
        })
        .lean();

    return populated;
}

/**
 * Lists exit exam requests with role-based scoping (Req 109, 110).
 */
export async function listExitExamRequests({
    userRole,
    userId,
    studentId = null,
    status = null,
}) {
    const query = {};

    if (studentId) {
        query.studentId = studentId;
    }

    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status.toUpperCase())) {
        query.status = status.toUpperCase();
    }

    // Role-based visibility
    if (userRole === 'advisor') {
        // Advisors see requests they created, or for students assigned to them, or requested student
        if (!studentId) {
            query.requestedByAdvisorId = userId;
        }
    } else if (userRole === 'advising_student') {
        // Students see only their own requests
        const student = await Student.findOne({ userId }).select('_id').lean();
        if (!student) return [];
        query.studentId = student._id;
    }
    // Coordinators see all requests (query has no user filter)

    const requests = await ExitExamRequest.find(query)
        .populate('courseId', 'courseCode name creditHours')
        .populate('requestedByAdvisorId', 'fullName gucEmail')
        .populate('respondedByUserId', 'fullName gucEmail')
        .populate({
            path: 'studentId',
            select: 'studentNumber major currentSemester gpa faculty',
            populate: { path: 'userId', select: 'fullName gucEmail' },
        })
        .sort({ submittedAt: -1 })
        .lean();

    return requests.map((r) => ({
        _id: String(r._id),
        student: r.studentId
            ? {
                  _id: String(r.studentId._id),
                  studentNumber: r.studentId.studentNumber,
                  fullName: r.studentId.userId?.fullName || 'Student',
                  gucEmail: r.studentId.userId?.gucEmail || '',
                  major: r.studentId.major,
                  currentSemester: r.studentId.currentSemester,
                  gpa: r.studentId.gpa,
                  faculty: r.studentId.faculty,
              }
            : null,
        course: r.courseId
            ? {
                  _id: String(r.courseId._id),
                  courseCode: r.courseId.courseCode,
                  name: r.courseId.name,
                  creditHours: r.courseId.creditHours,
              }
            : null,
        requestedByAdvisor: r.requestedByAdvisorId
            ? {
                  _id: String(r.requestedByAdvisorId._id),
                  fullName: r.requestedByAdvisorId.fullName,
                  gucEmail: r.requestedByAdvisorId.gucEmail,
              }
            : null,
        respondedByUser: r.respondedByUserId
            ? {
                  _id: String(r.respondedByUserId._id),
                  fullName: r.respondedByUserId.fullName,
                  gucEmail: r.respondedByUserId.gucEmail,
              }
            : null,
        reason: r.reason,
        status: r.status,
        responseNote: r.responseNote || null,
        submittedAt: r.submittedAt,
        respondedAt: r.respondedAt || null,
    }));
}

/**
 * Reviews (approves or rejects) an exit exam request with a response note (Req 109).
 */
export async function reviewExitExamRequest({
    requestId,
    coordinatorUserId,
    decision,
    responseNote,
}) {
    const dec = decision?.toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(dec)) {
        const error = new Error("Decision must be either 'APPROVED' or 'REJECTED'.");
        error.status = 400;
        error.code = 'INVALID_DECISION';
        throw error;
    }

    if (!responseNote || !responseNote.trim()) {
        const error = new Error('A response note is required when approving or rejecting an exit-exam request.');
        error.status = 400;
        error.code = 'RESPONSE_NOTE_REQUIRED';
        throw error;
    }

    const request = await ExitExamRequest.findById(requestId);
    if (!request) {
        const error = new Error('Exit-exam request not found.');
        error.status = 404;
        error.code = 'NOT_FOUND';
        throw error;
    }

    request.status = dec;
    request.responseNote = responseNote.trim();
    request.respondedByUserId = coordinatorUserId;
    request.respondedAt = new Date();

    await request.save();

    const populated = await ExitExamRequest.findById(request._id)
        .populate('courseId', 'courseCode name creditHours')
        .populate('requestedByAdvisorId', 'fullName gucEmail')
        .populate('respondedByUserId', 'fullName gucEmail')
        .populate({
            path: 'studentId',
            select: 'studentNumber major currentSemester gpa faculty',
            populate: { path: 'userId', select: 'fullName gucEmail' },
        })
        .lean();

    return populated;
}
