import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { amountPiasters } from './extraHoursPolicy.js';
import { gatewayPaymentIdSchema } from '../validation/extraHoursGatewayPaymentSchema.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
const validReference = value => typeof value === 'string' && /^[\x21-\x7e]{1,200}$/.test(value);
const sameId = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
function authenticate(actor) {
  if (actor?.actor !== 'advising_student' || actor.studentType !== 'ADVISING'
      || !gatewayPaymentIdSchema.safeParse(actor.id).success || !gatewayPaymentIdSchema.safeParse(actor.studentId).success) {
    fail(403, 'FORBIDDEN', 'An authenticated Advising Student is required.');
  }
}
function eligible(request) {
  if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
  if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED'
      || request.paymentChoice !== 'PAY_NOW' || !validDate(request.paymentChoiceConfirmedAt)) {
    fail(409, 'PAYMENT_INELIGIBLE', 'An active approved request with confirmed Pay Now is required.');
  }
  const amount = amountPiasters(request.approvedTotalCost);
  if (!(amount > 0) || amountPiasters(amount / 100) !== amount) fail(409, 'INVALID_APPROVED_COST', 'An exact positive approved cost is required.');
  return amount;
}
const publicAttempt = record => ({ attemptId: String(record._id), requestId: String(record.extraHoursRequestId),
  status: record.status.toLowerCase(), amountPiasters: amountPiasters(record.amount), currency: 'EGP',
  providerReference: record.transactionReference ?? null });

// No network calls occur in this store or inside database transaction callbacks.
export function gatewayPaymentStore(session, { requests = ExtraHoursRequest, records = ExtraHoursFinancialRecord } = {}) {
  const requestFilter = request => ({ _id: request._id, studentId: request.studentId, updatedAt: request.updatedAt,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW',
    paymentChoiceConfirmedAt: request.paymentChoiceConfirmedAt, approvedTotalCost: request.approvedTotalCost,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: request.settlementOption ?? null });
  return {
    request: (id, owner) => requests.findOne({ _id: id, studentId: owner }).session(session).lean(),
    operations: (id, owner) => records.find({ extraHoursRequestId: id, studentId: owner,
      recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] }, status: { $in: ['PENDING', 'SUCCEEDED'] },
    }).session(session).lean(),
    attempt: (id, owner) => records.findOne({ _id: id, studentId: owner,
      recordType: 'PAYMENT_ATTEMPT', settlementOption: 'PAYMENT_GATEWAY' }).session(session).lean(),
    async reserve(request, record) {
      const result = await requests.updateOne(requestFilter(request), { $set: { settlementOption: 'PAYMENT_GATEWAY' } }, { session, runValidators: true });
      if (result.modifiedCount !== 1) return false;
      await records.create([record], { session });
      return true;
    },
    async bind(record, reference) {
      const result = await records.updateOne({ _id: record._id, studentId: record.studentId,
        status: 'PENDING', transactionReference: null }, { $set: { transactionReference: reference } }, { session, runValidators: true });
      return result.modifiedCount === 1;
    },
    async finish(request, record, evidence, userId, at) {
      const requestStatus = { SUCCEEDED: 'PAID', FAILED: 'FAILED', CANCELLED: 'CANCELLED' }[evidence.status];
      const claimed = await requests.updateOne(requestFilter(request), {
        $set: { settlementStatus: requestStatus },
        $push: { statusHistory: { eventType: 'SETTLEMENT_STATUS', value: requestStatus,
          changedByUserId: userId, changedAt: at, note: 'Gateway outcome verified through the server adapter.' } },
      }, { session, runValidators: true });
      if (claimed.modifiedCount !== 1) return false;
      const updated = await records.updateOne({ _id: record._id, studentId: record.studentId,
        status: 'PENDING', transactionReference: record.transactionReference ?? null, amount: record.amount,
      }, { $set: { status: evidence.status, transactionReference: evidence.providerReference, occurredAt: at } }, { session, runValidators: true });
      return updated.modifiedCount === 1;
    },
  };
}
async function transaction(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(gatewayPaymentStore(session)), {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    });
  } finally { await session.endSession(); }
}

