import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';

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
  if (!(unconfirmed && request.settlementStatus === 'AWAITING_PAYMENT_CHOICE')
      && !(confirmed && request.settlementStatus === 'PAYMENT_PENDING')) {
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

export function createExtraHoursPaymentChoiceService({ requests = ExtraHoursRequest, now = () => new Date() } = {}) {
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
      if (request.paymentChoice != null) {
        if (request.paymentChoice !== choice) fail(409, 'CHOICE_CONFLICT', 'A different payment choice has already been confirmed.');
        return present(request);
      }
      const confirmedAt = now();
      const updated = await requests.findOneAndUpdate({
        _id: requestId, studentId,
        requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
        approvedTotalCost: request.approvedTotalCost,
        settlementStatus: 'AWAITING_PAYMENT_CHOICE',
        paymentChoice: null, paymentChoiceConfirmedAt: null,
      }, {
        $set: { paymentChoice: choice, paymentChoiceConfirmedAt: confirmedAt, settlementStatus: 'PAYMENT_PENDING' },
        $push: { statusHistory: {
          eventType: 'PAYMENT_CHOICE_CONFIRMED', value: choice,
          changedByUserId: userId, changedAt: confirmedAt,
          note: 'Payment timing confirmed; no financial transaction or hours activation performed.',
        } },
      }, { returnDocument: 'after', runValidators: true }).lean();
      if (updated) return present(updated);
      const current = await load(requestId, studentId);
      if (current.paymentChoice === choice) return present(current);
      fail(409, 'CHOICE_CONFLICT', 'The request changed. Refresh before continuing.');
    },
  };
}
