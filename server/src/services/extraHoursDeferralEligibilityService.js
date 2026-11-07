import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { deferralRequestIdSchema } from '../validation/extraHoursDeferralSchema.js';
import { evaluateExtraHoursDeferralEligibility } from './extraHoursDeferralEligibilityPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function createExtraHoursDeferralEligibilityService({ requests = ExtraHoursRequest, financialRecords = ExtraHoursFinancialRecord } = {}) {
  return {
    async get({ requestId, studentId }) {
      if (!deferralRequestIdSchema.safeParse(requestId).success) {
        fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      }
      if (!deferralRequestIdSchema.safeParse(studentId).success) {
        fail(403, 'FORBIDDEN', 'An authenticated student identity is required.');
      }
      const request = await requests.findOne({ _id: requestId, studentId })
        .select('_id requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus settlementOption')
        .lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
      const existing = await financialRecords.findOne({
        studentId, extraHoursRequestId: requestId,
        recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] },
        status: { $in: ['PENDING', 'SUCCEEDED'] },
      }).select('_id').lean();
      return {
        requestId: String(request._id),
        ...evaluateExtraHoursDeferralEligibility(request, { hasConflictingSettlement: existing != null }),
      };
    },
  };
}
