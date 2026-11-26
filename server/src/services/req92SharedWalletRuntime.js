import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { createPaymentRuntime, verifyPaymentIndexes } from './req91PaymentRuntime.js';
import { createExtraHoursWalletPaymentService, walletPaymentStore } from './extraHoursWalletPaymentService.js';
import { extraHoursPaymentVerifier } from './extraHoursPaymentEvidenceService.js';
import { amountPiasters } from './extraHoursPolicy.js';

const refuse = message => { throw new Error(message); };
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
export function req92SharedWalletConfig(env = process.env, stripeRequestIds = []) {
  if (!env.REQ92_SHARED_WALLET || env.REQ92_SHARED_WALLET === 'disabled') return null;
  if (env.REQ92_SHARED_WALLET !== 'enabled') refuse('REQ92_SHARED_WALLET must be enabled or disabled.');
  if (env.NODE_ENV === 'production' || env.REQ91_LOCAL_PAY_NOW === 'enabled' || env.REQ92_LOCAL_PAY_LATER === 'enabled') refuse('Shared wallet and isolated/production modes cannot be combined.');
  const reference = env.REQ92_SHARED_WALLET_APPROVAL_REFERENCE;
  if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(reference || '') || reference === env.REQ91_SHARED_APPROVAL_REFERENCE
      || reference === env.REQ92_SHARED_APPROVAL_REFERENCE || reference === 'ACL-REQ92-20261110-APPROVAL') refuse('Independent documented wallet approval required.');
  const scope = env.REQ92_SHARED_WALLET_SCOPE || 'requests';
  if (!['requests', 'all-eligible'].includes(scope)) refuse('Wallet scope must be requests or all-eligible.');
  let uri, requestIds;
  try {
    uri = new URL(env.MONGO_URI);
    requestIds = scope === 'requests' ? JSON.parse(env.REQ92_SHARED_WALLET_REQUEST_IDS) : [];
  } catch { refuse('Explicit shared wallet target and request scope required.'); }
  if (scope === 'all-eligible' && env.REQ92_SHARED_WALLET_REQUEST_IDS) refuse('All-eligible scope cannot be combined with a request allowlist.');
  const host = env.REQ92_SHARED_WALLET_EXPECTED_HOST, database = env.REQ92_SHARED_WALLET_EXPECTED_DATABASE;
  if (uri.protocol !== 'mongodb+srv:' || !host?.endsWith('.mongodb.net') || uri.hostname !== host
      || !/^[A-Za-z0-9_-]{1,100}$/.test(database || '') || uri.pathname !== `/${database}` || uri.hash
      || uri.searchParams.has('replicaSet') || uri.searchParams.has('directConnection')
      || uri.searchParams.get('tls') === 'false' || uri.searchParams.get('ssl') === 'false'
      || [...uri.searchParams.keys()].some(key => /invalid|insecure/i.test(key))) refuse('Shared wallet target or TLS refused.');
  if (!Array.isArray(requestIds) || (scope === 'requests' && requestIds.length < 1) || requestIds.length > 100
      || requestIds.some(id => typeof id !== 'string' || !/^[a-f\d]{24}$/.test(id))
      || new Set(requestIds).size !== requestIds.length || requestIds.some(id => stripeRequestIds.includes(id))) refuse('A unique wallet-only approved request allowlist is required.');
  return Object.freeze({ host, database, approvalReference: reference, scope, requestIds: Object.freeze(requestIds),
    stripeRequestIds: Object.freeze([...stripeRequestIds]) });
}

