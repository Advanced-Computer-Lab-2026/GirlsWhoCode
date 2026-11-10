import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { StudentWallet } from '../models/StudentWallet.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { createExtraHoursWalletPaymentService } from './extraHoursWalletPaymentService.js';
import { extraHoursPaymentVerifier } from './extraHoursPaymentEvidenceService.js';
import { amountPiasters } from './extraHoursPolicy.js';

const fail = (code, message, status = 503) => { throw Object.assign(new Error(message), { code, status }); };
const validBalance = value => {
  try { return Number.isFinite(value) && value >= 0 && amountPiasters(value) !== null && amountPiasters(value) / 100 === value; }
  catch { return false; }
};
export function req91SharedWalletConfig(env = process.env) {
  if (!env.REQ91_SHARED_WALLET || env.REQ91_SHARED_WALLET === 'disabled') return null;
  if (env.REQ91_SHARED_WALLET !== 'enabled') throw new Error('REQ91_SHARED_WALLET must be enabled or disabled.');
  if (env.REQ91_LOCAL_PAY_NOW === 'enabled' || env.REQ92_LOCAL_PAY_LATER === 'enabled') throw new Error('Shared wallet and isolated payment modes cannot be combined.');
  if (env.REQ91_SHARED_PROJECT !== 'acl-fictional-project' || env.REQ91_SHARED_WALLET_DATA !== 'fictional-project-wallets'
    || !/^[A-Za-z0-9_.:-]{1,200}$/.test(env.REQ91_SHARED_APPROVAL_REFERENCE || '')) throw new Error('Explicit fictional-wallet dataset approval is required.');
  let uri; try { uri = new URL(env.MONGO_URI); } catch { throw new Error('Explicit shared wallet database identity required.'); }
  if (uri.protocol !== 'mongodb+srv:' || uri.hostname !== env.REQ91_SHARED_EXPECTED_HOST
    || !uri.hostname.endsWith('.mongodb.net') || !/^[A-Za-z0-9_-]{1,100}$/.test(env.REQ91_SHARED_EXPECTED_DATABASE || '')
    || uri.pathname !== `/${env.REQ91_SHARED_EXPECTED_DATABASE}` || uri.hash
    || uri.searchParams.has('directConnection') || uri.searchParams.has('replicaSet')
    || uri.searchParams.get('tls') === 'false' || uri.searchParams.get('ssl') === 'false'
    || [...uri.searchParams.keys()].some(key => /invalid|insecure/i.test(key))) throw new Error('Shared wallet database identity/TLS configuration refused.');
  return Object.freeze({ host: uri.hostname, database: env.REQ91_SHARED_EXPECTED_DATABASE,
    approvalReference: env.REQ91_SHARED_APPROVAL_REFERENCE });
}

