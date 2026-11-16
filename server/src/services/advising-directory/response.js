export function directoryStudent(record) {
    const assignedAdvisorId = record.assignedAdvisorId ? String(record.assignedAdvisorId) : null;
    return {
        id: String(record._id),
        userId: record.studentUser?._id ? String(record.studentUser._id) : null,
        studentNumber: record.studentNumber,
        fullName: record.studentUser?.fullName ?? null, gucEmail: record.studentUser?.gucEmail ?? null,
        major: record.major, enrollmentStatus: record.enrollmentStatus,
        accountStatus: record.studentUser?.accountStatus?.toLowerCase() ?? null,
        assignedAdvisorId,
        assignedAdvisor: record.advisor ? { id: String(record.advisor._id), fullName: record.advisor.fullName } : null,
        advisingReason: record.advisingReason?.toLowerCase() ?? null,
        scheduleStatus: record.workflowStatus, blockingStep: record.blockingStep ?? null,
        workflowUpdatedAt: record.workflowLastUpdatedAt?.toISOString() ?? null,
    };
}
