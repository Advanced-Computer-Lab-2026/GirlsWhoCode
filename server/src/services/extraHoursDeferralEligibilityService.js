import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { deferralRequestIdSchema } from '../validation/extraHoursDeferralSchema.js';
import { evaluateExtraHoursDeferralEligibility } from './extraHoursDeferralEligibilityPolicy.js';
import { createInstallmentBillingService } from './installmentBillingService.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function createExtraHoursDeferralEligibilityService({ requests = ExtraHoursRequest, financialRecords = ExtraHoursFinancialRecord,
  billing = createInstallmentBillingService() } = {}) {
  return {
    async get({ requestId, studentId }) {
      if (!deferralRequestIdSchema.safeParse(requestId).success) {
        fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      }
      if (!deferralRequestIdSchema.safeParse(studentId).success) {
        fail(403, 'FORBIDDEN', 'An authenticated student identity is required.');
      }
      const request = await requests.findOne({ _id: requestId, studentId })
        .select('_id academicTermId requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus settlementOption paymentReviewRequired')
        .lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
      const existing = await financialRecords.findOne({
        studentId, extraHoursRequestId: requestId,
        recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] },
        status: { $in: ['PENDING', 'SUCCEEDED'] },
      }).select('_id recordType status amount currency settlementOption installmentReference installmentDueDate deferredChargeReference').lean();
      const data = {
        requestId: String(request._id),
        ...evaluateExtraHoursDeferralEligibility(request, { hasConflictingSettlement: existing != null }),
        installmentAvailable: false, postingVerified: false, deferredCharge: null,
      };
      const calendarDate = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
      if (data.status === 'BLOCKED' && deferralRequestIdSchema.safeParse(String(request.academicTermId)).success) {
        const installment = await billing.nextInstallment({ studentId, academicTermId: String(request.academicTermId) });
        if (installment) {
          data.installmentReference = installment.reference;
          data.installmentDueDate = calendarDate(installment.dueAt);
          data.installmentAvailable = true;
          data.blockingReasons = data.blockingReasons.filter(reason => !['NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED', 'DEFERRAL_EXECUTION_NOT_ENABLED'].includes(reason.code));
          data.status = 'READY';
          data.readyForConfirmation = true;
          data.confirmationEnabled = true;
        }
      }
      if (request.requestStatus === 'SUBMITTED' && request.coordinatorDecision === 'APPROVED'
          && request.paymentReviewRequired !== true
          && request.paymentChoice === 'PAY_LATER' && request.paymentChoiceConfirmedAt instanceof Date
          && Number.isFinite(request.paymentChoiceConfirmedAt.getTime())
          && request.settlementStatus === 'DEFERRED_TO_NEXT_INSTALLMENT' && request.settlementOption === 'NEXT_UNIVERSITY_INSTALLMENT'
          && existing?.recordType === 'DEFERRED_CHARGE' && existing.status === 'SUCCEEDED' && existing.deferredChargeReference) {
        const charge = await billing.readDeferredCharge({ studentId, requestId });
        const operations = await financialRecords.countDocuments({ studentId, extraHoursRequestId: requestId,
          recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } });
        if (operations === 1 && charge && charge.reference === existing.deferredChargeReference
            // Legacy Req92 ledgers omitted currency; the linked charge remains
            // authoritative. Explicitly conflicting currencies are never verified.
            && (existing.currency == null || existing.currency === 'EGP')
            && charge.installmentReference === existing.installmentReference && existing.settlementOption === 'NEXT_UNIVERSITY_INSTALLMENT'
            && charge.currency === 'EGP' && charge.outstanding && charge.amountPiasters === data.approvedAmountPiasters
            && Number.isFinite(existing.amount) && existing.amount > 0
            && Number.isSafeInteger(charge.amountPiasters)
            && Math.abs(existing.amount * 100 - charge.amountPiasters) <= 1e-6
            && Math.round(existing.amount * 100) === charge.amountPiasters
            && charge.dueAt instanceof Date && existing.installmentDueDate instanceof Date
            && charge.dueAt.getTime() === existing.installmentDueDate.getTime()) {
          data.postingVerified = true;
          data.deferredCharge = { reference: charge.reference, amountPiasters: charge.amountPiasters, currency: 'EGP' };
          data.installmentReference = charge.installmentReference;
          data.installmentDueDate = calendarDate(charge.dueAt);
        }
      }
      return data;
    },
  };
}
