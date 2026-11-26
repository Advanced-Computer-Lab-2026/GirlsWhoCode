import { notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { amountPiasters } from './extraHoursPolicy.js';
import { walletPaymentIdSchema } from '../validation/extraHoursWalletPaymentSchema.js';
import {
  activateBachelorProjectAdditionalCourses,
} from "./bachelorProjectScheduleActivationService.js";
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());

// Safe integer arithmetic alone is insufficient: large piaster values may lose
// a cent when divided into the existing EGP Number fields. Reject before writes.
function exactStoredEgp(piasters) {
  const egp = piasters / 100;
  if (amountPiasters(egp) !== piasters) {
    fail(409, 'PAYMENT_PRECISION_UNSUPPORTED', 'The payment cannot be represented exactly in the stored monetary fields.');
  }
  return egp;
}

// Exported for isolated adapter tests; importing this module never connects or writes.
export function walletPaymentStore(session, {
  notifyStudent = notifyStudentEvent,
  requests = ExtraHoursRequest,
  wallets = StudentWallet,
  records = ExtraHoursFinancialRecord,
  evidence = ExtraHoursPaymentEvidence,
  gatewayAttempts = ExtraHoursGatewayAttempt,
} = {}) {
  return {
    request: (requestId, studentId) => requests.findOne({ _id: requestId, studentId }).session(session).lean(),
    conflictingRecord: (requestId, studentId) => records.findOne({
      extraHoursRequestId: requestId, studentId,
      recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] },
      status: { $in: ['PENDING', 'SUCCEEDED'] },
    }).session(session).lean(),
    // Terminal, provider-verified unpaid Stripe attempts may remain as audit
    // history. Any other attempt (including an uncertain or captured one)
    // still blocks a wallet debit. The financial ledger is checked separately.
    gatewayAttempt: requestId => gatewayAttempts.findOne({ requestId, $or: [
      { status: { $nin: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
      { provider: { $ne: 'STRIPE' } },
      { reconciliationRequired: true },
      { verifiedAt: null },
      { providerOrderId: null },
    ] }).session(session).lean(),
    wallet: studentId => wallets.findOne({ studentId }).session(session).lean(),
   
async settle(request, studentId, userId, paidAt) {
  // Prepare schedule activation inside the same transaction.
  // If anything fails, the wallet debit will not happen.
  await activateBachelorProjectAdditionalCourses({
    request,
    session,
  });

  const result = await requests.updateOne(
    {
      _id: request._id,
      studentId,
      updatedAt: request.updatedAt,
      requestStatus: "SUBMITTED",
      coordinatorDecision: "APPROVED",
      paymentChoice: "PAY_NOW",
      paymentChoiceConfirmedAt:
        request.paymentChoiceConfirmedAt,
      approvedTotalCost: request.approvedTotalCost,
      settlementStatus: "PAYMENT_PENDING",
      settlementOption: null,
    },
    {
      $set: {
        settlementStatus: "PAID",
        settlementOption: "WALLET",
      },
      $push: {
        statusHistory: {
          eventType: "SETTLEMENT_STATUS",
          value: "PAID",
          changedByUserId: userId,
          changedAt: paidAt,
          note: "Approved cost paid from the student wallet.",
        },
      },
    },
    { session, runValidators: true },
  );

  return result.modifiedCount === 1;
},

    async debit(wallet, studentId, balanceAfter, paidAt) {
      const result = await wallets.updateOne({
        _id: wallet._id, studentId, balance: wallet.balance,
      }, { $set: { balance: balanceAfter, updatedAt: paidAt } }, { session, runValidators: true });
      return result.modifiedCount === 1;
    },
    async record(record, request) {
      if (!walletPaymentIdSchema.safeParse(String(request?.academicTermId)).success) fail(409, 'TERM_UNAVAILABLE', 'A valid billing term is required.');
      const [ledger] = await records.create([{ ...record, currency: 'EGP' }], { session });
      await evidence.create([{ studentId: record.studentId, requestId: record.extraHoursRequestId,
        academicTermId: request.academicTermId, recordId: ledger._id, amountPiasters: amountPiasters(record.amount), currency: 'EGP',
        paymentMethod: 'WALLET', provider: 'INTERNAL_WALLET', transactionReference: record.transactionReference,
        transactionKey: `wallet:${record.transactionReference}`, verifiedAt: record.occurredAt }], { session });
      await notifyStudent({ studentId: record.studentId, type: 'EXTRA_HOURS_PAYMENT_SUCCEEDED',
        message: 'Your extra-hours wallet payment was completed.', entityType: 'ExtraHoursRequest',
        entityId: request._id, eventKey: `extra-hours:${request._id}:paid`, session });
    },
  };
}

