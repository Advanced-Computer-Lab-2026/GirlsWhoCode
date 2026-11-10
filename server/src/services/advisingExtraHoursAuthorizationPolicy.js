// A course-specific authorization is required when the new selection exceeds
// the student's standard credit-hour allowance. This policy intentionally
// rejects cancelled, unsettled and unrelated approvals.
export function selectExtraHoursAuthorization({
  requests, courseId, courseCreditHours, selectedHours, standardAllowedHours,
  alreadyUsedRequestIds = [],
}) {
  const used = new Set(alreadyUsedRequestIds.map(String));
  if (!Number.isFinite(courseCreditHours) || courseCreditHours <= 0) return null;
  const extraNeeded = selectedHours - standardAllowedHours;
  if (!Number.isFinite(extraNeeded) || extraNeeded <= 0) return null;
  const candidates = (requests ?? []).filter(request =>
    request.requestStatus === 'SUBMITTED' &&
    request.coordinatorDecision === 'APPROVED' &&
    request.paymentReviewRequired !== true &&
    ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(request.settlementStatus) &&
    !used.has(String(request._id)) &&
    Number.isFinite(request.requestedHours) &&
    request.requestedHours >= extraNeeded &&
    (request.requestedCourses ?? []).some(item =>
      String(item.courseId) === String(courseId) &&
      Number.isFinite(item.requestedHours) &&
      item.requestedHours >= extraNeeded &&
      item.requestedHours <= courseCreditHours
    )
  );
  candidates.sort((a, b) => a.requestedHours - b.requestedHours);
  return candidates.length ? { requestId: candidates[0]._id } : null;
}
