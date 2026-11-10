import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { confirmationRequestIdSchema } from '../validation/extraHoursConfirmationSchema.js';
import { evaluateExtraHoursConfirmation } from './extraHoursConfirmationPolicy.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const same = (a, b) => a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();
const date = value => value instanceof Date && Number.isFinite(value.getTime());
async function readSnapshot(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: 'snapshot' }, readPreference: 'primary', writeConcern: { w: 'majority' },
    });
  } finally { await session.endSession(); }
}

// All reads use one snapshot, with no writes or external calls. A concurrent
// reversal cannot create a document assembled from inconsistent evidence.
export function createExtraHoursConfirmationService({ requests = ExtraHoursRequest, financialRecords = ExtraHoursFinancialRecord,
  charges = InstallmentDeferredCharge, installments = StudentInstallment, runRead = readSnapshot,
  paymentVerifier = null } = {}) {
  return {
    async get({ requestId, studentId }) {
      if (!confirmationRequestIdSchema.safeParse(requestId).success) fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      if (!confirmationRequestIdSchema.safeParse(studentId).success) fail(403, 'FORBIDDEN', 'An authenticated student identity is required.');
      return runRead(async session => {
        const request = await requests.findOne({ _id: requestId, studentId })
          .select('_id studentId academicTermId approvedTotalCost requestStatus coordinatorDecision paymentChoice paymentChoiceConfirmedAt settlementStatus settlementOption paymentReviewRequired').session(session).lean();
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
        const records = await financialRecords.find({ studentId, extraHoursRequestId: requestId,
          recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] },
        }).select('_id studentId extraHoursRequestId recordType status settlementOption amount currency transactionReference installmentReference installmentDueDate deferredChargeReference occurredAt reversesRecordId').session(session).lean();
        const completed = records.filter(row => ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'].includes(row.recordType) && row.status === 'SUCCEEDED');
        let verified = false, charge = null;
        if (completed.length === 1) {
          const record = completed[0];
          if (record.recordType === 'DEFERRED_CHARGE') {
            charge = await charges.findOne({ studentId, extraHoursRequestId: requestId }).session(session).lean();
            const installment = charge && await installments.findOne({ _id: charge.installmentId, studentId,
              academicTermId: request.academicTermId }).session(session).lean();
            verified = !!(charge && installment && same(charge.studentId, studentId) && same(charge.extraHoursRequestId, requestId)
              && same(charge._id, record.deferredChargeReference) && charge.postingKey === `extra-hours:${requestId.toLowerCase()}`
              && charge.status === 'OUTSTANDING' && charge.currency === 'EGP' && installment.currency === charge.currency
              && same(installment.studentId, studentId) && same(installment.academicTermId, request.academicTermId)
              && installment.reference === record.installmentReference && date(installment.dueAt) && date(record.installmentDueDate)
              && installment.dueAt.getTime() === record.installmentDueDate.getTime()
              && Number.isSafeInteger(charge.amountPiasters) && charge.amountPiasters > 0
              && Math.abs(record.amount * 100 - charge.amountPiasters) <= 1e-6);
            // Req92 currency is persisted on the actual charge, not the legacy ledger.
            if (verified && (record.currency == null || record.currency === charge.currency)) record.currency = charge.currency;
            else verified = false;
          } else if (paymentVerifier) {
            // The normal router supplies the Req91 verifier. All evidence must
            // match independent payment facts within this same snapshot.
            const proof = await paymentVerifier.verify({ request, record, session });
            verified = !!(proof?.verified === true && same(proof.recordId, record._id) && same(proof.studentId, studentId)
              && same(proof.requestId, requestId) && proof.currency === record.currency
              && Number.isSafeInteger(proof.amountPiasters) && proof.amountPiasters > 0
              && Math.abs(record.amount * 100 - proof.amountPiasters) <= 1e-6
              && proof.paymentMethod === record.settlementOption && proof.transactionReference === record.transactionReference
              && date(proof.settledAt) && date(record.occurredAt) && proof.settledAt.getTime() === record.occurredAt.getTime());
          }
        }
        const result = { requestId: String(request._id), ...evaluateExtraHoursConfirmation({ request, records }, { producerContractVerified: verified }) };
        if (result.status === 'AVAILABLE') {
          result.document.reference = String(completed[0]._id);
          if (result.documentType === 'DEFERRED_CONFIRMATION') {
            result.document.deferredChargeReference = String(charge._id);
            result.document.installmentDueDate = completed[0].installmentDueDate.toISOString();
          }
        }
        return result;
      });
    },
  };
}
