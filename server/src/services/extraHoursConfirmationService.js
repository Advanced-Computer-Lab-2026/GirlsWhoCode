import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { confirmationRequestIdSchema } from '../validation/extraHoursConfirmationSchema.js';
import { evaluateExtraHoursConfirmation } from './extraHoursConfirmationPolicy.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function createExtraHoursConfirmationService({ requests = ExtraHoursRequest, financialRecords = ExtraHoursFinancialRecord } = {}) {
  return {
    async get({ requestId, studentId }) {
      if (!confirmationRequestIdSchema.safeParse(requestId).success) fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      if (!confirmationRequestIdSchema.safeParse(studentId).success) fail(403, 'FORBIDDEN', 'An authenticated student identity is required.');
      const request = await requests.findOne({ _id: requestId, studentId })
        .select('_id studentId requestStatus coordinatorDecision paymentChoice paymentChoiceConfirmedAt settlementStatus settlementOption').lean();
      if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
      const records = await financialRecords.find({
        studentId, extraHoursRequestId: requestId,
        recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] },
      }).select('_id studentId extraHoursRequestId recordType status settlementOption amount currency transactionReference installmentReference occurredAt reversesRecordId').lean();
      // currency is absent from the current schema. It is inspected, never
      // defaulted or treated as proof of an agreed producer contract.
      return { requestId: String(request._id), ...evaluateExtraHoursConfirmation({ request, records }, { producerContractVerified: false }) };
    },
  };
}
