const reason = (code, message) => ({ code, message });

// Storage currency is EGP under the existing 83–88 money contract. This remains
// a read-only preview; execution is deliberately not approved or enabled.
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
      reason('PAYMENT_EXECUTION_NOT_ENABLED', 'Payment actions await explicit approval and isolated MongoDB transaction validation.'),
      reason('SANDBOX_PROVIDER_NOT_CONFIGURED', 'A sandbox provider has not been approved or configured.'),
    );
  }
  return {
    status,
    readyForSettlement: false,
    // This is the current database amount, not a locked price or payment quote.
    approvedAmount: approved && validAmount ? request.approvedTotalCost : null,
    currency: 'EGP',
    blockingReasons,
  };
}
