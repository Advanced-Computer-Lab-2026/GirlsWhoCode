import mongoose from 'mongoose';
import { req92LocalConfig } from './req92LocalActivation.js';
import { verifyReq92DemoDatabase } from '../demo/req92DemoConfig.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { createExtraHoursWalletPaymentService } from './extraHoursWalletPaymentService.js';
import { createExtraHoursHostedPaymentService } from './extraHoursHostedPaymentService.js';
import { createStripeCheckoutProvider, stripeCheckoutConfig } from './stripeCheckoutProvider.js';
import { amountPiasters } from './extraHoursPolicy.js';
import { extraHoursPaymentVerifier } from './extraHoursPaymentEvidenceService.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
export function req91LocalConfig(env = process.env) {
  if (!env.REQ91_LOCAL_PAY_NOW || env.REQ91_LOCAL_PAY_NOW === 'disabled') return null;
  if (env.REQ91_LOCAL_PAY_NOW !== 'enabled') throw new Error('REQ91_LOCAL_PAY_NOW must be enabled or disabled.');
  // Reuse URI/replica isolation validation, without requiring any Req92 billing
  // records or activation. Independent explicit fictional payment scope below.
  return req92LocalConfig({ ...env, REQ92_LOCAL_PAY_LATER: 'enabled' });
}
export async function activateReq91Payments(config, { provider } = {}) {
  await verifyReq92DemoDatabase(mongoose.connection, config);
  const scopes = mongoose.connection.db.collection('req91_payment_scope');
  const marker = await scopes.findOne({ _id: config.datasetId, fictional: true });
  if (!marker?.studentIds?.length || !marker.academicTermIds?.length) throw new Error('Explicit fictional payment scope is required.');
  await verifyPaymentIndexes();
  const session = await mongoose.startSession();
  try { await session.withTransaction(async () => {
    if (!await scopes.findOne({ _id: config.datasetId, fictional: true }, { session })) throw new Error('Fictional scope changed.');
  }, { readConcern: { level: 'snapshot' } }); } finally { await session.endSession(); }
  async function check({ requestId, actor }, session = null) {
    const scope = await scopes.findOne({ _id: config.datasetId, fictional: true }, { session });
    if (!scope?.studentIds?.includes(actor.studentId)) fail(403, 'FICTIONAL_STUDENT_REQUIRED', 'An explicitly provisioned fictional student is required.');
    const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).session(session).lean();
    if (!request || !scope.academicTermIds.includes(String(request.academicTermId))) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
    return request;
  }
  const providerConfig = provider ? null : stripeCheckoutConfig();
  return createPaymentRuntime({ check, provider: provider || (providerConfig && createStripeCheckoutProvider(providerConfig)) });
}
export async function verifyPaymentIndexes() {
  for (const [model, expected] of [[ExtraHoursPaymentEvidence, [{ recordId: 1 }, { transactionKey: 1 }]],
    [ExtraHoursGatewayAttempt, [{ requestId: 1 }, { providerOrderId: 1 }]]]) {
    const indexes = await model.collection.listIndexes().toArray();
    if (expected.some(key => !indexes.some(index => index.unique && !index.sparse && JSON.stringify(index.key) === JSON.stringify(key)
        && (Object.keys(key)[0] === 'providerOrderId'
          ? JSON.stringify(index.partialFilterExpression) === JSON.stringify({ providerOrderId: { $type: 'string' } })
          : model === ExtraHoursGatewayAttempt && Object.keys(key)[0] === 'requestId'
            ? JSON.stringify(index.partialFilterExpression) === JSON.stringify({ status: { $in: ['CREATING', 'PENDING', 'UNKNOWN'] } })
            : !index.partialFilterExpression)))) throw new Error('Payment uniqueness indexes must be provisioned explicitly.');
  }
}
export function createPaymentRuntime({ check, provider: gatewayProvider, walletEnabled = true }) {
  const wallet = createExtraHoursWalletPaymentService(), gateway = createExtraHoursHostedPaymentService({ provider: gatewayProvider });
  return {
    async get(args) {
      const session = await mongoose.startSession();
      try { return await session.withTransaction(async () => {
      const request = await check(args, session);
      const studentWallet = await StudentWallet.findOne({ studentId: args.actor.studentId }).session(session).lean();
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: args.requestId, studentId: args.actor.studentId }).sort({ createdAt: -1, _id: -1 }).select('+checkoutUrl').session(session).lean();
      const proof = await ExtraHoursPaymentEvidence.findOne({ requestId: args.requestId, studentId: args.actor.studentId }).session(session).lean();
      const paidRecord = proof && await ExtraHoursFinancialRecord.findOne({ _id: proof.recordId, extraHoursRequestId: args.requestId,
        studentId: args.actor.studentId, status: 'SUCCEEDED', recordType: 'PAYMENT_ATTEMPT', currency: proof.currency,
        settlementOption: proof.paymentMethod, transactionReference: proof.transactionReference, amount: proof.amountPiasters / 100 }).session(session).lean();
      const operations = await ExtraHoursFinancialRecord.countDocuments({ studentId: args.actor.studentId, extraHoursRequestId: args.requestId,
        recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(session);
      const amount = amountPiasters(request.approvedTotalCost);
      const eligible = request.requestStatus === 'SUBMITTED' && request.coordinatorDecision === 'APPROVED'
        && request.paymentChoice === 'PAY_NOW' && request.paymentChoiceConfirmedAt instanceof Date
        && Number.isFinite(request.paymentChoiceConfirmedAt.getTime()) && !request.paymentReviewRequired && amount > 0;
      const trustedProof = paidRecord && await extraHoursPaymentVerifier.verify({ request, record: paidRecord, session });
      const paymentVerified = eligible && request.settlementStatus === 'PAID' && !!trustedProof && operations === 1
        && proof.amountPiasters === amount && proof.currency === 'EGP' && String(proof.academicTermId) === String(request.academicTermId)
        && proof.paymentMethod === request.settlementOption;
      return { requestId: String(request._id), settlementStatus: request.settlementStatus, paymentChoice: request.paymentChoice,
        paymentReviewRequired: request.paymentReviewRequired === true,
        amountPiasters: amount, currency: 'EGP', walletBalancePiasters: studentWallet ? amountPiasters(studentWallet.balance) : null,
        walletEnabled: walletEnabled && eligible && request.settlementStatus === 'PAYMENT_PENDING' && request.settlementOption == null && operations === 0,
        gatewayEnabled: eligible && !!gatewayProvider && operations === 0 && !attempt
          && request.settlementStatus === 'PAYMENT_PENDING' && request.settlementOption == null,
        retryEnabled: eligible && !!gatewayProvider && ['PAYMENT_PENDING', 'FAILED', 'CANCELLED'].includes(request.settlementStatus)
          && request.settlementOption === 'PAYMENT_GATEWAY' && !!attempt && !!attempt.providerOrderId
          && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(attempt.status) && !attempt.reconciliationRequired,
        gatewayConfigured: !!gatewayProvider, attempt: attempt ? gateway.publicAttempt(attempt,
          eligible && ['PAYMENT_PENDING', 'FAILED', 'CANCELLED'].includes(request.settlementStatus)
            && request.settlementOption === 'PAYMENT_GATEWAY') : null,
        paymentVerified,
        payment: paymentVerified ? { amountPiasters: proof.amountPiasters, currency: proof.currency, paymentMethod: proof.paymentMethod,
          transactionReference: proof.transactionReference, verifiedAt: proof.verifiedAt.toISOString() } : null };
      }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' });
      } finally { await session.endSession(); }
    },
    async pay(args) { if (!walletEnabled) fail(503, 'WALLET_DISABLED', 'Shared wallet execution requires separate authorization.'); await check(args); return wallet.pay(args); },
    async initiate(args) { await check(args); return gateway.initiate(args); },
    async retry(args) { await check(args); return gateway.retry(args); },
    async reconcile(args) { await check(args); return gateway.reconcile(args); },
    async webhook(args) {
      // Gateway evidence is matched to its already scoped durable attempt; no
      // student session or browser success flag may authorize settlement.
      return gateway.webhook(args);
    },
  };
}
export function req91Disabled() { fail(503, 'PAYMENT_DISABLED', 'Pay Now execution requires an explicitly activated isolated local environment.'); }
