const reason = (code, message) => ({ code, message });

// Read-only readiness. Existing monetary fields store EGP, with exact piasters.
// No request flag or academic term can establish a genuine billing installment.
export function evaluateExtraHoursDeferralEligibility(request = {}, { hasConflictingSettlement = false } = {}) {
  const blockingReasons = [];
  if (request.paymentReviewRequired === true) {
    blockingReasons.push(reason('PAYMENT_REVIEW_REQUIRED', 'Payment requires reconciliation before deferral.'));
  }
  const approved = request.coordinatorDecision === 'APPROVED';
  const amount = request.approvedTotalCost;
  const piasters = Math.round(amount * 100);
  const validAmount = Number.isFinite(amount) && amount > 0 && Number.isSafeInteger(piasters)
    && Math.abs(amount * 100 - piasters) <= 1e-6 && Math.round((piasters / 100) * 100) === piasters;
  if (request.requestStatus !== 'SUBMITTED') {
    blockingReasons.push(reason('REQUEST_NOT_ACTIVE', 'An active submitted request is required.'));
  }
  if (!approved) {
    blockingReasons.push(reason('COORDINATOR_APPROVAL_REQUIRED', 'Coordinator approval is required.'));
  }
  if (!validAmount) {
    blockingReasons.push(reason('INVALID_APPROVED_AMOUNT', 'A positive, finite approved amount is required.'));
  }
  if (request.paymentChoice !== 'PAY_LATER'
      || !(request.paymentChoiceConfirmedAt instanceof Date)
      || !Number.isFinite(request.paymentChoiceConfirmedAt.getTime())) {
    blockingReasons.push(reason('CONFIRMED_PAY_LATER_REQUIRED', 'A confirmed Pay Later choice and timestamp are required.'));
  }
  if (request.settlementStatus !== 'PAYMENT_PENDING') {
    blockingReasons.push(reason('SETTLEMENT_NOT_PENDING', 'The request must be awaiting settlement.'));
  }
  if (request.settlementOption != null || hasConflictingSettlement) {
    blockingReasons.push(reason('CONFLICTING_SETTLEMENT', 'An existing settlement method or pending/successful financial operation prevents deferral.'));
  }

  const status = blockingReasons.length ? 'INELIGIBLE' : 'BLOCKED';
  if (status === 'BLOCKED') {
    blockingReasons.push(
      reason('NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED', 'No eligible explicitly provisioned upcoming installment is available.'),
      reason('DEFERRAL_EXECUTION_NOT_ENABLED', 'Financial submission awaits real transaction validation and explicit approval.'),
    );
  }
  return {
    status,
    readyForConfirmation: false,
    // Display only: this does not establish price immutability or precision.
    approvedAmount: approved && validAmount ? request.approvedTotalCost : null,
    approvedAmountPiasters: approved && validAmount ? piasters : null,
    currency: 'EGP',
    paymentChoice: ['PAY_NOW', 'PAY_LATER'].includes(request.paymentChoice) ? request.paymentChoice : null,
    settlementStatus: ['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAYMENT_PENDING', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED'].includes(request.settlementStatus) ? request.settlementStatus : null,
    installmentReference: null,
    installmentDueDate: null,
    blockingReasons,
  };
}