// Regular application wallet payments are available to every eligible Advising Student.
// This does NOT make every request payable: createSharedWalletRuntime enforces ownership,
// approval, confirmed Pay Now, balance, gateway reservations and evidence checks.
// Validate the durable uniqueness constraints before exposing financial mutations.
export async function activateStandardWallet(connection = mongoose.connection) {
  if (connection !== mongoose.connection || connection.readyState !== 1) {
    refuse('Wallet payment requires the active application database connection.');
  }
  const required = [
    [StudentWallet, [{ studentId: 1 }]],
    [ExtraHoursPaymentEvidence, [{ recordId: 1 }, { transactionKey: 1 }]],
    [ExtraHoursGatewayAttempt, [{ requestId: 1 }, { providerOrderId: 1 }]],
  ];
  for (const [model, keys] of required) {
    // Some financial schemas explicitly disable Mongoose autoIndex. Provision only
    // the required uniqueness indexes; never call syncIndexes (which can drop indexes).
    // MongoDB refuses the operation if existing data violate uniqueness.
    for (const key of keys) {
      const field = Object.keys(key)[0];
      const isGatewayRequest = model === ExtraHoursGatewayAttempt && field === 'requestId';
      const options = field === 'providerOrderId'
        ? { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string' } } }
        : isGatewayRequest
          ? { unique: true, name: 'requestId_1_active',
              partialFilterExpression: { status: { $in: ['CREATING', 'PENDING', 'UNKNOWN'] } } }
          : { unique: true };
      const indexes = await model.collection.listIndexes().toArray();
      const matches = index => index.unique === true && !index.sparse
        && JSON.stringify(index.key) === JSON.stringify(key)
        && (options.partialFilterExpression
          ? JSON.stringify(index.partialFilterExpression) === JSON.stringify(options.partialFilterExpression)
          : !index.partialFilterExpression);
      // Never recreate the obsolete unconditional gateway requestId index: that
      // would prevent Requirement 93 retries even after a successful migration.
      if (isGatewayRequest && indexes.some(index =>
        index.unique && JSON.stringify(index.key) === JSON.stringify(key)
        && !index.partialFilterExpression)) {
        refuse('Wallet payment requires the Requirement 93 gateway-attempt index migration.');
      }
      if (!indexes.some(matches)) {
        if (isGatewayRequest && indexes.some(index => JSON.stringify(index.key) === JSON.stringify(key))) {
          refuse('Wallet payment found an incompatible gateway-attempt requestId index.');
        }
        try {
          await model.collection.createIndex(key, options);
        } catch (error) {
          refuse(`Wallet payment cannot provision the unique ${model.modelName}.${field} index: ${error.message}`);
        }
      }
      if (!(await model.collection.listIndexes().toArray()).some(matches)) {
        refuse(`Wallet payment requires the unique ${model.modelName}.${field} index; an incompatible index may already exist.`);
      }
    }
  }
  // Historical receipts can legitimately have more than one payment proof per request.
  // Never silently rely on a legacy unique requestId index that would reject them.
  const evidenceIndexes = await ExtraHoursPaymentEvidence.collection.listIndexes().toArray();
  if (evidenceIndexes.some(index => index.unique && JSON.stringify(index.key) === JSON.stringify({ requestId: 1 }))) {
    refuse('Wallet payment requires migration of the legacy unique payment-evidence requestId index.');
  }
  // A transaction-capable database is essential: a debit, ledger record,
  // verification proof and request settlement must commit together.
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      await StudentWallet.findOne().select('_id').session(session).lean();
    }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' });
  } finally { await session.endSession(); }
  return createSharedWalletRuntime(Object.freeze({ scope: 'all-eligible', requestIds: [], stripeRequestIds: [] }));
}