export async function activateReq91SharedWallet(config, connection = mongoose.connection) {
  const options = connection.getClient().options;
  if (connection !== mongoose.connection || connection.name !== config.database
    || (options.srvHost || options.hosts?.[0]?.host) !== config.host) fail('DATABASE_IDENTITY_MISMATCH', 'Shared wallet database identity mismatch.');
  for (const [model, keys] of [[StudentWallet, [{ studentId: 1 }]],
    [ExtraHoursPaymentEvidence, [{ requestId: 1 }, { recordId: 1 }, { transactionKey: 1 }]]]) {
    const indexes = await model.collection.listIndexes().toArray();
    if (keys.some(key => !indexes.some(index => index.unique && !index.sparse && !index.partialFilterExpression
      && JSON.stringify(index.key) === JSON.stringify(key)))) fail('WALLET_INDEXES_REQUIRED', 'Required wallet/evidence uniqueness indexes are missing.');
  }
  const reversals = await ExtraHoursFinancialRecord.collection.listIndexes().toArray();
  if (!reversals.some(index => index.unique && !index.sparse && JSON.stringify(index.key) === '{"reversesRecordId":1}'
    && index.partialFilterExpression?.status === 'SUCCEEDED' && index.partialFilterExpression?.reversesRecordId?.$type === 'objectId'
    && JSON.stringify([...(index.partialFilterExpression?.recordType?.$in || [])].sort()) === '["DEFERRED_CHARGE_CANCELLATION","REFUND"]'
    && Object.keys(index.partialFilterExpression).length === 3)) fail('REVERSAL_INDEX_REQUIRED', 'Successful reversal uniqueness index required.');
  const session = await connection.startSession();
  try { await session.withTransaction(async () => {
    const wallets = await StudentWallet.find().session(session).lean();
    let activeAdvisingWallet = false;
    for (const wallet of wallets) {
      if (!validBalance(wallet.balance)) fail('INVALID_FICTIONAL_WALLET', 'Existing fictional wallet balance requires reconciliation.');
      const student = await Student.findById(wallet.studentId).session(session).lean();
      if (!student) fail('INVALID_WALLET_OWNER', 'Existing wallet owner is unavailable.');
      if (student.studentType === 'ADVISING' && await User.exists({ _id: student.userId, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)) activeAdvisingWallet = true;
    }
    if (!activeAdvisingWallet) fail('FICTIONAL_WALLET_REQUIRED', 'An active Advising Student fictional wallet is required.');
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' }); }
  finally { await session.endSession(); }

  async function context({ actor, request, session: activeSession }) {
    if (!await User.exists({ _id: actor.id, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(activeSession)
      || !await Student.exists({ _id: actor.studentId, userId: actor.id, studentType: 'ADVISING' }).session(activeSession)) fail('FORBIDDEN', 'An active owning Advising Student is required.', 403);
    if (!await AcademicTerm.exists({ _id: request.academicTermId }).session(activeSession)) fail('TERM_UNAVAILABLE', 'A valid request academic term is required.', 409);
    if (await ExtraHoursGatewayAttempt.exists({ requestId: request._id, status: { $nin: ['FAILED', 'CANCELLED'] } }).session(activeSession)) fail('PAYMENT_STATE_CONFLICT', 'A gateway operation requires reconciliation.', 409);
  }
  const wallet = createExtraHoursWalletPaymentService({ validateContext: context });
  const disabledGateway = () => fail('GATEWAY_DISABLED', 'External payment is disabled in shared-wallet mode.');
  return {
    pay: args => wallet.pay(args), initiate: disabledGateway, reconcile: disabledGateway, webhook: disabledGateway,
    async get({ requestId, actor }) {
      if (actor?.actor !== 'advising_student' || actor.studentType !== 'ADVISING'
        || !/^[a-f\d]{24}$/i.test(requestId || '') || !/^[a-f\d]{24}$/i.test(actor.id || '') || !/^[a-f\d]{24}$/i.test(actor.studentId || '')) fail('FORBIDDEN', 'An active Advising Student is required.', 403);
      const read = await connection.startSession();
      try { return await read.withTransaction(async () => {
        const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).session(read).lean();
        if (!request) fail('REQUEST_NOT_FOUND', 'Extra-hours request unavailable.', 404);
        // GET reports gateway conflicts as disabled readiness; it never reconciles.
        let gatewayConflict = false;
        try { await context({ actor, request, session: read }); } catch (error) {
          if (error.code === 'PAYMENT_STATE_CONFLICT') gatewayConflict = true; else throw error;
        }
        const storedWallet = await StudentWallet.findOne({ studentId: actor.studentId }).session(read).lean();
        const balance = storedWallet && validBalance(storedWallet.balance) ? amountPiasters(storedWallet.balance) : null;
        const amount = amountPiasters(request.approvedTotalCost);
        const operations = await ExtraHoursFinancialRecord.find({ extraHoursRequestId: request._id,
          recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] },
          status: { $in: ['PENDING', 'SUCCEEDED'] } }).session(read).lean();
        const eligible = request.requestStatus === 'SUBMITTED' && request.coordinatorDecision === 'APPROVED'
          && request.paymentChoice === 'PAY_NOW' && request.paymentChoiceConfirmedAt instanceof Date
          && Number.isFinite(request.paymentChoiceConfirmedAt.getTime()) && !request.paymentReviewRequired && amount > 0;
        const record = operations.length === 1 ? operations[0] : null;
        const proof = eligible && request.settlementStatus === 'PAID' && record ? await extraHoursPaymentVerifier.verify({ request, record, session: read }) : null;
        return { requestId: String(request._id), paymentChoice: request.paymentChoice, settlementStatus: request.settlementStatus,
          paymentReviewRequired: request.paymentReviewRequired === true, amountPiasters: amount, currency: 'EGP',
          walletBalancePiasters: balance, walletEnabled: eligible && balance !== null && balance >= amount && !gatewayConflict
            && request.settlementStatus === 'PAYMENT_PENDING' && request.settlementOption == null && operations.length === 0,
          gatewayConfigured: false, gatewayEnabled: false, attempt: null, paymentVerified: !!proof,
          payment: proof ? { amountPiasters: proof.amountPiasters, currency: proof.currency, paymentMethod: proof.paymentMethod,
            transactionReference: proof.transactionReference, verifiedAt: proof.settledAt.toISOString() } : null };
      }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' }); }
      finally { await read.endSession(); }
    },
  };
}
