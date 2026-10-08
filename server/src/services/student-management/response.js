function mapUser(user) {
    if (!user) return null;

    return {
        id: user._id.toString(),
        fullName: user.fullName,
        gucEmail: user.gucEmail,
    };
}

export function mapStudentDirectoryItem(student) {
    return {
        id: student._id.toString(),
        studentNumber: student.studentNumber,
        fullName: student.studentUser?.fullName ?? null,
        gucEmail: student.studentUser?.gucEmail ?? null,

        studentType: student.studentType,
        major: student.major,
        currentSemester: student.currentSemester,
        academicStanding: student.academicStanding,

        assignedAdvisor: mapUser(student.advisor),

        workflowStatus: student.workflowStatus,
        blockingStep: student.blockingStep ?? null,
        workflowLastUpdatedAt:
            student.workflowLastUpdatedAt?.toISOString?.() ??
            student.workflowLastUpdatedAt ??
            null,

        accountStatus:
            student.studentUser?.accountStatus?.toLowerCase() ?? null,
    };
}

export function mapStudentDirectoryResult(result) {
    return {
        data: result.data.map(mapStudentDirectoryItem),
        meta: result.meta,
    };
}