export async function activateReq92SharedWallet(config, connection = mongoose.connection) {
  if (!config) return createSharedWalletRuntime(); // Readiness only, execution disabled.
  const options = connection.getClient().options;
  if (connection !== mongoose.connection || connection.name !== config.database
      || (options.srvHost || options.hosts?.[0]?.host) !== config.host) refuse('Shared wallet connection identity mismatch.');
  await verifyPaymentIndexes();
  const indexes = await StudentWallet.collection.listIndexes().toArray();
  if (!indexes.some(i => i.unique && !i.sparse && !i.partialFilterExpression
      && JSON.stringify(i.key) === JSON.stringify({ studentId: 1 }))) refuse('Wallet ownership unique index must exist.');
  const session = await connection.startSession();
  try { await session.withTransaction(async () => {
    if (config.scope === 'all-eligible') {
      // Probe read permissions/transactions only. Eligibility is evaluated live,
      // not frozen to today's requests or blocked by another student's bad data.
      for (const model of [Student, User, AcademicTerm, StudentWallet, ExtraHoursRequest,
        ExtraHoursGatewayAttempt, ExtraHoursFinancialRecord, ExtraHoursPaymentEvidence]) {
        await model.findOne().select('_id').session(session).lean();
      }
      return;
    }
    const requests = await ExtraHoursRequest.find({ _id: { $in: config.requestIds } }).session(session).lean();
    if (requests.length !== config.requestIds.length) refuse('Approved wallet request scope is incomplete.');
    for (const request of requests) {
      const amount = amountPiasters(request.approvedTotalCost);
      if (request.requestStatus !== 'SUBMITTED' || request.coordinatorDecision !== 'APPROVED' || request.paymentChoice !== 'PAY_NOW'
          || !(request.paymentChoiceConfirmedAt instanceof Date) || !Number.isFinite(request.paymentChoiceConfirmedAt.getTime())
          || request.paymentReviewRequired || !(amount > 0)) refuse('Approved wallet scope is not eligible Pay Now.');
      const student = await Student.findOne({ _id: request.studentId, studentType: 'ADVISING', enrollmentStatus: 'active' }).session(session).lean();
      if (!student || !await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)
          || !await AcademicTerm.exists({ _id: request.academicTermId }).session(session)) refuse('Wallet owner or academic term is unavailable.');
      const wallet = await StudentWallet.findOne({ studentId: student._id }).session(session).lean();
      if (!wallet || amountPiasters(wallet.balance) == null) refuse('An existing valid wallet is required; no provisioning is performed.');
      if (await ExtraHoursGatewayAttempt.exists({ requestId: request._id }).session(session)) refuse('A gateway attempt prevents wallet activation.');
      const records = await ExtraHoursFinancialRecord.find({ extraHoursRequestId: request._id }).session(session).lean();
      if (request.settlementStatus === 'PAID' && request.settlementOption === 'WALLET') {
        // Permit safe restart after the approved wallet payment, without backfilling history.
        if (records.length !== 1 || !await extraHoursPaymentVerifier.verify({ request, record: records[0], session })) refuse('Completed wallet evidence is invalid.');
      } else if (request.settlementStatus !== 'PAYMENT_PENDING' || request.settlementOption != null || records.length
          || await ExtraHoursPaymentEvidence.exists({ requestId: request._id }).session(session)) refuse('Existing financial state prevents wallet activation.');
    }
  }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' }); } finally { await session.endSession(); }
  return createSharedWalletRuntime(config);
}

export function createSharedWalletRuntime(config = null) {
  const inScope = requestId => !!config && !(config.stripeRequestIds || []).includes(String(requestId))
    && (config.scope === 'all-eligible' || config.requestIds.includes(String(requestId)));
  async function eligibleOwner(request, actor, session = null) {
    if (!mongoose.isObjectIdOrHexString(actor?.id) || !mongoose.isObjectIdOrHexString(actor?.studentId)) return false;
    const student = await Student.exists({ _id: actor.studentId, userId: actor.id, studentType: 'ADVISING', enrollmentStatus: 'active' }).session(session);
    return !!student && !!await User.exists({ _id: actor.id, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)
      && !!await AcademicTerm.exists({ _id: request.academicTermId }).session(session);
  }
  async function owned({ requestId, actor }, session) {
    const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).session(session).lean();
    if (!request) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
    return request;
  }
  // Reuse the read-only response contract without constructing a Stripe provider.
  const reader = createPaymentRuntime({ check: owned, provider: null, walletEnabled: true });
  return {
    async get(args) {
      const result = await reader.get(args);
      const blockingGateway = await ExtraHoursGatewayAttempt.exists({ requestId: args.requestId, $or: [
        { status: { $nin: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
        { provider: { $ne: 'STRIPE' } }, { reconciliationRequired: true },
        { verifiedAt: null }, { providerOrderId: null },
      ] });
      let enabled = inScope(args.requestId) && result.walletEnabled && !blockingGateway;
      if (enabled) {
        const request = await owned(args, null);
        enabled = await eligibleOwner(request, args.actor) && result.walletBalancePiasters != null
          && result.walletBalancePiasters >= result.amountPiasters;
        if (enabled && (await ExtraHoursFinancialRecord.exists({ extraHoursRequestId: args.requestId,
              status: { $in: ['PENDING', 'SUCCEEDED'] } })
            || await ExtraHoursPaymentEvidence.exists({ requestId: args.requestId }))) enabled = false;
      }
      return { ...result, walletEnabled: !!enabled };
    },
    async pay(args) {
      if (!config) fail(503, 'WALLET_DISABLED', 'Shared wallet execution requires separate authorization.');
      if (!inScope(args.requestId)) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
      const wallet = createExtraHoursWalletPaymentService({ runTransaction: async work => {
        const session = await mongoose.startSession();
        try { return await session.withTransaction(async () => {
          const store = walletPaymentStore(session), loadRequest = store.request;
          store.request = async (requestId, studentId) => {
            const request = await loadRequest(requestId, studentId);
            if (!request) return null;
            if (!await eligibleOwner(request, args.actor, session)) fail(403, 'FORBIDDEN', 'An active Advising Student and valid term are required.');
            // Closed, provider-verified unsuccessful Stripe attempts remain audit
            // records; active/uncertain checkouts and successful financial records
            // must still prevent any wallet debit.
            if (await ExtraHoursGatewayAttempt.exists({ requestId, $or: [
                  { status: { $nin: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
                  { provider: { $ne: 'STRIPE' } }, { reconciliationRequired: true },
                  { verifiedAt: null }, { providerOrderId: null },
                ] }).session(session)
                || await ExtraHoursFinancialRecord.exists({ extraHoursRequestId: requestId,
                  status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(session)
                || await ExtraHoursPaymentEvidence.exists({ requestId }).session(session)) {
              fail(409, 'PAYMENT_STATE_CONFLICT', 'Existing financial history prevents another wallet payment.');
            }
            return request;
          };
          return work(store);
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' }); }
        finally { await session.endSession(); }
      } });
      return wallet.pay(args);
    },
  };
}
