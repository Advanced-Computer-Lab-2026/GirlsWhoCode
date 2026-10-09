import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';

export async function readStudentDetails(studentId) {
    const student = await Student.findById(studentId)
        .select(
            [
                '_id',
                'studentNumber',
                'userId',
                'studentType',
                'faculty',
                'major',
                'currentSemester',
                'enrollmentStatus',
                'academicStanding',
                'assignedAdvisorId',
                'workflowStatus',
                'blockingStep',
                'workflowLastUpdatedAt',
                'completedHours',
                'gpa',
            ].join(' ')
        )
        .populate({
            path: 'userId',
            select: '_id fullName gucEmail accountStatus',
        })
        .lean();

    if (!student) {
        return null;
    }

    const advisor = student.assignedAdvisorId
        ? await User.findById(student.assignedAdvisorId)
              .select('_id fullName gucEmail')
              .lean()
        : null;

    return {
        id: String(student._id),
        userId: student.userId?._id
        ? String(student.userId._id)
        : null,
        studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null,
        gucEmail: student.userId?.gucEmail ?? null,

        studentType: student.studentType,
        faculty: student.faculty,
        major: student.major,
        currentSemester: student.currentSemester,

        enrollmentStatus: student.enrollmentStatus,
        academicStanding: student.academicStanding,

        assignedAdvisor: advisor
            ? {
                  id: String(advisor._id),
                  fullName: advisor.fullName,
                  gucEmail: advisor.gucEmail,
              }
            : null,

        workflowStatus: student.workflowStatus,
        blockingStep: student.blockingStep ?? null,

        workflowLastUpdatedAt:
            student.workflowLastUpdatedAt?.toISOString?.() ??
            student.workflowLastUpdatedAt ??
            null,

        completedHours: student.completedHours,
        gpa: student.gpa,

        accountStatus:
            student.userId?.accountStatus?.toLowerCase() ?? null,
    };
}