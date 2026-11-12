function blocked(code, message, details) {
  throw Object.assign(new Error(message), { status: 409, code, ...(details ? { details } : {}) });
}

// Req 81: processing requires a nonempty, currently valid READY schedule.
export function assertAdvisingCanBeProcessed({ validation, pendingSlotChanges, extraHoursRequests }) {
  if (!validation || validation.state !== 'READY_FOR_STUDENT_REVIEW') {
    blocked('SCHEDULE_NOT_READY', 'Only a schedule ready for student review can be processed.');
  }
  if (!validation.valid || validation.issueCount > 0 || !validation.courseAssignmentCount) {
    blocked('SCHEDULE_INVALID', 'The advising schedule must be complete and valid before processing.', validation.issues ?? []);
  }
  if (pendingSlotChanges > 0) {
    blocked('PENDING_SLOT_CHANGE_REQUESTS', 'Resolve all pending slot-change requests before processing.');
  }
  const active = extraHoursRequests.filter(r => r.requestStatus === 'SUBMITTED');
  if (active.some(r => r.coordinatorDecision === 'PENDING')) {
    blocked('PENDING_EXTRA_HOURS_APPROVAL', 'An extra-hours approval decision is still pending.');
  }
  if (active.some(r => r.paymentReviewRequired === true)) {
    blocked('EXTRA_HOURS_PAYMENT_REVIEW', 'An extra-hours payment requires review.');
  }
  if (active.some(r => r.coordinatorDecision === 'APPROVED' &&
    !['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(r.settlementStatus))) {
    blocked('UNRESOLVED_EXTRA_HOURS_PAYMENT', 'Complete the required extra-hours payment choice or settlement before processing.');
  }
}
