import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { extraHoursPaymentVerifier } from './extraHoursPaymentEvidenceService.js';

const validId = value => /^[a-f0-9]{24}$/i.test(String(value ?? ''));
const same = (a, b) => a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
const cents = value => Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100))
  && Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6;
const unavailable = () => ({ status: 'UNAVAILABLE', downloadAvailable: false, documentType: null, document: null });
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
async function readSnapshot(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: 'snapshot' }, readPreference: 'primary', writeConcern: { w: 'majority' },
    });
  } finally { await session.endSession(); }
}

// A historical document belongs to a specific immutable financial event, never
// the request's latest settlement. No writes, no stored PDFs, no trust in the UI.
export function createExtraHoursHistoricalDocumentService({
  requests = ExtraHoursRequest, financialRecords = ExtraHoursFinancialRecord,
  paymentVerifier = extraHoursPaymentVerifier, runRead = readSnapshot,
} = {}) {
  return {
    async get({ requestId, recordId, studentId }) {
      if (!validId(requestId) || !validId(recordId)) fail(400, 'VALIDATION_ERROR', 'A valid request and record are required.');
      if (!validId(studentId)) fail(403, 'FORBIDDEN', 'An authenticated student is required.');
      return runRead(async session => {
        const request = await requests.findOne({ _id: requestId, studentId })
          .select('_id studentId academicTermId').session(session).lean();
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Financial record unavailable.');
        const rows = await financialRecords.find({ extraHoursRequestId: requestId, studentId,
          recordType: { $in: ['PAYMENT_ATTEMPT', 'REFUND'] }, status: 'SUCCEEDED' })
          .select('_id studentId extraHoursRequestId recordType status settlementOption amount currency transactionReference occurredAt reversesRecordId').session(session).lean();
        const target = rows.find(row => same(row._id, recordId));
        if (!target) return unavailable();
        // A reversal with no owned original payment is not trustworthy.
        if (rows.some(row => row.recordType === 'REFUND' && !rows.some(paymentRow =>
          paymentRow.recordType === 'PAYMENT_ATTEMPT' && same(paymentRow._id, row.reversesRecordId)))) return unavailable();
        const payment = target.recordType === 'PAYMENT_ATTEMPT' ? target : rows.find(row => same(row._id, target.reversesRecordId));
        if (!payment || payment.recordType !== 'PAYMENT_ATTEMPT' || payment.status !== 'SUCCEEDED'
            || !same(payment.studentId, studentId) || !same(payment.extraHoursRequestId, requestId)
            || !cents(payment.amount) || payment.currency !== 'EGP' || !validDate(payment.occurredAt)
            || !['WALLET', 'PAYMENT_GATEWAY'].includes(payment.settlementOption)) return unavailable();
        const proof = await paymentVerifier?.verifyHistorical?.({ request, record: payment, session });
        if (proof?.verified !== true || !same(proof.recordId, payment._id) || !same(proof.studentId, studentId)
            || !same(proof.requestId, requestId) || proof.currency !== 'EGP'
            || !Number.isSafeInteger(proof.amountPiasters) || Math.abs(payment.amount * 100 - proof.amountPiasters) > 1e-6
            || proof.paymentMethod !== payment.settlementOption || proof.transactionReference !== payment.transactionReference
            || !validDate(proof.settledAt) || proof.settledAt.getTime() !== payment.occurredAt.getTime()) return unavailable();
        const reversals = rows.filter(row => row.recordType === 'REFUND' && same(row.reversesRecordId, payment._id));
        // Refuse unresolved or inconsistent reversal evidence, not the historical payment itself.
        if (reversals.length > 1 || reversals.some(row => !cents(row.amount) || row.currency !== 'EGP'
            || row.amount !== payment.amount || !validDate(row.occurredAt) || row.occurredAt < payment.occurredAt
            || !same(row.studentId, studentId))) return unavailable();
        const refund = reversals[0] ?? null;
        if (target.recordType === 'REFUND' && (!refund || !same(target._id, refund._id))) return unavailable();
        const base = { requestId: String(request._id), recordId: String(target._id), status: 'AVAILABLE',
          downloadAvailable: true, document: { reference: String(target._id), amount: payment.amount,
            currency: 'EGP', paymentMethod: payment.settlementOption, transactionReference: payment.transactionReference,
            settlementDate: payment.occurredAt.toISOString(), paymentRecordId: String(payment._id),
            refunded: !!refund, refundReference: refund?.transactionReference ?? null,
            refundDate: refund?.occurredAt.toISOString() ?? null } };
        if (target.recordType === 'REFUND') return { ...base, documentType: 'REFUND_CONFIRMATION', document: {
          ...base.document, amount: refund.amount, refundRecordId: String(refund._id),
        } };
        return { ...base, documentType: 'HISTORICAL_PAID_RECEIPT' };
      });
    },
  };
}