// The adapter is trusted server configuration. There is no provider or fake
// implementation by default. See the Req91 contract before implementing one.
export function createExtraHoursGatewayPaymentService({ adapter = null, runTransaction = transaction,
  newId = () => new mongoose.Types.ObjectId(), now = () => new Date() } = {}) {
  function requireAdapter() {
    if (adapter?.sandbox !== true || typeof adapter.initiate !== 'function' || typeof adapter.verify !== 'function') {
      fail(503, 'GATEWAY_UNAVAILABLE', 'An authorized sandbox gateway adapter is not configured.');
    }
  }
  function context(record) {
    return { attemptId: String(record._id), idempotencyKey: String(record._id),
      requestId: String(record.extraHoursRequestId), amountPiasters: amountPiasters(record.amount),
      currency: 'EGP', providerReference: record.transactionReference ?? null };
  }
  function matchEvidence(evidence, record) {
    if (evidence?.verified !== true || !sameId(evidence.attemptId, record._id)
        || !validReference(evidence.providerReference)
        || (record.transactionReference && evidence.providerReference !== record.transactionReference)
        || evidence.currency !== 'EGP' || !Number.isSafeInteger(evidence.amountPiasters)
        || evidence.amountPiasters !== amountPiasters(record.amount)
        || !['SUCCEEDED', 'FAILED', 'CANCELLED', 'PENDING', 'UNKNOWN'].includes(evidence.status)) {
      fail(409, 'GATEWAY_EVIDENCE_INVALID', 'Gateway verification could not be matched to this payment attempt.');
    }
  }
  async function load(store, attemptId, actor) {
    const record = await store.attempt(attemptId, actor.studentId);
    if (!record) fail(404, 'ATTEMPT_NOT_FOUND', 'Payment attempt unavailable.');
    const request = await store.request(record.extraHoursRequestId, actor.studentId);
    const amount = eligible(request);
    if (amount !== amountPiasters(record.amount) || request.settlementOption !== 'PAYMENT_GATEWAY') {
      fail(409, 'PAYMENT_STATE_CONFLICT', 'The approved request and payment attempt do not agree.');
    }
    const expected = { SUCCEEDED: 'PAID', FAILED: 'FAILED', CANCELLED: 'CANCELLED', PENDING: 'PAYMENT_PENDING' }[record.status];
    if (!expected || request.settlementStatus !== expected) fail(409, 'PAYMENT_STATE_CONFLICT', 'The settlement outcome requires reconciliation.');
    const operations = await store.operations(record.extraHoursRequestId, actor.studentId);
    if (operations.some(item => !sameId(item._id, record._id))) fail(409, 'PAYMENT_STATE_CONFLICT', 'Conflicting financial operations require reconciliation.');
    return { record, request };
  }
  return {
    async initiate({ requestId, actor }) {
      authenticate(actor);
      if (!gatewayPaymentIdSchema.safeParse(requestId).success) fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      requireAdapter(); // Fail closed before any persistence when no provider is configured.
      const record = await runTransaction(async store => {
        const request = await store.request(requestId, actor.studentId);
        const amount = eligible(request);
        if (request.settlementStatus !== 'PAYMENT_PENDING') fail(409, 'PAYMENT_STATE_CONFLICT', 'The request is not awaiting payment.');
        const existing = await store.operations(requestId, actor.studentId);
        if (request.settlementOption === 'PAYMENT_GATEWAY' && existing.length === 1
            && existing[0].recordType === 'PAYMENT_ATTEMPT' && existing[0].settlementOption === 'PAYMENT_GATEWAY'
            && existing[0].status === 'PENDING' && amountPiasters(existing[0].amount) === amount) return existing[0];
        if (request.settlementOption != null || existing.length) fail(409, 'PAYMENT_STATE_CONFLICT', 'Another payment operation already exists.');
        const createdAt = now();
        if (!validDate(createdAt)) fail(500, 'PAYMENT_CLOCK_INVALID', 'Payment could not be initialized.');
        const attempt = { _id: newId(), studentId: actor.studentId, extraHoursRequestId: request._id,
          recordType: 'PAYMENT_ATTEMPT', status: 'PENDING', settlementOption: 'PAYMENT_GATEWAY',
          amount: amount / 100, transactionReference: null, createdAt, occurredAt: createdAt };
        if (!await store.reserve(request, attempt)) fail(409, 'PAYMENT_STATE_CONFLICT', 'The request changed. Refresh before continuing.');
        return attempt;
      });
      if (record.transactionReference) return publicAttempt(record);
      let started;
      try { started = await adapter.initiate(context(record)); }
      catch { return { ...publicAttempt(record), reconciliationRequired: true }; }
      if (!validReference(started?.providerReference)) return { ...publicAttempt(record), reconciliationRequired: true };
      return runTransaction(async store => {
        const current = await load(store, record._id, actor);
        if (current.record.transactionReference && current.record.transactionReference !== started.providerReference) {
          fail(409, 'GATEWAY_EVIDENCE_INVALID', 'The gateway returned conflicting references.');
        }
        if (current.record.status === 'PENDING' && !current.record.transactionReference) {
          if (!await store.bind(current.record, started.providerReference)) fail(409, 'PAYMENT_STATE_CONFLICT', 'The payment attempt changed.');
          current.record.transactionReference = started.providerReference;
        }
        return publicAttempt(current.record);
      });
    },
    async reconcile({ attemptId, actor }) {
      authenticate(actor);
      if (!gatewayPaymentIdSchema.safeParse(attemptId).success) fail(400, 'VALIDATION_ERROR', 'A valid attempt identifier is required.');
      requireAdapter();
      const initial = await runTransaction(store => load(store, attemptId, actor));
      if (initial.record.status !== 'PENDING') return publicAttempt(initial.record);
      let evidence;
      try { evidence = await adapter.verify(context(initial.record)); }
      catch { return { ...publicAttempt(initial.record), reconciliationRequired: true }; }
      matchEvidence(evidence, initial.record);
      return runTransaction(async store => {
        const { record, request } = await load(store, attemptId, actor);
        matchEvidence(evidence, record);
        if (record.status !== 'PENDING') return publicAttempt(record); // Terminal replay cannot append history or settle again.
        if (['PENDING', 'UNKNOWN'].includes(evidence.status)) return { ...publicAttempt(record), reconciliationRequired: true };
        const at = now();
        if (!validDate(at)) fail(500, 'PAYMENT_CLOCK_INVALID', 'Payment could not be reconciled.');
        if (!await store.finish(request, record, evidence, actor.id, at)) fail(409, 'PAYMENT_STATE_CONFLICT', 'The payment attempt changed.');
        return publicAttempt({ ...record, status: evidence.status, transactionReference: evidence.providerReference });
      });
    },
  };
}
