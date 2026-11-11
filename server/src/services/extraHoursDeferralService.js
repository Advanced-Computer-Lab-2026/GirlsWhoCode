import { notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { deferralRequestIdSchema } from '../validation/extraHoursDeferralSchema.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
const reference = value => typeof value === 'string' && /^[\x21-\x7e]{1,200}$/.test(value);
function piasters(value) {
  const amount = Math.round(value * 100);
  if (!Number.isFinite(value) || value <= 0 || !Number.isSafeInteger(amount)
      || Math.abs(value * 100 - amount) > 1e-6 || Math.round((amount / 100) * 100) !== amount) {
    fail(409, 'INVALID_APPROVED_AMOUNT', 'An exact positive approved EGP amount is required.');
  }
  return amount;
}
export function deferralStore(session, { notifyStudent = notifyStudentEvent, requests = ExtraHoursRequest, records = ExtraHoursFinancialRecord } = {}) {
  return {
    session,
    request: (id, owner) => requests.findOne({ _id: id, studentId: owner }).session(session).lean(),
    operations: (id, owner) => records.find({ extraHoursRequestId: id, studentId: owner,
      recordType: { $in: ['DEFERRED_CHARGE', 'PAYMENT_ATTEMPT'] }, status: { $in: ['PENDING', 'SUCCEEDED'] },
    }).session(session).lean(),
    async claim(request, userId, at) {
      const result = await requests.updateOne({ _id: request._id, studentId: request.studentId, updatedAt: request.updatedAt,
        requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', approvedTotalCost: request.approvedTotalCost,
        paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: request.paymentChoiceConfirmedAt,
        paymentReviewRequired: { $ne: true },
        settlementStatus: 'PAYMENT_PENDING', settlementOption: null,
      }, { $set: { settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT' },
        $push: { statusHistory: { eventType: 'SETTLEMENT_STATUS', value: 'DEFERRED_TO_NEXT_INSTALLMENT',
          changedByUserId: userId, changedAt: at, note: 'Extra-hours charge posted to the authoritative next installment.' } },
      }, { session, runValidators: true });
      return result.modifiedCount === 1;
    },
    async record(record) {
      await records.create([record], { session });
      await notifyStudent({ studentId: record.studentId, type: 'EXTRA_HOURS_CHARGE_DEFERRED',
        message: 'Your extra-hours charge was added to your next university installment.', entityType: 'ExtraHoursRequest',
        entityId: record.extraHoursRequestId, eventKey: `extra-hours:${record.extraHoursRequestId}:deferred`, session });
    },
  };
}
async function transaction(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(deferralStore(session)), {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    });
  } finally { await session.endSession(); }
}

// Billing is a reviewed same-deployment integration, not an HTTP adapter.
// Both methods MUST use the supplied session, including conditional posting.
// No default implementation exists; missing billing fails before DB access.
export function createExtraHoursDeferralService({ billing = null, runTransaction = transaction, now = () => new Date() } = {}) {
  return {
    async confirm({ requestId, actor }) {
      if (actor?.actor !== 'advising_student' || actor.studentType !== 'ADVISING'
          || !deferralRequestIdSchema.safeParse(actor.id).success || !deferralRequestIdSchema.safeParse(actor.studentId).success) {
        fail(403, 'FORBIDDEN', 'An authenticated Advising Student is required.');
      }
      if (!deferralRequestIdSchema.safeParse(requestId).success) fail(400, 'VALIDATION_ERROR', 'A valid request ID is required.');
      if (billing?.transactional !== true || typeof billing.nextInstallment !== 'function' || typeof billing.postExtraHours !== 'function') {
        fail(503, 'BILLING_UNAVAILABLE', 'Authoritative transactional installment billing is not configured.');
      }
      return runTransaction(async store => {
        const request = await store.request(requestId, actor.studentId);
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
        if (request.paymentReviewRequired === true) fail(409, 'PAYMENT_REVIEW_REQUIRED', 'Payment requires reconciliation before deferral.');
        if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED') fail(409, 'REQUEST_NOT_APPROVED', 'An active approved request is required.');
        if (request.paymentChoice !== 'PAY_LATER' || !validDate(request.paymentChoiceConfirmedAt)) fail(409, 'PAY_LATER_REQUIRED', 'Confirmed Pay Later is required.');
        const amount = piasters(request.approvedTotalCost);
        if (request.settlementStatus !== 'PAYMENT_PENDING' || request.settlementOption != null) fail(409, 'SETTLEMENT_CONFLICT', 'The request is settled or reserved for another operation.');
        if ((await store.operations(requestId, actor.studentId)).length) fail(409, 'SETTLEMENT_CONFLICT', 'Existing financial operations require reconciliation.');
        if (!deferralRequestIdSchema.safeParse(String(request.academicTermId)).success) fail(409, 'TERM_UNAVAILABLE', 'The request has no valid billing term context.');
        const installment = await billing.nextInstallment({ studentId: actor.studentId, academicTermId: String(request.academicTermId), session: store.session });
        if (!installment) fail(409, 'NEXT_INSTALLMENT_MISSING', 'No authoritative upcoming installment is available.');
        if (String(installment.studentId) !== actor.studentId || !reference(installment.reference)
            || installment.currency !== 'EGP' || !validDate(installment.dueAt) || installment.acceptsExtraHours !== true) {
          fail(409, 'INSTALLMENT_INVALID', 'The authoritative installment is unavailable for this charge.');
        }
        const at = now();
        if (!validDate(at)) fail(500, 'DEFERRAL_CLOCK_INVALID', 'Deferral could not be completed.');
        // Claim and posting are invisible until the same transaction commits.
        if (!await store.claim(request, actor.id, at)) fail(409, 'SETTLEMENT_CONFLICT', 'The request changed. Refresh before confirming.');
        const postingKey = `extra-hours:${String(request._id).toLowerCase()}`;
        const posting = await billing.postExtraHours({ studentId: actor.studentId, installmentReference: installment.reference,
          postingKey, amountPiasters: amount, currency: 'EGP', session: store.session });
        if (!posting || posting.postingKey !== postingKey || posting.installmentReference !== installment.reference
            || String(posting.studentId) !== actor.studentId || posting.amountPiasters !== amount
            || posting.currency !== 'EGP' || !reference(posting.reference) || posting.outstanding !== true) {
          fail(409, 'INSTALLMENT_POSTING_INVALID', 'A matching outstanding installment posting could not be established.');
        }
        await store.record({ studentId: actor.studentId, extraHoursRequestId: request._id,
          recordType: 'DEFERRED_CHARGE', status: 'SUCCEEDED', settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT',
          amount: amount / 100, currency: 'EGP', deferredChargeReference: posting.reference, installmentReference: installment.reference,
          installmentDueDate: installment.dueAt, occurredAt: at, createdAt: at });
        return { requestId: String(request._id), settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', amountPiasters: amount,
          currency: 'EGP', installmentReference: installment.reference, installmentDueAt: installment.dueAt.toISOString(),
          deferredChargeReference: posting.reference, confirmedAt: at.toISOString() };
      });
    },
  };
}
