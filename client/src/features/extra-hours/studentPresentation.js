export const studentStatus = value => typeof value === 'string' ? value.toLowerCase() : '';
export const studentCost = value => Number.isFinite(value) && value > 0
  ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 20 }).format(value)
  : 'Not approved';
export const studentTerm = value => {
  if (!value) return 'Academic term unavailable';
  const match = value.match(/^(\d{4}\/\d{4})\s+(WINTER|SPRING|SUMMER)$/i);
  return match ? `${match[2][0].toUpperCase()}${match[2].slice(1).toLowerCase()} ${match[1]}` : value;
};
export const paymentTiming = value => value === 'PAY_LATER' ? 'Next university installment' : value === 'PAY_NOW' ? 'Pay Now' : 'Not selected';

export function studentPaymentLinks(item) {
  const active = item.requestStatus === 'SUBMITTED' && item.coordinatorDecision === 'APPROVED'
    && !['CANCELLED', 'REFUNDED', 'FAILED', 'PAID'].includes(item.settlementStatus);
  return { choice: active && item.choiceAvailable === true, deferral: active && item.deferralReviewAvailable === true };
}

export function studentRequestMessage(item) {
  if (item.paymentReviewRequired) return 'Payment requires review. Extra-hours authorization is paused; do not make another payment.';
  if (item.requestStatus === 'CANCELLED') return 'This request was cancelled. No payment action is available.';
  if (item.requestStatus === 'WITHDRAWN') return 'This request was withdrawn. No payment action is available.';
  if (item.coordinatorDecision === 'PENDING') return 'Awaiting the Coordinator’s decision. Request details and payment options become available after approval.';
  if (item.coordinatorDecision === 'REJECTED') return 'This request was not approved. Contact your Advisor if you need assistance.';
  const messages = {
    REFUNDED: 'The payment was refunded. No further payment action is available.',
    CANCELLED: 'Settlement was cancelled. No payment action is available.',
    FAILED: 'Payment was unsuccessful. Contact the university for assistance.',
    PAID: 'Payment received. No additional payment is needed.',
    DEFERRED_TO_NEXT_INSTALLMENT: 'Recorded for your next installment. Review the installment details for confirmation.',
    AWAITING_PAYMENT_CHOICE: 'Choose when to pay. Selecting a timing option alone does not activate extra hours.',
    PAYMENT_PENDING: 'Payment or installment confirmation is pending. Extra hours require confirmed settlement.',
  };
  return messages[item.settlementStatus] ?? 'Review the request details for the latest decision and payment status.';
}

export function studentCoordinatorNote(note) {
  // These exact strings are development fixture annotations, not Coordinator guidance.
  return ['Fictional approved two-hour evaluation charge.', 'Fictional Coordinator decision for filter and candidate evaluation.'].includes(note?.trim()) ? null : note;
}

export const studentConfirmationAvailable = (requestStatus, decision, settlement, reviewRequired) =>
  studentStatus(requestStatus) === 'submitted' && studentStatus(decision) === 'approved'
  && ['paid', 'deferred_to_next_installment'].includes(studentStatus(settlement)) && reviewRequired !== true;
