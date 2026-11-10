const validId = value => value != null && /^[a-f\d]{24}$/i.test(String(value));
const sameId = (left, right) => validId(left) && validId(right) && String(left).toLowerCase() === String(right).toLowerCase();
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
const validReference = value => typeof value === 'string' && value.trim().length > 0
  && value.length <= 200 && Array.from(value).every(character => character.codePointAt(0) >= 32 && character.codePointAt(0) !== 127);
const reason = (code, message) => ({ code, message });
const result = (status, blockingReasons, documentType = null, document = null) => ({
  status, documentType, document, downloadAvailable: status === 'AVAILABLE', blockingReasons,
});

// Only server evidence readers may establish producer verification.
export function evaluateExtraHoursConfirmation({ request, records = [] }, { producerContractVerified = false } = {}) {
  if (!request || !validId(request._id) || !validId(request.studentId)
      || records.some(record => !validId(record._id) || !sameId(record.studentId, request.studentId)
        || !sameId(record.extraHoursRequestId, request._id))) {
    return result('BLOCKED', [reason('RECORD_LINKAGE_INVALID', 'Settlement evidence has invalid ownership or request linkage.')]);
  }
  const settlements = records.filter(record => ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'].includes(record.recordType));
  const successful = settlements.filter(record => record.status === 'SUCCEEDED');
  if (!successful.length) {
    return ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'REFUNDED'].includes(request.settlementStatus)
      ? result('BLOCKED', [reason('SETTLEMENT_RECORD_MISSING', 'The request outcome has no matching completed settlement record.')])
      : result('UNAVAILABLE', [reason('NO_COMPLETED_SETTLEMENT', 'No completed payment or deferred charge is recorded.')]);
  }
  if (successful.length !== 1) {
    return result('BLOCKED', [reason('DUPLICATE_SUCCESSFUL_SETTLEMENTS', 'Conflicting or duplicate completed settlements require reconciliation.')]);
  }
  const record = successful[0];
  const reasons = [];
  if (request.paymentReviewRequired === true) reasons.push(reason('PAYMENT_REVIEW_REQUIRED', 'The settlement requires review. Contact the university before requesting a confirmation.'));
  if (records.some(item => ['REFUND', 'DEFERRED_CHARGE_CANCELLATION'].includes(item.recordType) && item.status === 'PENDING')) {
    reasons.push(reason('REVERSAL_PENDING', 'A pending reversal requires reconciliation before a document can be issued.'));
  }
  if (settlements.some(item => item.status === 'PENDING')) {
    reasons.push(reason('PENDING_SETTLEMENT_CONFLICT', 'Another financial operation is still pending.'));
  }
  if (records.some(item => ['REFUND', 'DEFERRED_CHARGE_CANCELLATION'].includes(item.recordType)
      && item.status === 'SUCCEEDED' && sameId(item.reversesRecordId, record._id))) {
    reasons.push(reason('SETTLEMENT_REVERSED', 'The settlement has a successful reversal; a current confirmation cannot be issued.'));
  }
  // An unlinked successful reversal cannot safely be dismissed as unrelated.
  if (records.some(item => ['REFUND', 'DEFERRED_CHARGE_CANCELLATION'].includes(item.recordType)
      && item.status === 'SUCCEEDED' && !sameId(item.reversesRecordId, record._id))) {
    reasons.push(reason('REVERSAL_LINKAGE_UNRESOLVED', 'Successful reversal evidence requires reconciliation.'));
  }
  if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED') {
    reasons.push(reason('REQUEST_OUTCOME_INCONSISTENT', 'The request is not an active Coordinator-approved settlement.'));
  }
  const paid = record.recordType === 'PAYMENT_ATTEMPT';
  const validMethod = paid ? ['WALLET', 'PAYMENT_GATEWAY'].includes(record.settlementOption)
    : record.settlementOption === 'NEXT_UNIVERSITY_INSTALLMENT';
  if (!validMethod || request.settlementOption !== record.settlementOption
      || request.settlementStatus !== (paid ? 'PAID' : 'DEFERRED_TO_NEXT_INSTALLMENT')) {
    reasons.push(reason('SETTLEMENT_OUTCOME_MISMATCH', 'The financial method and request settlement outcome do not agree.'));
  }
  if (request.paymentChoice !== (paid ? 'PAY_NOW' : 'PAY_LATER') || !validDate(request.paymentChoiceConfirmedAt)) {
    reasons.push(reason('CONFIRMED_CHOICE_MISMATCH', 'The confirmed payment choice does not match the financial outcome.'));
  }
  if (!Number.isFinite(record.amount) || record.amount <= 0) {
    reasons.push(reason('INVALID_SETTLEMENT_AMOUNT', 'A positive, finite recorded settlement amount is required.'));
  }
  const exact = value => Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100))
    && Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6;
  if (!exact(record.amount) || !exact(request.approvedTotalCost) || record.amount !== request.approvedTotalCost) {
    reasons.push(reason('APPROVED_AMOUNT_MISMATCH', 'An exact settlement matching the approved amount is required.'));
  }
  if (record.currency !== 'EGP') {
    reasons.push(reason('SETTLEMENT_CURRENCY_UNCONFIRMED', 'Authoritative settlement currency is unavailable.'));
  }
  if (!validDate(record.occurredAt)) {
    reasons.push(reason('INVALID_SETTLEMENT_TIMESTAMP', 'An authoritative settlement timestamp is required.'));
  }
  if (validDate(record.occurredAt) && validDate(request.paymentChoiceConfirmedAt)
      && record.occurredAt < request.paymentChoiceConfirmedAt) reasons.push(reason('SETTLEMENT_DATE_MISMATCH', 'Settlement cannot precede the confirmed payment choice.'));
  if (!validReference(paid ? record.transactionReference : record.installmentReference)) {
    reasons.push(reason(paid ? 'TRANSACTION_REFERENCE_REQUIRED' : 'INSTALLMENT_REFERENCE_REQUIRED',
      paid ? 'A valid recorded transaction reference is required.' : 'An authoritative related installment reference is required.'));
  }
  if (producerContractVerified !== true) {
    reasons.push(reason('PRODUCER_CONTRACT_UNVERIFIED', 'The completed settlement could not be verified. Contact the university for assistance.'));
  }
  if (reasons.length) return result('BLOCKED', reasons);
  return paid ? result('AVAILABLE', [], 'PAID_RECEIPT', {
    amount: record.amount, currency: record.currency, paymentMethod: record.settlementOption,
    transactionReference: record.transactionReference, settlementDate: record.occurredAt.toISOString(),
  }) : result('AVAILABLE', [], 'DEFERRED_CONFIRMATION', {
    amountDue: record.amount, currency: record.currency, installmentReference: record.installmentReference,
    confirmationDate: record.occurredAt.toISOString(),
  });
}