async function transaction(work) {
  const session = await mongoose.startSession();
  try {
    // withTransaction handles driver-labelled transient conflicts/uncertain commits.
    // Keep every read and write sequential and on this same session.
    return await session.withTransaction(() => work(walletPaymentStore(session)), {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    });
  } finally { await session.endSession(); }
}

export function createExtraHoursWalletPaymentService({ runTransaction = transaction,
  now = () => new Date(), reference = () => `WALLET-${randomUUID()}` } = {}) {
  return {
    async pay({ requestId, actor }) {
      if (actor?.actor !== 'advising_student' || actor.studentType !== 'ADVISING'
          || !walletPaymentIdSchema.safeParse(actor.studentId).success
          || !walletPaymentIdSchema.safeParse(actor.id).success) {
        fail(403, 'FORBIDDEN', 'An authenticated Advising Student is required.');
      }
      if (!walletPaymentIdSchema.safeParse(requestId).success) fail(400, 'VALIDATION_ERROR', 'A valid request identifier is required.');
      return runTransaction(async store => {
        const request = await store.request(requestId, actor.studentId);
        if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
        if (request.paymentReviewRequired === true) fail(409, 'PAYMENT_REVIEW_REQUIRED', 'Payment requires reconciliation; no additional debit is permitted.');
        if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED') {
          fail(409, 'REQUEST_NOT_APPROVED', 'An active Coordinator-approved request is required.');
        }
        if (request.paymentChoice !== 'PAY_NOW' || !validDate(request.paymentChoiceConfirmedAt)) {
          fail(409, 'CONFIRMED_PAY_NOW_REQUIRED', 'A confirmed Pay Now choice is required.');
        }
        if (request.settlementStatus !== 'PAYMENT_PENDING' || request.settlementOption != null) {
          fail(409, 'PAYMENT_STATE_CONFLICT', 'The request is already settled or unavailable for wallet payment.');
        }
        const amount = amountPiasters(request.approvedTotalCost);
        if (!(amount > 0)) fail(409, 'INVALID_APPROVED_COST', 'A positive approved cost is required.');
        if (await store.conflictingRecord(requestId, actor.studentId)) {
          fail(409, 'PAYMENT_STATE_CONFLICT', 'An existing financial operation requires reconciliation.');
        }
        if (await store.gatewayAttempt(requestId)) {
          fail(409, 'PAYMENT_STATE_CONFLICT', 'An existing gateway attempt prevents wallet payment.');
        }
        const wallet = await store.wallet(actor.studentId);
        if (!wallet) fail(409, 'INSUFFICIENT_WALLET_BALANCE', 'The wallet has insufficient funds.');
        const balance = amountPiasters(wallet.balance);
        if (balance === null || balance < amount) fail(409, 'INSUFFICIENT_WALLET_BALANCE', 'The wallet has insufficient funds.');
        const balanceAfterPiasters = balance - amount;
        const storedAmount = exactStoredEgp(amount);
        const storedBalanceAfter = exactStoredEgp(balanceAfterPiasters);
        const paidAt = now();
        if (!validDate(paidAt)) fail(500, 'PAYMENT_CLOCK_INVALID', 'Payment could not be completed.');
        const transactionReference = reference();
        // Claim the request before the debit. Neither is visible until commit.
        if (!await store.settle(request, actor.studentId, actor.id, paidAt)) {
          fail(409, 'PAYMENT_STATE_CONFLICT', 'The request changed. Refresh before trying again.');
        }
        if (!await store.debit(wallet, actor.studentId, storedBalanceAfter, paidAt)) {
          fail(409, 'WALLET_CHANGED', 'The wallet changed. Refresh before trying again.');
        }
        await store.record({ studentId: actor.studentId, extraHoursRequestId: request._id,
          walletId: wallet._id, recordType: 'PAYMENT_ATTEMPT', status: 'SUCCEEDED',
          settlementOption: 'WALLET', amount: storedAmount, balanceAfter: storedBalanceAfter,
          transactionReference, occurredAt: paidAt, createdAt: paidAt }, request);
        return { requestId: String(request._id), settlementStatus: 'paid', paymentMethod: 'wallet',
          amountPiasters: amount, balanceAfterPiasters, currency: 'EGP', transactionReference,
          paidAt: paidAt.toISOString() };
      });
    },
  };
}
