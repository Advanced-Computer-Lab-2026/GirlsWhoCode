const reason = (code, message) => ({ code, message });

// Stage 1 evaluates existing fields only. No schema field currently establishes
// an immutable approval snapshot or approved currency. Flags on a request must
// not be treated as evidence that those integration contracts exist.
export function evaluateExtraHoursPaymentEligibility(request = {}) {
  const blockingReasons = [];
  const approved = request.coordinatorDecision === 'APPROVED';
  const validAmount = Number.isFinite(request.approvedTotalCost) && request.approvedTotalCost > 0;
  if (request.requestStatus !== 'SUBMITTED') {
    blockingReasons.push(reason('REQUEST_NOT_ACTIVE', 'Only an active submitted request can be considered for immediate payment.'));
  }
  if (!approved) {
    blockingReasons.push(reason('COORDINATOR_APPROVAL_REQUIRED', 'Coordinator approval is required.'));
  }
  if (!validAmount) {
    blockingReasons.push(reason('INVALID_APPROVED_AMOUNT', 'A finite, positive approved amount is required.'));
  }
  if (request.paymentChoice !== 'PAY_NOW'
      || !(request.paymentChoiceConfirmedAt instanceof Date)
      || !Number.isFinite(request.paymentChoiceConfirmedAt.getTime())) {
    blockingReasons.push(reason('CONFIRMED_PAY_NOW_REQUIRED', 'A confirmed Pay Now choice is required.'));
  }
  if (request.settlementStatus !== 'PAYMENT_PENDING') {
    blockingReasons.push(reason('SETTLEMENT_NOT_PENDING', 'The request must be awaiting immediate payment, without an existing settlement.'));
  }

  const status = blockingReasons.length ? 'INELIGIBLE' : 'BLOCKED';
  if (status === 'BLOCKED') {
    blockingReasons.push(
      reason('PAYMENT_INFRASTRUCTURE_UNAVAILABLE', 'Authorized payment initiation, wallet debit, and server-side payment verification are not implemented.'),
      reason('PAYMENT_LIFECYCLE_UNAVAILABLE', 'Idempotent payment attempts, cancellation, failure reconciliation, and atomic settlement are not implemented.'),
      reason('APPROVAL_SNAPSHOT_CONTRACT_UNCONFIRMED', 'The immutable approved amount and itemized-course snapshot contract is not confirmed.'),
      reason('APPROVED_CURRENCY_CONTRACT_UNCONFIRMED', 'Approved currency is unknown; no approved-currency contract exists in the current model.'),
      reason('ACTIVATION_CONTRACT_UNCONFIRMED', 'A transactional approved-hours and courses activation contract is not available.'),
    );
  }
  return {
    status,
    readyForSettlement: false,
    // This is the current database amount, not a locked price or payment quote.
    approvedAmount: approved && validAmount ? request.approvedTotalCost : null,
    currency: null,
    blockingReasons,
  };
}
