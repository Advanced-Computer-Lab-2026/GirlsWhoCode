const reason = (code, message) => ({ code, message });

// Stage 1 only inspects current database facts. Unknown contracts cannot be
// satisfied by adding ad hoc flags, currency or installment data to a request.
export function evaluateExtraHoursDeferralEligibility(request = {}, { hasConflictingSettlement = false } = {}) {
  const blockingReasons = [];
  const approved = request.coordinatorDecision === 'APPROVED';
  const validAmount = Number.isFinite(request.approvedTotalCost) && request.approvedTotalCost > 0;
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
      reason('APPROVED_ITEMIZATION_CONTRACT_UNCONFIRMED', 'The immutable approved amount and itemized-course contract is not confirmed.'),
      reason('CURRENCY_AND_PRECISION_CONTRACT_UNCONFIRMED', 'Approved currency and monetary precision are unconfirmed.'),
      reason('NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED', 'An authoritative next-installment reference and due-date contract is not available.'),
      reason('ACTIVATION_CONTRACT_UNCONFIRMED', 'Transactional activation of approved hours and courses is not available.'),
    );
  }
  return {
    status,
    readyForConfirmation: false,
    // Display only: this does not establish price immutability or precision.
    approvedAmount: approved && validAmount ? request.approvedTotalCost : null,
    currency: null,
    installmentReference: null,
    installmentDueDate: null,
    blockingReasons,
  };
}
