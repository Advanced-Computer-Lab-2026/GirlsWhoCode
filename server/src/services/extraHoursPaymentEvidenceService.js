import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
const date = value => value instanceof Date && Number.isFinite(value.getTime());
// Compatible with Req94's trusted paymentVerifier interface; mount there after
// its separate branch is integrated. Reads must use the caller's snapshot.
export const extraHoursPaymentVerifier = {
  // Historical receipts prove a specific payment event, not the request's
  // present settlement state. Refunds do not invalidate the original evidence.
  async verifyHistorical({ request, record, session }) {
    const proof = await ExtraHoursPaymentEvidence.findOne({ requestId: request._id, studentId: request.studentId,
      academicTermId: request.academicTermId, recordId: record._id, blocked: { $ne: true } }).session(session).lean();
    if (!proof || record.recordType !== 'PAYMENT_ATTEMPT' || record.status !== 'SUCCEEDED'
        || proof.currency !== 'EGP' || record.currency !== 'EGP'
        || !Number.isSafeInteger(proof.amountPiasters) || proof.amountPiasters <= 0
        || !Number.isFinite(record.amount) || Math.abs(record.amount * 100 - proof.amountPiasters) > 1e-6
        || proof.paymentMethod !== record.settlementOption
        || !['WALLET', 'PAYMENT_GATEWAY'].includes(proof.paymentMethod)
        || typeof proof.transactionReference !== 'string' || !proof.transactionReference.trim()
        || proof.transactionReference !== record.transactionReference
        || !date(record.occurredAt) || !date(proof.verifiedAt)
        || proof.verifiedAt.getTime() !== record.occurredAt.getTime()) return null;
    if (proof.paymentMethod === 'PAYMENT_GATEWAY') {
      if (!['PAYMOB', 'STRIPE'].includes(proof.provider) || !await ExtraHoursGatewayAttempt.exists({
        requestId: request._id, studentId: request.studentId, recordId: record._id, status: 'SUCCEEDED',
        ...(proof.provider === 'STRIPE' ? { provider: 'STRIPE' } : {}),
        merchantId: proof.merchantId, providerOrderId: proof.providerOrderId,
        transactionReference: proof.transactionReference, amountPiasters: proof.amountPiasters,
        currency: proof.currency, reconciliationRequired: { $ne: true },
      }).session(session)) return null;
    } else if (proof.provider !== 'INTERNAL_WALLET') return null;
    return { verified: true, recordId: String(record._id), studentId: String(request.studentId),
      requestId: String(request._id), currency: proof.currency, amountPiasters: proof.amountPiasters,
      paymentMethod: proof.paymentMethod, transactionReference: proof.transactionReference,
      settledAt: proof.verifiedAt };
  },
  async verify({ request, record, session }) {
    const proof = await ExtraHoursPaymentEvidence.findOne({ requestId: request._id, studentId: request.studentId,
      academicTermId: request.academicTermId, recordId: record._id, blocked: { $ne: true } }).session(session).lean();
    if (!proof || !Number.isSafeInteger(proof.amountPiasters) || proof.amountPiasters <= 0 || proof.currency !== 'EGP'
        || record.status !== 'SUCCEEDED' || record.recordType !== 'PAYMENT_ATTEMPT' || record.currency !== proof.currency
        || record.settlementOption !== proof.paymentMethod || record.transactionReference !== proof.transactionReference
        || Math.abs(record.amount * 100 - proof.amountPiasters) > 1e-6 || !Number.isFinite(record.amount)
        || !date(record.occurredAt) || !date(proof.verifiedAt) || record.occurredAt.getTime() !== proof.verifiedAt.getTime()) return null;
    const active = await ExtraHoursRequest.exists({ _id: request._id, studentId: request.studentId, academicTermId: proof.academicTermId,
      requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW', settlementStatus: 'PAID',
      settlementOption: proof.paymentMethod, approvedTotalCost: proof.amountPiasters / 100, paymentReviewRequired: { $ne: true } }).session(session);
    const operations = await ExtraHoursFinancialRecord.countDocuments({ studentId: request.studentId, extraHoursRequestId: request._id,
      recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] },
      status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(session);
    if (!active || operations !== 1) return null;
    if (proof.paymentMethod === 'PAYMENT_GATEWAY') {
      if (!['PAYMOB', 'STRIPE'].includes(proof.provider) || !await ExtraHoursGatewayAttempt.exists({ requestId: request._id, studentId: request.studentId,
        recordId: record._id, status: 'SUCCEEDED', ...(proof.provider === 'STRIPE' ? { provider: 'STRIPE' } : {}), merchantId: proof.merchantId, providerOrderId: proof.providerOrderId,
        transactionReference: proof.transactionReference, amountPiasters: proof.amountPiasters, currency: proof.currency,
        reconciliationRequired: { $ne: true } }).session(session)) return null;
    } else if (proof.paymentMethod !== 'WALLET' || proof.provider !== 'INTERNAL_WALLET') return null;
    return proof ? { verified: true, recordId: String(proof.recordId), studentId: String(proof.studentId),
      requestId: String(proof.requestId), amountPiasters: proof.amountPiasters, currency: proof.currency,
      paymentMethod: proof.paymentMethod, transactionReference: proof.transactionReference, settledAt: proof.verifiedAt } : null;
  },
};
