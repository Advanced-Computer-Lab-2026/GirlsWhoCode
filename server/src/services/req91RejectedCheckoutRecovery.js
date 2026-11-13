import { createHash } from 'node:crypto';

const reject = () => { throw new Error('RECOVERY_PREFLIGHT_REFUSED'); };
const same = (a, b) => String(a) === String(b);
export const recoveryDigest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Operator-only planning; never called by payment initiation or webhook routes.
// Scope must be supplied from a reviewed authorization, not from a student body.
export function planRejectedCheckoutRecovery({ scope, state, remote, preparedAt }) {
  const at = new Date(preparedAt);
  const request = state.request, attempt = state.attempts?.[0], record = state.records?.[0];
  if (!Number.isFinite(at.getTime()) || state.attempts?.length !== 1 || state.records?.length !== 1 || state.evidenceCount !== 0
      || !request || !attempt || !record || remote.accountId !== scope.accountId
      || remote.sessionCount !== 0 || remote.paymentIntentCount !== 0 || remote.chargeCount !== 0 || remote.linkedEventCount !== 0) reject();
  if (!same(request._id, scope.requestId) || !same(request.studentId, scope.studentId)
      || !same(request.academicTermId, scope.termId) || request.requestStatus !== 'SUBMITTED'
      || request.coordinatorDecision !== 'APPROVED' || request.paymentChoice !== 'PAY_NOW'
      || !Number.isFinite(new Date(request.paymentChoiceConfirmedAt || '').getTime())
      || request.settlementStatus !== 'PAYMENT_PENDING' || request.settlementOption !== 'PAYMENT_GATEWAY'
      || request.paymentReviewRequired || request.approvedTotalCost * 100 !== scope.amountPiasters) reject();
  if (!same(attempt._id, scope.attemptId) || !same(attempt.requestId, scope.requestId)
      || !same(attempt.studentId, scope.studentId) || !same(attempt.academicTermId, scope.termId)
      || attempt.provider !== 'STRIPE' || attempt.merchantId !== scope.accountId || attempt.status !== 'UNKNOWN'
      || attempt.amountPiasters !== scope.amountPiasters || attempt.currency !== 'EGP'
      || attempt.creationKey !== `gwc-checkout-${scope.attemptId}` || attempt.reconciliationRequired
      || attempt.reconciliationReason || attempt.providerOrderId || attempt.providerIntentionId || attempt.checkoutUrl
      || attempt.transactionReference || attempt.verifiedAt || attempt.conflictingTransactionReference
      || attempt.processedEventIds?.length || !(attempt.createdAt instanceof Date)
      || at < attempt.createdAt || at - attempt.createdAt >= 22 * 3600000) reject();
  if (!same(record._id, scope.recordId) || !same(attempt.recordId, record._id)
      || !same(record.extraHoursRequestId, scope.requestId) || !same(record.studentId, scope.studentId)
      || record.recordType !== 'PAYMENT_ATTEMPT' || record.status !== 'PENDING'
      || record.settlementOption !== 'PAYMENT_GATEWAY' || record.amount * 100 !== scope.amountPiasters
      || record.currency !== 'EGP' || record.transactionReference) reject();
  return {
    scope, preparedAt: at.toISOString(), snapshotDigest: recoveryDigest(state),
    update: { creationKey: `gwc-checkout-${scope.attemptId}-dashboard-methods-v1`,
      expiresAt: new Date(at.getTime() + 3600000).toISOString(), updatedAt: at.toISOString() },
  };
}

export async function applyRejectedCheckoutRecovery({ approvedPlan, scope, readState, readRemote, collection, session, now = new Date() }) {
  if (now - new Date(approvedPlan.preparedAt) < 0 || now - new Date(approvedPlan.preparedAt) > 10 * 60000) reject();
  const state = await readState(session), remote = await readRemote(state);
  const current = planRejectedCheckoutRecovery({ scope, state, remote, preparedAt: approvedPlan.preparedAt });
  if (recoveryDigest(current) !== recoveryDigest(approvedPlan)) reject();
  const attempt = state.attempts[0];
  const result = await collection.updateOne({ _id: attempt._id, status: 'UNKNOWN', creationKey: attempt.creationKey,
    updatedAt: attempt.updatedAt, providerOrderId: { $exists: false }, transactionReference: { $exists: false },
    verifiedAt: { $exists: false }, checkoutUrl: { $exists: false }, reconciliationRequired: { $ne: true } },
  { $set: { ...current.update, expiresAt: new Date(current.update.expiresAt), updatedAt: new Date(current.update.updatedAt) } }, { session });
  if (result.modifiedCount !== 1) reject();
  return current;
}
