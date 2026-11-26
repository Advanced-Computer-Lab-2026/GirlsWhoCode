import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

export function ensureExtraHoursPaymentChoiceEligible(request) {
  if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
  if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED') {
    fail(409, 'REQUEST_NOT_APPROVED', 'An active Coordinator-approved request is required.');
  }
  if (!Number.isFinite(request.approvedTotalCost) || request.approvedTotalCost <= 0) {
    fail(409, 'INVALID_APPROVED_COST', 'A valid approved cost is required.');
  }
  const unconfirmed = request.paymentChoice == null && request.paymentChoiceConfirmedAt == null;
  const confirmed = ['PAY_NOW', 'PAY_LATER'].includes(request.paymentChoice)
    && request.paymentChoiceConfirmedAt != null;
  if (request.paymentReviewRequired === true || ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'REFUNDED'].includes(request.settlementStatus)
      || !((unconfirmed && request.settlementStatus === 'AWAITING_PAYMENT_CHOICE')
        || (confirmed && ['PAYMENT_PENDING', 'FAILED', 'CANCELLED'].includes(request.settlementStatus)))) {
    fail(409, 'CHOICE_UNAVAILABLE', 'This request is no longer available for payment choice.');
  }
}

function present(request) {
  return {
    requestId: String(request._id),
    approvedTotalCost: request.approvedTotalCost,
    settlementStatus: request.settlementStatus,
    paymentChoice: request.paymentChoice ?? null,
    paymentChoiceConfirmedAt: request.paymentChoiceConfirmedAt ?? null,
  };
}

export function createExtraHoursPaymentChoiceService({
  requests = ExtraHoursRequest, gatewayAttempts = ExtraHoursGatewayAttempt,
  records = ExtraHoursFinancialRecord, evidence = ExtraHoursPaymentEvidence, now = () => new Date(),
} = {}) {
  async function ensureNoUnresolvedSettlement(requestId, studentId, request) {
    const unsettled = await records.exists({ extraHoursRequestId: requestId, studentId,
      recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } });
    if (unsettled || await evidence.exists({ requestId, studentId })) fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'An existing payment or installment operation must be resolved before changing payment timing.');
    const attempts = await gatewayAttempts.find({ requestId, studentId }).lean();
    if (attempts.some(attempt => !['FAILED', 'CANCELLED', 'EXPIRED'].includes(attempt.status)
        || attempt.provider !== 'STRIPE' || attempt.reconciliationRequired === true || !(attempt.verifiedAt instanceof Date)
        || !Number.isFinite(attempt.verifiedAt.getTime()) || !attempt.providerOrderId)) {
      fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Confirm that the existing Stripe checkout is closed and unpaid before changing payment timing.');
    }
    if (request.settlementOption != null && request.settlementOption !== 'PAYMENT_GATEWAY') {
      fail(409, 'PAYMENT_STATE_CONFLICT', 'The request is already reserved for a different settlement.');
    }
    if (request.settlementOption === 'PAYMENT_GATEWAY' && !attempts.length) {
      fail(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'The gateway reservation has no verifiable payment attempt.');
    }
  }
  async function load(requestId, studentId) {
    // Ownership is part of every read and write, including the race fallback.
    const request = await requests.findOne({ _id: requestId, studentId }).lean();
    ensureExtraHoursPaymentChoiceEligible(request);
    return request;
  }
  return {
    async get({ requestId, studentId }) {
      return present(await load(requestId, studentId));
    },
    async confirm({ requestId, studentId, userId, choice }) {
      if (!['PAY_NOW', 'PAY_LATER'].includes(choice)) fail(400, 'INVALID_CHOICE', 'Choose Pay Now or Pay Later.');
      const request = await load(requestId, studentId);
      // Reconfirming the same choice is idempotent; it is never another charge.
      // A closed, unsuccessful Stripe attempt can leave a gateway reservation
      // even when the student chooses Pay Now again (to switch to Wallet).
      const clearingClosedGateway = request.paymentChoice === choice && request.settlementOption === 'PAYMENT_GATEWAY';
      if (request.paymentChoice === choice && !clearingClosedGateway) return present(request);
      // The original choice (and a changed choice) is a preference, not settlement.
      // Inspect financial reservations before changing it, including old Stripe
      // attempts that might otherwise continue accepting payment.
      if (request.paymentChoice != null) {
        await ensureNoUnresolvedSettlement(requestId, studentId, request);
      }
      const confirmedAt = now();
      const changing = request.paymentChoice != null;
      const filter = {
        _id: requestId, studentId,
        requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
        approvedTotalCost: request.approvedTotalCost,
        settlementStatus: request.settlementStatus,
        ...(changing ? { settlementOption: request.settlementOption ?? null } : {}),
        paymentChoice: request.paymentChoice ?? null,
        paymentChoiceConfirmedAt: request.paymentChoiceConfirmedAt ?? null,
      };
      if (request.updatedAt != null) filter.updatedAt = request.updatedAt;
      const updated = await requests.findOneAndUpdate(filter, {
        $set: {
          paymentChoice: choice, paymentChoiceConfirmedAt: confirmedAt,
          settlementStatus: 'PAYMENT_PENDING',
          ...(changing || request.settlementOption != null ? { settlementOption: null } : {}),
        },
        $push: { statusHistory: {
          eventType: 'PAYMENT_CHOICE_CONFIRMED', value: choice,
          changedByUserId: userId, changedAt: confirmedAt,
          note: changing ? 'Payment timing changed; previous financial attempts remain in history.'
            : 'Payment timing confirmed; no financial transaction or hours activation performed.',
        } },
      }, { returnDocument: 'after', runValidators: true }).lean();
      if (updated) return present(updated);
      const current = await load(requestId, studentId);
      // A same-choice retry is successful only if the requested reservation
      // release actually happened. A concurrent writer may still own it.
      if (current.paymentChoice === choice
          && (!clearingClosedGateway || current.settlementOption == null)) return present(current);
      fail(409, 'CHOICE_CONFLICT', 'The request changed. Refresh before continuing.');
    },
  };
}
