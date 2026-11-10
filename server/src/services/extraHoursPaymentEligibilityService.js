import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { paymentEligibilityIdSchema } from '../validation/extraHoursPaymentEligibilitySchema.js';
import { evaluateExtraHoursPaymentEligibility } from './extraHoursPaymentEligibilityPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function createExtraHoursPaymentEligibilityService({ requests = ExtraHoursRequest } = {}) {
  return {
    async get({ requestId, studentId }) {
      if (!paymentEligibilityIdSchema.safeParse(requestId).success) {
        fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      }
      if (!paymentEligibilityIdSchema.safeParse(studentId).success) {
        fail(403, 'FORBIDDEN', 'An authenticated student identity is required.');
      }
      const request = await requests.findOne({ _id: requestId, studentId })
        .select('_id requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus')
        .lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
      return { requestId: String(request._id), ...evaluateExtraHoursPaymentEligibility(request) };
    },
  };
}
