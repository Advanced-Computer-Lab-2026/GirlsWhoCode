import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import express from 'express';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { createExtraHoursWalletPaymentService, walletPaymentStore } from '../src/services/extraHoursWalletPaymentService.js';
import { createExtraHoursWalletPaymentRouter } from '../src/routes/extraHoursWalletPaymentRoutes.js';
import { createExtraHoursImmediatePaymentRouter } from '../src/routes/extraHoursImmediatePaymentRoutes.js';
import { walletRouter } from '../src/routes/walletRoutes.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { extraHoursPaymentVerifier } from '../src/services/extraHoursPaymentEvidenceService.js';
import { activateReq92SharedWallet } from '../src/services/req92SharedWalletRuntime.js';
import { sharedWalletPaymentDispatch } from '../src/services/sharedWalletPaymentDispatch.js';
import { activateReq91SharedStripe } from '../src/services/req91SharedStripeRuntime.js';
import { createExtraHoursHostedPaymentService } from '../src/services/extraHoursHostedPaymentService.js';
import { stripeProviderFixture, fictionalStripeConfig } from './fixtures/stripeProviderFixture.js';

// No dotenv, application startup, Stripe client, application URI, or env changes.
// The only writable database is generated here on a verified owned mongod.
const executable = process.argv.find(a => a.startsWith('--mongod-path='))?.slice('--mongod-path='.length);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child, adminClient, database, port;
try {
  assert.ok(executable, 'Supply the existing approved mongod executable with --mongod-path=');
  assert.equal(spawnSync(executable, ['--version'], { stdio: 'ignore', windowsHide: true, timeout: 10000 }).status, 0);
  port = await new Promise((resolvePort, reject) => {
    const probe = net.createServer(); probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const value = probe.address().port; probe.close(() => resolvePort(value)); });
  });
  const dataPath = await mkdtemp(join(tmpdir(), 'gwc-wallet-'));
  child = spawn(executable, ['--replSet', 'gwc-wallet-isolated', '--bind_ip', '127.0.0.1', '--port', String(port),
    '--dbpath', dataPath, '--logpath', join(dataPath, 'mongod.log')], { stdio: 'ignore', windowsHide: true });
  let startupFailed = false; child.once('error', () => { startupFailed = true; });
  for (let i = 0; i < 40; i++) {
    assert.ok(!startupFailed && child.exitCode === null, 'Owned mongod failed');
    const candidate = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 500 });
    try { await candidate.connect(); adminClient = candidate; break; }
    catch { await candidate.close(); await sleep(100); }
  }
  assert.ok(adminClient, 'Owned mongod unavailable');
  const admin = adminClient.db('admin'), status = await admin.command({ serverStatus: 1 }), options = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(Number(status.pid), child.pid);
  assert.equal(resolve(options.parsed.storage.dbPath).toLowerCase(), resolve(dataPath).toLowerCase());
  await admin.command({ replSetInitiate: { _id: 'gwc-wallet-isolated', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  let ready = false;
  for (let i = 0; i < 80; i++) { if ((await admin.command({ hello: 1 })).isWritablePrimary) { ready = true; break; } await sleep(100); }
  assert.ok(ready, 'Owned replica set failed to elect primary');
  database = `gwc_wallet_test_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(`mongodb://127.0.0.1:${port}/${database}?replicaSet=gwc-wallet-isolated&directConnection=true`, { autoCreate: false, autoIndex: false });
  await test('wallet-only owned disposable replica-set verification', async t => {
    for (const model of Object.values(mongoose.models)) { await model.createCollection(); await model.createIndexes(); }
    const fixture = await seedReq92DemoFixture(database);
    const actor = { id: String(fixture.user._id), studentId: String(fixture.profile._id), actor: 'advising_student', studentType: 'ADVISING' };
    const service = createExtraHoursWalletPaymentService();
    const request = () => fixture.newRequest({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    const resetWallet = balance => StudentWallet.updateOne({ studentId: fixture.profile._id }, { $set: { balance } });
    const balance = async () => (await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance;
    const unchanged = async r => ({ request: await ExtraHoursRequest.findById(r._id).lean(), wallet: await StudentWallet.findOne({ studentId: fixture.profile._id }).lean(),
      records: await ExtraHoursFinancialRecord.find({ extraHoursRequestId: r._id }).lean(), evidence: await ExtraHoursPaymentEvidence.find({ requestId: r._id }).lean() });

    await t.test('real protected wallet HTTP payment connects balance/history and writes one independent proof', async () => {
      await resetWallet(1000); const r = await request();
      const app = express(); app.use(express.json());
      // Test-only session adapter; real role/ownership middleware reloads synthetic DB users.
      app.use((req, _res, next) => { req.session = { userId: actor.id, csrfToken: 'synthetic-wallet-token' }; next(); });
      app.use('/api/wallets', walletRouter);
      app.use('/api/extra-hours-payments', createExtraHoursWalletPaymentRouter({ service }));
      app.use((error, _req, res, _next) => { res.status(error.status || 500).json({ error: { code: error.code } }); });
      const server = app.listen(0, '127.0.0.1'); await new Promise(resolveServer => server.once('listening', resolveServer));
      const origin = `http://127.0.0.1:${server.address().port}`;
      try {
        const before = await unchanged(r);
        const csrfDenied = await fetch(`${origin}/api/extra-hours-payments/${r._id}/wallet-payment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        assert.equal(csrfDenied.status, 403); assert.deepEqual(await unchanged(r), before);
        const paid = await fetch(`${origin}/api/extra-hours-payments/${r._id}/wallet-payment`, { method: 'POST', headers: {
          'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-CSRF-Token': 'synthetic-wallet-token' }, body: '{}' });
        assert.equal(paid.status, 200); assert.equal((await paid.json()).data.amountPiasters, 60025);
        assert.equal(await balance(), 399.75);
        const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: r._id }).lean();
        const settled = await ExtraHoursRequest.findById(r._id).lean();
        assert.equal(ledger.status, 'SUCCEEDED'); assert.equal(ledger.settlementOption, 'WALLET'); assert.equal(ledger.balanceAfter, 399.75);
        const session = await mongoose.startSession();
        try { assert.equal((await extraHoursPaymentVerifier.verify({ request: settled, record: ledger, session })).verified, true); }
        finally { await session.endSession(); }
        const history = await (await fetch(`${origin}/api/wallets/me?page=1&limit=10`)).json();
        assert.equal(history.data.balance, 399.75); assert.equal(history.data.transactions[0].type, 'PAYMENT_DEBIT');
        assert.equal(history.data.transactions[0].paymentReference, ledger.transactionReference);
        assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: r._id }), 1);
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: r._id }), 1);
        await assert.rejects(service.pay({ requestId: String(r._id), actor }), { code: 'PAYMENT_STATE_CONFLICT' });
        assert.equal(await balance(), 399.75);
      } finally { await new Promise(resolveServer => server.close(resolveServer)); }
    });
    await t.test('same-request races settle and debit exactly once with real MongoDB transaction retries', async () => {
      await resetWallet(1000); const r = await request(), args = { requestId: String(r._id), actor };
      const results = await Promise.allSettled([service.pay(args), service.pay(args)]);
      assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
      assert.equal(results.filter(result => result.status === 'rejected').length, 1);
      assert.equal(await balance(), 399.75);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: r._id }), 1);
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: r._id }), 1);
    });
    await t.test('two different requests cannot overspend a shared wallet concurrently', async () => {
      await resetWallet(1000); const requests = await Promise.all([request(), request()]);
      const results = await Promise.allSettled(requests.map(r => service.pay({ requestId: String(r._id), actor })));
      assert.equal(results.filter(result => result.status === 'fulfilled').length, 1); assert.equal(await balance(), 399.75);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: { $in: requests.map(r => r._id) } }), 1);
    });
    await t.test('insufficient funds and foreign ownership leave all financial state unchanged', async () => {
      await resetWallet(600.24); const r = await request(), before = await unchanged(r);
      await assert.rejects(service.pay({ requestId: String(r._id), actor }), { code: 'INSUFFICIENT_WALLET_BALANCE' });
      await assert.rejects(service.pay({ requestId: String(r._id), actor: { ...actor, id: String(fixture.other._id), studentId: String(fixture.otherProfile._id) } }), { code: 'REQUEST_NOT_FOUND' });
      assert.deepEqual(await unchanged(r), before);
    });
    await t.test('pending and UNKNOWN gateway attempts block wallet even without reservation or ledger', async () => {
      await resetWallet(1000);
      for (const status of ['PENDING', 'UNKNOWN']) {
        const r = await request();
        await ExtraHoursGatewayAttempt.create({ requestId: r._id, studentId: fixture.profile._id, academicTermId: fixture.term._id,
          recordId: new mongoose.Types.ObjectId(), initiatedBy: fixture.user._id, provider: 'STRIPE', merchantId: 'acct_SYNTHETIC',
          amountPiasters: 60025, currency: 'EGP', status, expiresAt: new Date(Date.now() + 3600000) });
        const before = await unchanged(r);
        await assert.rejects(service.pay({ requestId: String(r._id), actor }), { code: 'PAYMENT_STATE_CONFLICT' });
        assert.deepEqual(await unchanged(r), before);
      }
    });
    await t.test('evidence failure rolls back request, wallet debit and ledger in the real transaction', async () => {
      await resetWallet(1000); const r = await request(), before = await unchanged(r);
      const failing = createExtraHoursWalletPaymentService({ runTransaction: async work => {
        const session = await mongoose.startSession();
        try { return await session.withTransaction(() => {
          const store = walletPaymentStore(session), record = store.record;
          store.record = async (...args) => { await record(...args); throw Error('synthetic post-evidence failure'); };
          return work(store);
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }); }
        finally { await session.endSession(); }
      } });
      await assert.rejects(failing.pay({ requestId: String(r._id), actor }), /synthetic post-evidence failure/);
      assert.deepEqual(await unchanged(r), before);
    });
    await t.test('shared wallet readiness defaults off; independent wallet scope coexists with unchanged Stripe scope', async () => {
      await resetWallet(1000); const walletRequest = await request(), stripeRequest = await request();
      const mock = stripeProviderFixture();
      const stripe = await activateReq91SharedStripe({ host: '127.0.0.1', database, requestIds: [String(stripeRequest._id)], stripe: fictionalStripeConfig }, mongoose.connection, { provider: mock.provider });
      const walletArgs = { requestId: String(walletRequest._id), actor }, stripeArgs = { requestId: String(stripeRequest._id), actor };
      const before = await unchanged(walletRequest);
      const disabled = sharedWalletPaymentDispatch({ wallet: await activateReq92SharedWallet(null), stripe, stripeRequestIds: [stripeArgs.requestId] });
      const readiness = await disabled.get(walletArgs);
      assert.equal(readiness.walletEnabled, false); assert.equal(readiness.walletBalancePiasters, 100000);
      await assert.rejects(disabled.pay(walletArgs), { code: 'WALLET_DISABLED' }); assert.deepEqual(await unchanged(walletRequest), before);
      const app = express(); app.use(express.json());
      app.use((req, _res, next) => { req.session = req.get('x-synthetic-anonymous') ? {} : { userId: actor.id, csrfToken: 'synthetic-token' }; next(); });
      app.use('/api/extra-hours-payments', createExtraHoursImmediatePaymentRouter({ runtime: () => disabled }));
      app.use((error, _req, res, _next) => { res.status(error.status || 500).json({ error: { code: error.code } }); });
      const server = app.listen(0, '127.0.0.1'); await new Promise(resolveServer => server.once('listening', resolveServer));
      const base = `http://127.0.0.1:${server.address().port}/api/extra-hours-payments/${walletArgs.requestId}`;
      try {
        const response = await fetch(`${base}/immediate-payment`);
        assert.equal(response.status, 200); assert.equal((await response.json()).data.walletEnabled, false);
        assert.equal((await fetch(`${base}/immediate-payment`, { headers: { 'x-synthetic-anonymous': 'yes' } })).status, 401);
        assert.equal((await fetch(`${base}/wallet-payment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
        const denied = await fetch(`${base}/wallet-payment`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-CSRF-Token': 'synthetic-token' }, body: '{}' });
        assert.equal(denied.status, 503); assert.equal((await denied.json()).error.code, 'WALLET_DISABLED');
      } finally { await new Promise(resolveServer => server.close(resolveServer)); }
      assert.deepEqual(await unchanged(walletRequest), before);
      // The reviewed shared candidate spends its exact balance; verify zero is
      // retained as a valid wallet balance during paid-scope restart and rollback.
      await resetWallet(600.25);
      const config = { host: '127.0.0.1', database, requestIds: [walletArgs.requestId], approvalReference: 'FICTIONAL-WALLET-TEST' };
      const wallet = await activateReq92SharedWallet(config);
      const dispatch = sharedWalletPaymentDispatch({ wallet, stripe, stripeRequestIds: [stripeArgs.requestId] });
      assert.equal((await dispatch.get(walletArgs)).walletEnabled, true);
      await assert.rejects(dispatch.get({ ...walletArgs, actor: { ...actor, studentId: String(fixture.otherProfile._id) } }), { code: 'REQUEST_NOT_FOUND' });
      const stripeReady = await dispatch.get(stripeArgs);
      assert.equal(stripeReady.walletEnabled, false); assert.equal(stripeReady.gatewayEnabled, true);
      await assert.rejects(dispatch.pay(stripeArgs), { code: 'WALLET_DISABLED' });
      await dispatch.pay(walletArgs); await assert.rejects(dispatch.pay(walletArgs), { code: 'PAYMENT_STATE_CONFLICT' });
      await dispatch.initiate(stripeArgs);
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: stripeRequest._id }).lean();
      const event = mock.event(mock.complete(attempt));
      await Promise.all([stripe.webhook(event), stripe.webhook(event), dispatch.reconcile(stripeArgs)]);
      assert.equal((await dispatch.get(walletArgs)).paymentVerified, true);
      assert.equal((await dispatch.get(stripeArgs)).paymentVerified, true);
      assert.equal(await balance(), 0);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: { $in: [walletRequest._id, stripeRequest._id] } }), 2);
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: { $in: [walletRequest._id, stripeRequest._id] } }), 2);
      // Paid wallet scope can restart, and disabling execution retains verified reads.
      await activateReq92SharedWallet(config);
      const off = sharedWalletPaymentDispatch({ wallet: await activateReq92SharedWallet(null), stripe, stripeRequestIds: [stripeArgs.requestId] });
      assert.equal((await off.get(walletArgs)).paymentVerified, true);
      await assert.rejects(off.pay(walletArgs), { code: 'WALLET_DISABLED' });
      await assert.rejects(activateReq92SharedWallet({ ...config, requestIds: [stripeArgs.requestId] }), /gateway attempt/);
    });
    await t.test('all-eligible mode admits multiple owners and future requests without an allowlist and rechecks live eligibility', async () => {
      const stripeOnly = await request();
      const config = { host: '127.0.0.1', database, scope: 'all-eligible', requestIds: [],
        stripeRequestIds: [String(stripeOnly._id)], approvalReference: 'FICTIONAL-ALL-ELIGIBLE-TEST' };
      const all = await activateReq92SharedWallet(config);
      await resetWallet(2000);
      // These requests are created after runtime activation, not enumerated in config.
      const first = await request();
      const second = await fixture.newRequest({ studentId: fixture.otherProfile._id, requestedByUserId: fixture.other._id,
        paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
      const firstArgs = { requestId: String(first._id), actor };
      const otherActor = { ...actor, id: String(fixture.other._id), studentId: String(fixture.otherProfile._id) };
      const secondArgs = { requestId: String(second._id), actor: otherActor };
      assert.equal((await all.get(firstArgs)).walletEnabled, true);
      assert.equal((await all.get(secondArgs)).walletEnabled, false); // No wallet is auto-created.
      await assert.rejects(all.pay(secondArgs), { code: 'INSUFFICIENT_WALLET_BALANCE' });
      assert.equal(await StudentWallet.countDocuments({ studentId: fixture.otherProfile._id }), 0);
      await StudentWallet.create({ studentId: fixture.otherProfile._id, balance: 1000 }); // Synthetic fixture only.
      assert.equal((await all.get(secondArgs)).walletEnabled, true);
      await assert.rejects(all.pay({ ...firstArgs, actor: otherActor }), { code: 'REQUEST_NOT_FOUND' });
      await all.pay(firstArgs); await all.pay(secondArgs);
      assert.equal((await all.get(firstArgs)).paymentVerified, true);
      assert.equal((await all.get(secondArgs)).paymentVerified, true);
      assert.equal((await StudentWallet.findOne({ studentId: fixture.otherProfile._id }).lean()).balance, 399.75);
      await assert.rejects(all.pay(firstArgs), { code: 'PAYMENT_STATE_CONFLICT' });
      await assert.rejects(all.pay({ requestId: String(stripeOnly._id), actor }), { code: 'REQUEST_NOT_FOUND' });
      const future = await request(), futureArgs = { requestId: String(future._id), actor };
      const before = await unchanged(future);
      const Student = mongoose.model('Student'), User = mongoose.model('User');
      for (const update of [{ enrollmentStatus: 'inactive' }, { studentType: 'NORMAL' }]) {
        await Student.updateOne({ _id: fixture.profile._id }, { $set: update });
        assert.equal((await all.get(futureArgs)).walletEnabled, false);
        await assert.rejects(all.pay(futureArgs), { status: 403, code: 'FORBIDDEN' });
        assert.deepEqual(await unchanged(future), before);
        await Student.updateOne({ _id: fixture.profile._id }, { $set: { enrollmentStatus: 'active', studentType: 'ADVISING' } });
      }
      await User.updateOne({ _id: fixture.user._id }, { $set: { accountStatus: 'INACTIVE' } });
      assert.equal((await all.get(futureArgs)).walletEnabled, false);
      await assert.rejects(all.pay(futureArgs), { code: 'FORBIDDEN' });
      await User.updateOne({ _id: fixture.user._id }, { $set: { accountStatus: 'ACTIVE' } });
      await all.pay(futureArgs); assert.equal(await balance(), 799.50);
      const unknownTerm = await fixture.newRequest({ academicTermId: new mongoose.Types.ObjectId(), paymentChoice: 'PAY_NOW',
        paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
      const unknownTermArgs = { requestId: String(unknownTerm._id), actor }, unknownTermBefore = await unchanged(unknownTerm);
      assert.equal((await all.get(unknownTermArgs)).walletEnabled, false);
      await assert.rejects(all.pay(unknownTermArgs), { code: 'FORBIDDEN' });
      assert.deepEqual(await unchanged(unknownTerm), unknownTermBefore);
      const unfunded = await request(); await resetWallet(0);
      assert.equal((await all.get({ requestId: String(unfunded._id), actor })).walletEnabled, false);
      await assert.rejects(all.pay({ requestId: String(unfunded._id), actor }), { code: 'INSUFFICIENT_WALLET_BALANCE' });
      await resetWallet(1000);
      const orphan = await request();
      await ExtraHoursPaymentEvidence.create({ studentId: fixture.profile._id, requestId: orphan._id, academicTermId: fixture.term._id,
        recordId: new mongoose.Types.ObjectId(), amountPiasters: 60025, currency: 'EGP', paymentMethod: 'WALLET',
        provider: 'INTERNAL_WALLET', transactionReference: 'SYNTHETIC-ORPHAN', transactionKey: 'wallet:SYNTHETIC-ORPHAN', verifiedAt: new Date() });
      const orphanArgs = { requestId: String(orphan._id), actor }, orphanBefore = await unchanged(orphan);
      assert.equal((await all.get(orphanArgs)).walletEnabled, false);
      await assert.rejects(all.pay(orphanArgs), { code: 'PAYMENT_STATE_CONFLICT' });
      assert.deepEqual(await unchanged(orphan), orphanBefore);
      await activateReq92SharedWallet(config); // Other students' ineligible history does not prevent restart.
    });
    await t.test('combined all-eligible runtime exposes both methods and verifies either settlement exactly once', async () => {
      await resetWallet(2000);
      const mock = stripeProviderFixture();
      const stripe = await activateReq91SharedStripe({ host: '127.0.0.1', database, scope: 'all-eligible', requestIds: [], stripe: fictionalStripeConfig }, mongoose.connection, { provider: mock.provider });
      const wallet = await activateReq92SharedWallet({ host: '127.0.0.1', database, scope: 'all-eligible', requestIds: [], stripeRequestIds: [], approvalReference: 'FICTIONAL-COMBINED-TEST' });
      const dispatch = sharedWalletPaymentDispatch({ stripe, wallet, stripeScope: 'all-eligible' });
      const r = await request(), args = { requestId: String(r._id), actor };
      const ready = await dispatch.get(args);
      assert.equal(ready.gatewayConfigured, true); assert.equal(ready.gatewayEnabled, true); assert.equal(ready.walletEnabled, true);
      await assert.rejects(stripe.pay(args), { code: 'WALLET_DISABLED' });
      await assert.rejects(dispatch.get({ ...args, actor: { ...actor, id: String(fixture.otherProfile.userId) } }), { code: 'FORBIDDEN' });
      await dispatch.pay(args);
      const paid = await dispatch.get(args);
      assert.equal(paid.paymentVerified, true); assert.equal(paid.payment.paymentMethod, 'WALLET');
      assert.equal(paid.walletEnabled, false); assert.equal(paid.gatewayEnabled, false);
      await assert.rejects(dispatch.initiate(args));
      const second = await request(), secondArgs = { requestId: String(second._id), actor };
      assert.equal((await dispatch.get(secondArgs)).gatewayEnabled, true);
      await dispatch.initiate(secondArgs);
      const reserved = await dispatch.get(secondArgs);
      assert.equal(reserved.walletEnabled, false); assert.ok(reserved.attempt);
      await assert.rejects(dispatch.pay(secondArgs), { code: 'PAYMENT_STATE_CONFLICT' });
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: second._id }).lean();
      await stripe.webhook(mock.event(mock.complete(attempt)));
      const gatewayPaid = await dispatch.get(secondArgs);
      assert.equal(gatewayPaid.paymentVerified, true); assert.equal(gatewayPaid.payment.paymentMethod, 'PAYMENT_GATEWAY');
      assert.equal(gatewayPaid.gatewayEnabled, false); assert.equal(gatewayPaid.walletEnabled, false);
      for (const id of [r._id, second._id]) {
        assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: id }), 1);
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: id }), 1);
      }
      assert.equal(mock.sessions.size, 1);
    });
    await t.test('wallet versus mocked Stripe races cannot create two settlements or debit and charge together', async () => {
      const all = await activateReq92SharedWallet({ host: '127.0.0.1', database, scope: 'all-eligible', requestIds: [], stripeRequestIds: [], approvalReference: 'FICTIONAL-ALL-RACE-TEST' });
      for (let repeat = 0; repeat < 3; repeat++) {
        await resetWallet(1000); const r = await request(), args = { requestId: String(r._id), actor };
        const mock = stripeProviderFixture(), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
        const results = await Promise.allSettled([all.pay(args), gateway.initiate(args)]);
        assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
        assert.equal(results.filter(result => result.status === 'rejected').length, 1);
        const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: r._id }).lean();
        if (attempt) {
          await gateway.webhook(mock.event(mock.complete(attempt)));
          assert.equal(await balance(), 1000); assert.equal(mock.sessions.size, 1);
        } else { assert.equal(await balance(), 399.75); assert.equal(mock.sessions.size, 0); }
        assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: r._id }), 1);
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: r._id }), 1);
        const settled = await ExtraHoursRequest.findById(r._id).lean();
        assert.equal(settled.settlementStatus, 'PAID');
        assert.equal(settled.statusHistory.filter(row => row.value === 'PAID').length, 1);
      }
    });
    await t.test('normal application entry point exposes authenticated readiness but keeps shared wallet execution disabled', async () => {
      const r = await request();
      const apiPort = await new Promise((resolvePort, reject) => {
        const probe = net.createServer(); probe.once('error', reject);
        probe.listen(0, '127.0.0.1', () => { const value = probe.address().port; probe.close(() => resolvePort(value)); });
      });
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(REQ91_|REQ92_|STRIPE_|PAYMOB_|DOTENV_|VITE_)|^(MONGO_URI|SESSION_SECRET|NODE_OPTIONS)$/.test(key)));
      Object.assign(env, { NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(apiPort), CLIENT_ORIGINS: `http://127.0.0.1:${apiPort}`,
        MONGO_URI: `mongodb://127.0.0.1:${port}/${database}?replicaSet=gwc-wallet-isolated&directConnection=true`,
        SESSION_SECRET: randomBytes(48).toString('hex'), DOTENV_CONFIG_PATH: join(tmpdir(), `wallet-no-env-${randomUUID()}`), DOTENV_CONFIG_QUIET: 'true' });
      const backend = spawn(process.execPath, ['src/index.js'], { cwd: fileURLToPath(new URL('../', import.meta.url)), env, stdio: 'ignore', windowsHide: true });
      const origin = `http://127.0.0.1:${apiPort}`;
      try {
        let healthy = false;
        for (let i = 0; i < 100; i++) {
          assert.equal(backend.exitCode, null, 'Owned isolated backend exited');
          try { if ((await fetch(`${origin}/api/health`)).ok) { healthy = true; break; } } catch { /* startup */ }
          await sleep(100);
        }
        assert.ok(healthy);
        const login = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: fixture.user.gucEmail, password: fixture.password }) });
        assert.equal(login.status, 200);
        const cookie = login.headers.get('set-cookie').split(';')[0];
        const csrf = await (await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie: cookie } })).json();
        const base = `${origin}/api/extra-hours-payments/${r._id}`;
        assert.equal((await fetch(`${base}/immediate-payment`)).status, 401);
        const response = await fetch(`${base}/immediate-payment`, { headers: { Cookie: cookie } });
        assert.equal(response.status, 200); const data = (await response.json()).data;
        assert.equal(data.walletEnabled, false); assert.equal(data.gatewayConfigured, false);
        assert.equal(data.amountPiasters, 60025);
        const before = await unchanged(r);
        const headers = { Cookie: cookie, Origin: origin, 'X-CSRF-Token': csrf.data.csrfToken, 'Content-Type': 'application/json' };
        const denied = await fetch(`${base}/wallet-payment`, { method: 'POST', headers, body: '{}' });
        assert.equal(denied.status, 503); assert.equal((await denied.json()).error.code, 'WALLET_DISABLED');
        assert.equal((await fetch(`${base}/gateway-payment`, { method: 'POST', headers, body: '{}' })).status, 503);
        const callback = await fetch(`${origin}/api/extra-hours-payments/stripe/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        assert.equal(callback.status, 503); assert.equal((await callback.json()).error.code, 'PAYMENT_DISABLED');
        assert.deepEqual(await unchanged(r), before);
      } finally {
        if (backend.exitCode === null) { backend.kill(); await Promise.race([new Promise(resolveBackend => backend.once('exit', resolveBackend)), sleep(3000)]); }
      }
    });
  });
} catch (error) {
  console.error('Wallet disposable verification failed:', error.name, error.code || 'LOCAL_TEST_FAILURE');
  process.exitCode = 1;
} finally {
  try {
    if (database && mongoose.connection.name === database && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === port) {
      await mongoose.connection.dropDatabase(); // Only this runner's generated, owned database.
    }
  } finally {
    await mongoose.disconnect(); await adminClient?.close();
    if (child && child.exitCode === null) { child.kill(); await Promise.race([new Promise(resolveChild => child.once('exit', resolveChild)), sleep(5000)]); }
  }
  // Retain the owned temporary directory/log. Never delete existing files.
}
