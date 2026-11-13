import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPaymentEvidence } from '../models/ExtraHoursPaymentEvidence.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { createPaymentRuntime, verifyPaymentIndexes } from './req91PaymentRuntime.js';
import { stripeCheckoutConfig, createStripeCheckoutProvider } from './stripeCheckoutProvider.js';
const fail = message => { throw new Error(message); };
export function req91SharedStripeConfig(env = process.env) {
  if (!env.REQ91_SHARED_STRIPE || env.REQ91_SHARED_STRIPE === 'disabled') return null;
  if (env.REQ91_SHARED_STRIPE !== 'enabled') fail('REQ91_SHARED_STRIPE must be enabled or disabled.');
  if (env.REQ91_LOCAL_PAY_NOW === 'enabled' || env.REQ92_LOCAL_PAY_LATER === 'enabled') fail('Shared Stripe and isolated payment modes cannot be combined.');
  if (env.NODE_ENV === 'production' || env.REQ91_SHARED_PROJECT !== 'acl-fictional-project'
      || !/^[A-Za-z0-9_.:-]{1,200}$/.test(env.REQ91_SHARED_APPROVAL_REFERENCE || '')
      || env.REQ91_SHARED_APPROVAL_REFERENCE === env.REQ92_SHARED_APPROVAL_REFERENCE
      || env.REQ91_SHARED_APPROVAL_REFERENCE === env.REQ92_SHARED_WALLET_APPROVAL_REFERENCE
      || env.REQ91_SHARED_APPROVAL_REFERENCE === 'ACL-REQ92-20261110-APPROVAL') fail('Independent explicit shared Stripe approval is required.');
  const scope = env.REQ91_SHARED_STRIPE_SCOPE || 'requests';
  if (!['requests', 'all-eligible'].includes(scope)) fail('Stripe scope must be requests or all-eligible.');
  let uri, requestIds;
  try { uri = new URL(env.MONGO_URI); requestIds = scope === 'requests' ? JSON.parse(env.REQ91_SHARED_REQUEST_IDS) : []; } catch { fail('Explicit shared Stripe target and request scope required.'); }
  if (scope === 'all-eligible' && env.REQ91_SHARED_REQUEST_IDS) fail('All-eligible Stripe scope cannot be combined with a request allowlist.');
  if (uri.protocol !== 'mongodb+srv:' || !env.REQ91_SHARED_EXPECTED_HOST?.endsWith('.mongodb.net')
      || uri.hostname !== env.REQ91_SHARED_EXPECTED_HOST || !/^[A-Za-z0-9_-]{1,100}$/.test(env.REQ91_SHARED_EXPECTED_DATABASE || '')
      || uri.pathname !== `/${env.REQ91_SHARED_EXPECTED_DATABASE}` || uri.hash || uri.searchParams.has('replicaSet') || uri.searchParams.has('directConnection')
      || uri.searchParams.get('tls') === 'false' || uri.searchParams.get('ssl') === 'false'
      || [...uri.searchParams.keys()].some(k => /invalid|insecure/i.test(k))) fail('Shared Stripe database identity or TLS refused.');
  if (!Array.isArray(requestIds) || (scope === 'requests' && !requestIds.length) || requestIds.length > 100 || requestIds.some(id => !/^[a-f\d]{24}$/.test(id))
      || new Set(requestIds).size !== requestIds.length) fail('An explicit unique approved request allowlist is required.');
  const stripe = stripeCheckoutConfig(env);
  if (!stripe) fail('Stripe test configuration required.');
  return Object.freeze({ host: uri.hostname, database: env.REQ91_SHARED_EXPECTED_DATABASE,
    approvalReference: env.REQ91_SHARED_APPROVAL_REFERENCE, scope, requestIds: Object.freeze(requestIds), stripe });
}
export async function activateReq91SharedStripe(config, connection = mongoose.connection, { provider } = {}) {
  const options = connection.getClient().options;
  if (connection !== mongoose.connection || connection.name !== config.database
      || (options.srvHost || options.hosts?.[0]?.host) !== config.host) fail('Shared Stripe connection identity mismatch.');
  await verifyPaymentIndexes(); // Verify only: never provision financial schema at startup.
  const session = await connection.startSession();
  try { await session.withTransaction(async () => {
    if (config.scope === 'all-eligible') {
      for (const model of [Student, User, AcademicTerm, ExtraHoursRequest, ExtraHoursPaymentEvidence]) {
        await model.findOne().select('_id').session(session).lean();
      }
      return;
    }
    const requests = await ExtraHoursRequest.find({ _id: { $in: config.requestIds } }).session(session).lean();
    if (requests.length !== config.requestIds.length) fail('Approved Stripe request scope is incomplete.');
    for (const r of requests) if (r.requestStatus !== 'SUBMITTED' || r.coordinatorDecision !== 'APPROVED'
      || r.paymentChoice !== 'PAY_NOW' || !(r.paymentChoiceConfirmedAt instanceof Date)
      || !Number.isFinite(r.paymentChoiceConfirmedAt.getTime()) || !['PAYMENT_PENDING', 'PAID'].includes(r.settlementStatus)) fail('Approved Stripe request scope is not Pay Now.');
    await ExtraHoursPaymentEvidence.findOne().session(session).lean();
  }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' }); } finally { await session.endSession(); }
  const stripe = provider || createStripeCheckoutProvider(config.stripe);
  if (stripe.provider !== 'STRIPE' || stripe.sandbox !== true || stripe.merchantId !== config.stripe.accountId) fail('Approved test Stripe account required.');
  const scopedProvider = { ...stripe, async webhook(args) {
    return stripe.webhook({ ...args, findAttempt: async query => {
      const attempt = await args.findAttempt(query);
      return attempt && (config.scope === 'all-eligible' || config.requestIds.includes(String(attempt.requestId))) ? attempt : null;
    } });
  } };
  async function check({ requestId, actor }, session = null) {
    if (config.scope !== 'all-eligible' && !config.requestIds.includes(String(requestId))) throw Object.assign(new Error('Request unavailable.'), { status: 404, code: 'REQUEST_NOT_FOUND' });
    const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId: actor.studentId }).session(session).lean();
    if (!request) throw Object.assign(new Error('Request unavailable.'), { status: 404, code: 'REQUEST_NOT_FOUND' });
    if (config.scope === 'all-eligible' && (!await Student.exists({ _id: actor.studentId, userId: actor.id, studentType: 'ADVISING', enrollmentStatus: 'active' }).session(session)
        || !await User.exists({ _id: actor.id, role: 'STUDENT', accountStatus: 'ACTIVE' }).session(session)
        || !await AcademicTerm.exists({ _id: request.academicTermId }).session(session))) {
      throw Object.assign(new Error('An active Advising Student and valid academic term are required.'), { status: 403, code: 'FORBIDDEN' });
    }
    return request;
  }
  return createPaymentRuntime({ check, provider: scopedProvider, walletEnabled: false });
}
