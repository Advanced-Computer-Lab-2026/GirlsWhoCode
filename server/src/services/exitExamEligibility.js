const courseId = (record) => String(record.courseId?._id || record.courseId || '');

// Count courses, not attempts. A recorded completion supersedes earlier failures.
export function getExitExamEligibility(student) {
    const records = student?.courseRecords || [];
    const completedIds = new Set(records.filter((r) => r.status?.toLowerCase() === 'completed').map(courseId));
    const completedCodes = new Set(records.filter((r) => r.status?.toLowerCase() === 'completed')
        .map((r) => r.courseId?.courseCode).filter(Boolean));
    const failed = new Map();
    for (const record of records) {
        const id = courseId(record);
        const code = record.courseId?.courseCode;
        const isFailed = record.status?.toLowerCase() === 'failed' || ['F', 'FAIL'].includes(record.grade);
        if (id && isFailed && !completedIds.has(id) && !(code && completedCodes.has(code))) failed.set(id, code);
    }
    const count = failed.size;
    const canRequest = student?.studentType === 'ADVISING' && count === 1;
    return {
        canRequest,
        remainingFailedCourseCount: count,
        eligibleCourseId: canRequest ? [...failed.keys()][0] : null,
        reason: student?.studentType !== 'ADVISING' ? 'Exit exams are available only for advising students.'
            : count !== 1 ? `An exit-exam request requires exactly one remaining failed course. This student has ${count}.`
            : 'The advisor must explain why this course cannot be repeated before graduation; coordinator approval is required.',
    };
}

export function assertExitExamEligibility(student, requestedCourseId) {
    const eligibility = getExitExamEligibility(student);
    if (!eligibility.canRequest || eligibility.eligibleCourseId !== String(requestedCourseId)) {
        throw Object.assign(new Error(eligibility.canRequest
            ? 'Only the single remaining failed course is eligible for an exit-exam request.' : eligibility.reason),
        { status: 400, code: 'EXIT_EXAM_NOT_ELIGIBLE' });
    }
    return eligibility;
}
