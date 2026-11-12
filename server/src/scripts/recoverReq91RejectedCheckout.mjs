import 'dotenv/config';
import dns from 'node:dns';
import net from 'node:net';
import { readFile, writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import { stripeCheckoutConfig } from '../services/stripeCheckoutProvider.js';
import { planRejectedCheckoutRecovery, applyRejectedCheckoutRecovery, recoveryDigest } from '../services/req91RejectedCheckoutRecovery.js';

// One reviewed request only. No Session/payment creation API exists in this tool.
const scope = Object.freeze({ requestId: '6af5a66d64c2c17cca0e7405', attemptId: '6af5ad4e81bfc3f82a1a318b',
  recordId: '6af5ad4e81bfc3f82a1a318c', studentId: 'fd8fcba076e8aae1989f4877',
  termId: '8503c1cbd25f94ae77aea117', amountPiasters: 80000, accountId: 'acct_1UaTCXPWQ1eutB2I' });
const argument = name => process.argv.find(a => a.startsWith(`${name}=`))?.slice(name.length + 1);
const id = value => new mongoose.Types.ObjectId(value);
dns.setServers(['8.8.8.8', '1.1.1.1']);
try {
  const uri = new URL(process.env.MONGO_URI);
  if (uri.protocol !== 'mongodb+srv:' || uri.hostname !== 'cluster0.8p1giqu.mongodb.net' || uri.pathname !== '/acl_eval_sprint1'
      || uri.searchParams.get('tls') === 'false' || uri.searchParams.get('ssl') === 'false'
      || [...uri.searchParams.keys()].some(k => /invalid|insecure/i.test(k))) throw Error('TARGET_REFUSED');
  const config = stripeCheckoutConfig();
  if (config?.accountId !== scope.accountId) throw Error('STRIPE_SCOPE_REFUSED');
  const stripe = new Stripe(config.secretKey, { timeout: 15000, maxNetworkRetries: 0 });
  await mongoose.connect(process.env.MONGO_URI, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  const readState = async session => ({
    request: await db.collection('extrahoursrequests').findOne({ _id: id(scope.requestId) }, { session }),
    attempts: await db.collection('extrahoursgatewayattempts').find({ requestId: id(scope.requestId) }, { session }).toArray(),
    records: await db.collection('extrahoursfinancialrecords').find({ extraHoursRequestId: id(scope.requestId) }, { session }).toArray(),
    evidenceCount: await db.collection('extrahourspaymentevidences').countDocuments({ requestId: id(scope.requestId) }, { session }),
  });
  const readRemote = async state => {
    const account = await stripe.accounts.retrieve();
    if (account.id !== scope.accountId || !state.attempts[0]?.createdAt) throw Error('REMOTE_SCOPE_REFUSED');
    const created = { gte: Math.floor(state.attempts[0].createdAt.getTime() / 1000) - 60 };
    // Deliberately conservative: any account Session or intent in the window
    // blocks recovery, even if its metadata looks unrelated. Paginate completely.
    let sessionCount = 0, paymentIntentCount = 0, chargeCount = 0, linkedEventCount = 0;
    for await (const ignored of stripe.checkout.sessions.list({ created, limit: 100 })) { void ignored; sessionCount++; }
    for await (const ignored of stripe.paymentIntents.list({ created, limit: 100 })) { void ignored; paymentIntentCount++; }
    for await (const ignored of stripe.charges.list({ created, limit: 100 })) { void ignored; chargeCount++; }
    for await (const event of stripe.events.list({ created, limit: 100 })) {
      const metadata = event.data.object.metadata;
      if (metadata?.attemptId === scope.attemptId || metadata?.requestId === scope.requestId) linkedEventCount++;
    }
    return { accountId: account.id, sessionCount, paymentIntentCount, chargeCount, linkedEventCount };
  };
  const approvedPath = argument('--approved-plan');
  if (!approvedPath) {
    const state = await readState();
    const remote = await readRemote(state);
    const plan = planRejectedCheckoutRecovery({ scope, state, remote, preparedAt: new Date() });
    const output = argument('--output');
    if (output) await writeFile(output, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ mode: 'READ_ONLY_PLAN', remote, plan, approvalDigest: recoveryDigest(plan) }));
  } else {
    const approvedPlan = JSON.parse(await readFile(approvedPath, 'utf8'));
    if (argument('--approval-digest') !== recoveryDigest(approvedPlan)) throw Error('EXACT_PLAN_APPROVAL_REQUIRED');
    // Backend must be stopped before the operator-only update; refuse any TCP listener.
    const stopped = await new Promise(resolve => {
      const socket = net.connect({ host: '127.0.0.1', port: 5000 });
      socket.setTimeout(2000);
      socket.once('connect', () => { socket.destroy(); resolve(false); });
      socket.once('timeout', () => { socket.destroy(); resolve(false); });
      socket.once('error', error => resolve(error.code === 'ECONNREFUSED'));
    });
    if (!stopped) throw Error('STOP_APPROVED_BACKEND_FIRST');
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await applyRejectedCheckoutRecovery({ approvedPlan, scope, readState, readRemote,
          collection: db.collection('extrahoursgatewayattempts'), session });
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    } finally { await session.endSession(); }
    console.log(JSON.stringify({ mode: 'APPLIED_APPROVED_PLAN', attemptId: scope.attemptId, status: 'UNKNOWN' }));
  }
} catch (error) {
  // Never print the original driver/SDK exception or its credential-bearing context.
  console.error(JSON.stringify({ recoveryFailed: true, errorType: error.name,
    reason: ['RECOVERY_PREFLIGHT_REFUSED', 'TARGET_REFUSED', 'STRIPE_SCOPE_REFUSED', 'REMOTE_SCOPE_REFUSED',
      'EXACT_PLAN_APPROVAL_REQUIRED', 'STOP_APPROVED_BACKEND_FIRST'].includes(error.message) ? error.message : 'CHECK_FAILED_NO_RECOVERY_APPLIED' }));
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
