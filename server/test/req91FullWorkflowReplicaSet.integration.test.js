import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { extraHoursPaymentVerifier } from '../src/services/extraHoursPaymentEvidenceService.js';
import { createExtraHoursHostedPaymentService } from '../src/services/extraHoursHostedPaymentService.js';
import { createExtraHoursWalletPaymentService } from '../src/services/extraHoursWalletPaymentService.js';
import { activateReq91Payments } from '../src/services/req91PaymentRuntime.js';
import { req91ProviderFixture } from './fixtures/req91ProviderFixture.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { Schedule } from '../src/models/Schedule.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
for (const method of ['wallet', 'gateway', 'failed', 'pending', 'cancelled']) test(`91 normal UI Advisor -> Coordinator -> Pay Now ${method}`, {
  skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' || !process.env.REQ92_DEMO_BROWSER_PATH,
}, async t => {
  const dbName = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const port = await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); }); });
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), CLIENT_ORIGINS: '', REQ92_LOCAL_PAY_LATER: 'disabled', REQ91_LOCAL_PAY_NOW: 'disabled',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: dbName,
    MONGO_URI: `mongodb://127.0.0.1:27099/${dbName}?replicaSet=req92-isolated&directConnection=true`, SESSION_SECRET: randomBytes(48).toString('hex') };
  delete env.NODE_OPTIONS;
  await mongoose.connect(env.MONGO_URI, { autoCreate: false, autoIndex: false });
  let child;
  const directory = await mkdtemp(join(tmpdir(), 'gwc-req92-workflow-'));
  async function stop() {
    if (child && child.exitCode === null) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await Promise.race([exited, sleep(5000)]); }
    child = null;
  }
  t.after(async () => {
    await stop();
    try { if (mongoose.connection.name === dbName && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
    if (resolve(join(directory, '..')) === resolve(tmpdir()) && basename(directory).startsWith('gwc-req92-workflow-')) await rm(directory, { recursive: true, force: true });
  });
  async function start(enabled) {
    await stop(); let logs = '';
    child = spawn(process.execPath, [enabled ? 'test/helpers/req91TestServer.mjs' : 'src/index.js'], { cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...env, REQ91_LOCAL_PAY_NOW: enabled ? 'enabled' : 'disabled' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
    let failed; child.once('error', error => { failed = error; });
    for (let i = 0; i < 150; i++) {
      if (failed || child.exitCode !== null) throw new Error(`Normal server failed: ${logs.replace(/mongodb[^\s"']*/g, '[database configuration]')}`);
      if (logs.includes('API running at')) { assert.equal((await fetch(`${origin}/api/health`)).status, 200); return; }
      await sleep(100);
    }
    throw new Error('Normal server startup timeout');
  }
  const fixture = await seedReq92DemoFixture(dbName, { workflow: true });
  assert.equal(fixture.request, null);
  assert.equal(await ExtraHoursRequest.countDocuments({}), 0);
  assert.equal(await StudentInstallment.countDocuments({}), 0);
  const beforeSchedule = await Schedule.findOne({ studentId: fixture.profile._id }).lean();
  assert.ok(beforeSchedule.courseAssignments.every(item => item.assignedSlotIds.length === 0));
  const authorization = request => selectExtraHoursAuthorization({ requests: [request], courseId: fixture.courseId,
    courseCreditHours: 1, selectedHours: 31, standardAllowedHours: 30 });
  await start(false);
  async function login(user) {
    const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.gucEmail, password: fixture.password }) });
    assert.equal(response.status, 200);
    const Cookie = response.headers.get('set-cookie').split(';')[0];
    const token = await (await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie } })).json();
    return { Cookie, Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': token.data.csrfToken };
  }
  const { runReq92DemoBrowser } = await import('./helpers/req92DemoBrowser.mjs');
  const result = await runReq92DemoBrowser({ fixture, apiPort: port, mode: 'development', expectedAmount: '800', payNow: method === 'wallet' ? 'wallet' : 'gateway',
    gatewayOutcome: ['wallet', 'gateway'].includes(method) ? 'SUCCEEDED' : method.toUpperCase(), staffWorkflow: {
    async onCreated(requestId) {
      const request = await ExtraHoursRequest.findById(requestId).lean();
      assert.equal(request.coordinatorDecision, 'PENDING'); assert.equal(authorization(request), null);
      assert.equal(await ExtraHoursRequest.countDocuments({}), 1);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 0);
      const headers = await login(fixture.user);
      assert.equal((await fetch(`${origin}/api/extra-hours-payments/${requestId}/wallet-payment`, { method: 'POST', headers, body: '{}' })).status, 503);
    },
    async onApproved(requestId) {
      const request = await ExtraHoursRequest.findById(requestId).lean();
      assert.equal(request.coordinatorDecision, 'APPROVED'); assert.equal(request.approvedTotalCost, 800);
      assert.equal(authorization(request), null);
      for (const model of [ExtraHoursPaymentEvidence, ExtraHoursGatewayAttempt]) { await model.createCollection(); await model.createIndexes(); }
      await mongoose.connection.db.collection('req91_payment_scope').insertOne({ _id: dbName, fictional: true,
        studentIds: [String(fixture.profile._id), String(fixture.otherProfile._id)], academicTermIds: [String(fixture.term._id)] });
      await start(true);
    },
  } });
  const settled = await ExtraHoursRequest.findById(result.requestId).lean();
  if (['failed', 'pending', 'cancelled'].includes(method)) {
    assert.equal(settled.settlementStatus, 'PAYMENT_PENDING'); assert.equal(authorization(settled), null);
    assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: settled._id }), 0);
    assert.equal(settled.statusHistory.filter(item => item.value === 'PAID').length, 0);
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
    const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: settled._id }).lean();
    if (method === 'cancelled') assert.equal(attempt.reconciliationRequired, true);
    else assert.equal(attempt.status, method.toUpperCase());
    const headers = await login(fixture.user), otherHeaders = await login(fixture.other);
    const complete = `${origin}/test-provider/complete/${attempt._id}`;
    assert.equal((await fetch(`${origin}/test-provider/checkout/${attempt._id}`)).status, 401);
    const foreign = await fetch(complete, { method: 'POST', headers: otherHeaders, body: '{}' });
    assert.equal(foreign.status, 404, await foreign.text());
    assert.equal((await fetch(complete, { method: 'POST', headers: { Cookie: headers.Cookie, Origin: origin, 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
    assert.equal((await fetch(complete, { method: 'POST', headers, body: '{"outcome":"SUCCEEDED","amount":1}' })).status, 400);
    if (method !== 'pending') assert.equal((await fetch(complete, { method: 'POST', headers, body: '{}' })).status, 409);
    else {
      const resolved = await Promise.all([1, 2].map(() => fetch(complete, { method: 'POST', headers, body: '{"outcome":"SUCCEEDED"}' })));
      assert.deepEqual(resolved.map(response => response.status).sort(), [200, 409]);
      const captured = await ExtraHoursGatewayAttempt.findById(attempt._id).lean();
      assert.equal(captured.transactionReference, attempt.transactionReference);
      assert.equal(captured.status, 'SUCCEEDED');
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: settled._id }), 1);
      const current = await ExtraHoursRequest.findById(settled._id).lean();
      assert.equal(current.statusHistory.filter(item => item.value === 'PAID').length, 1);
      assert.equal(String(authorization(current).requestId), result.requestId);
    }
    assert.deepEqual(await Schedule.findOne({ studentId: fixture.profile._id }).lean(), beforeSchedule);
    return;
  }
  assert.equal(settled.settlementStatus, 'PAID'); assert.equal(settled.paymentChoice, 'PAY_NOW');
  assert.equal(settled.settlementOption, method === 'wallet' ? 'WALLET' : 'PAYMENT_GATEWAY');
  assert.equal(String(authorization(settled).requestId), result.requestId);
  assert.equal(settled.statusHistory.filter(item => item.value === 'PAID').length, 1);
  assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: settled._id }), 1);
  const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: settled._id }).lean();
  assert.equal(ledger.status, 'SUCCEEDED'); assert.equal(ledger.currency, 'EGP'); assert.equal(ledger.amount, 800);
  const snapshot = await mongoose.startSession();
  try { await snapshot.withTransaction(async () => {
    const proof = await extraHoursPaymentVerifier.verify({ request: settled, record: ledger, session: snapshot });
    assert.equal(proof.verified, true); assert.equal(proof.amountPiasters, 80000);
    assert.equal(proof.currency, 'EGP'); assert.equal(proof.transactionReference, ledger.transactionReference);
    assert.equal(proof.settledAt.getTime(), ledger.occurredAt.getTime());
  }); } finally { await snapshot.endSession(); }
  assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, method === 'wallet' ? 200 : 1000);
  assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0); assert.equal(await StudentInstallment.countDocuments({}), 0);
  assert.deepEqual(await Schedule.findOne({ studentId: fixture.profile._id }).lean(), beforeSchedule);
  const headers = await login(fixture.user), otherHeaders = await login(fixture.other);
  const url = origin + '/api/extra-hours-payments/' + result.requestId;
  if (method === 'gateway') {
    const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: settled._id }).lean();
    assert.equal((await fetch(`${origin}/test-provider/complete/${attempt._id}`, { method: 'POST', headers, body: '{}' })).status, 409);
    assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: settled._id }), 1);
  }
  await t.test('strict ownership, authentication, amounts, CSRF and repeated submissions', async () => {
    assert.equal((await fetch(url + '/immediate-payment')).status, 401);
    assert.equal((await fetch(url + '/immediate-payment', { headers: otherHeaders })).status, 404);
    assert.equal((await fetch(url + '/wallet-payment', { method: 'POST', headers, body: JSON.stringify({ amount: 1 }) })).status, 400);
    assert.equal((await fetch(url + '/wallet-payment', { method: 'POST', headers: { Cookie: headers.Cookie }, body: '{}' })).status, 403);
    assert.equal((await fetch(url + '/wallet-payment', { method: 'POST', headers, body: '{}' })).status, 409);
    assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: settled._id }), 1);
  });
  if (method === 'wallet') {
    const actor = { id: String(fixture.user._id), studentId: String(fixture.profile._id), actor: 'advising_student', studentType: 'ADVISING', fullName: fixture.user.fullName, gucEmail: fixture.user.gucEmail };
    const pending = extra => fixture.newRequest({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', ...extra });
    await t.test('wallet insufficiency, concurrency and evidence failure roll back atomically', async () => {
      const request = await pending({ approvedTotalCost: 100 });
      const service = createExtraHoursWalletPaymentService();
      const unapproved = await pending({ coordinatorDecision: 'PENDING' });
      await assert.rejects(service.pay({ requestId: String(unapproved._id), actor }), { code: 'REQUEST_NOT_APPROVED' });
      const later = await pending({ paymentChoice: 'PAY_LATER' });
      await assert.rejects(service.pay({ requestId: String(later._id), actor }), { code: 'CONFIRMED_PAY_NOW_REQUIRED' });
      const replies = await Promise.allSettled([service.pay({ requestId: String(request._id), actor }), service.pay({ requestId: String(request._id), actor })]);
      assert.equal(replies.filter(reply => reply.status === 'fulfilled').length, 1);
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 100);
      const expensive = await pending({ approvedTotalCost: 101 });
      await assert.rejects(service.pay({ requestId: String(expensive._id), actor }), { code: 'INSUFFICIENT_WALLET_BALANCE' });
      const duplicateProof = await pending({ approvedTotalCost: 10 });
      const existing = await ExtraHoursPaymentEvidence.findOne({ requestId: settled._id }).lean();
      const collide = createExtraHoursWalletPaymentService({ reference: () => existing.transactionReference });
      await assert.rejects(collide.pay({ requestId: String(duplicateProof._id), actor }));
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 100);
      assert.equal((await ExtraHoursRequest.findById(duplicateProof._id).lean()).settlementStatus, 'PAYMENT_PENDING');
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: duplicateProof._id }), 0);
    });
    await t.test('signed sandbox callbacks, pending/failure retry, replay and wrong evidence', async () => {
      const mock = req91ProviderFixture(), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
      const request = await pending();
      const args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
      const replies = await Promise.all([gateway.initiate(args), gateway.initiate(args)]);
      assert.equal(replies[0].attemptId, replies[1].attemptId);
      assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
      const attempt = await ExtraHoursGatewayAttempt.findById(replies[0].attemptId).lean();
      const bad = mock.callback(attempt); bad.hmac = '0'.repeat(128);
      await assert.rejects(gateway.webhook(bad), { code: 'INVALID_CALLBACK' });
      const wrong = mock.callback(attempt, 'SUCCEEDED', { amount_cents: 1 });
      await assert.rejects(gateway.webhook(wrong), { code: 'PROVIDER_EVIDENCE_INVALID' });
      await gateway.webhook(mock.callback(attempt, 'PENDING'));
      assert.equal((await ExtraHoursRequest.findById(request._id).lean()).settlementStatus, 'PAYMENT_PENDING');
      await gateway.webhook(mock.callback(attempt, 'FAILED'));
      assert.equal((await gateway.initiate(args)).status, 'FAILED');
      assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
      const valid = mock.callback(attempt);
      const results = await Promise.all([gateway.webhook(valid), gateway.webhook(valid)]);
      assert.ok(results.every(item => item.status === 'SUCCEEDED'));
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
      assert.equal((await ExtraHoursRequest.findById(request._id).lean()).statusHistory.filter(item => item.value === 'PAID').length, 1);
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 100);
      assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
      const second = await pending();
      const created = await gateway.initiate({ ...args, requestId: String(second._id) });
      const secondAttempt = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
      const reusedTransaction = mock.callback(secondAttempt, 'SUCCEEDED', { id: valid.body.obj.id });
      await assert.rejects(gateway.webhook(reusedTransaction));
      assert.equal((await ExtraHoursRequest.findById(second._id).lean()).settlementStatus, 'PAYMENT_PENDING');
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: second._id }), 0);
      await assert.rejects(gateway.webhook(mock.callback(secondAttempt, 'CANCELLED', { is_voided: true })), { code: 'PAYMENT_REVIEW_REQUIRED' });
      await assert.rejects(gateway.initiate({ ...args, requestId: String(second._id) }), { code: 'PAYMENT_REVIEW_REQUIRED' });
      const cancelled = await pending({ requestStatus: 'CANCELLED' });
      await assert.rejects(gateway.initiate({ ...args, requestId: String(cancelled._id) }), { code: 'PAYMENT_INELIGIBLE' });
    });
    await t.test('uncertain initiation never creates a second provider order; expired state cannot auto-charge', async () => {
      const mock = req91ProviderFixture(), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
      mock.setScenario('timeout'); const request = await pending();
      const args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
      assert.equal((await gateway.initiate(args)).status, 'UNKNOWN');
      assert.equal((await gateway.initiate(args)).status, 'UNKNOWN');
      assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
      assert.equal((await ExtraHoursRequest.findById(request._id).lean()).settlementStatus, 'PAYMENT_PENDING');
      const expired = await ExtraHoursGatewayAttempt.findOne({ requestId: request._id });
      expired.status = 'PENDING'; expired.expiresAt = new Date(0); await expired.save();
      assert.equal((await gateway.initiate(args)).status, 'EXPIRED');
      assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
    });
    await t.test('different requests sharing a wallet serialize without losing debits', async () => {
      const first = await pending({ approvedTotalCost: 30 }), second = await pending({ approvedTotalCost: 30 });
      const wallet = createExtraHoursWalletPaymentService();
      await Promise.all([wallet.pay({ requestId: String(first._id), actor }), wallet.pay({ requestId: String(second._id), actor })]);
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 40);
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: { $in: [first._id, second._id] } }), 2);
    });
    await t.test('wallet and gateway racing the same request cannot both charge', async () => {
      const request = await pending({ approvedTotalCost: 20 }), mock = req91ProviderFixture();
      const gateway = createExtraHoursHostedPaymentService({ provider: mock.provider }), wallet = createExtraHoursWalletPaymentService();
      const args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
      const results = await Promise.allSettled([wallet.pay(args), gateway.initiate(args)]);
      assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
      const attempt = await ExtraHoursGatewayAttempt.findOne({ requestId: request._id }).lean();
      if (attempt) await gateway.webhook(mock.callback(attempt));
      const paid = await ExtraHoursRequest.findById(request._id).lean(); assert.equal(paid.settlementStatus, 'PAID');
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: request._id }), 1);
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, attempt ? 40 : 20);
      assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
    });
    await t.test('audit: delayed success after expiry/unknown creation settles once without a replacement order', async () => {
      for (const outcome of ['expiry', 'timeout-after-create']) {
        const mock = req91ProviderFixture(origin), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
        const request = await pending(), args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
        if (outcome === 'timeout-after-create') mock.setScenario(outcome);
        const created = await gateway.initiate(args);
        const attempt = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
        if (outcome === 'expiry') await ExtraHoursGatewayAttempt.updateOne({ _id: attempt._id }, { $set: { expiresAt: new Date(0) } });
        const held = await gateway.initiate(args); assert.equal(held.checkoutUrl, null);
        assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
        const signed = mock.callback(attempt);
        await Promise.all([gateway.webhook(signed), gateway.webhook(signed), gateway.reconcile(args)]);
        await gateway.webhook(signed);
        assert.equal((await ExtraHoursRequest.findById(request._id).lean()).statusHistory.filter(item => item.value === 'PAID').length, 1);
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
        assert.equal((await gateway.initiate(args)).checkoutUrl, null);
        assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
        await assert.rejects(createExtraHoursWalletPaymentService().pay(args), { code: 'PAYMENT_STATE_CONFLICT' });
      }
    });
    await t.test('audit: callback before creation response cannot lose binding or overwrite verified state', async () => {
      for (const status of ['PENDING', 'SUCCEEDED']) {
        const mock = req91ProviderFixture(origin), create = mock.provider.create;
        let gateway;
        const provider = { ...mock.provider, async create(attempt, billing) {
          const result = await create(attempt, billing);
          await gateway.webhook(mock.callback(attempt, status)); return result;
        } };
        gateway = createExtraHoursHostedPaymentService({ provider });
        const request = await pending(), args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
        const result = await gateway.initiate(args);
        const attempt = await ExtraHoursGatewayAttempt.findById(result.attemptId).select('+checkoutUrl').lean();
        assert.ok(attempt.checkoutUrl); assert.equal(attempt.status, status);
        assert.equal(result.checkoutUrl, null); // Processed transaction token is not offered again.
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), status === 'SUCCEEDED' ? 1 : 0);
      }
    });
    await t.test('audit: cancelled/changed requests and merchant rotation cannot reuse a checkout', async () => {
      const mock = req91ProviderFixture(origin), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
      const request = await pending(), args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
      const created = await gateway.initiate(args), attempt = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
      const runtime = await activateReq91Payments({ database: dbName, datasetId: dbName }, { provider: mock.provider });
      assert.ok((await runtime.get(args)).attempt.checkoutUrl);
      await ExtraHoursRequest.updateOne({ _id: request._id }, { $set: { settlementStatus: 'CANCELLED' } });
      assert.equal((await runtime.get(args)).attempt.checkoutUrl, null);
      await assert.rejects(gateway.initiate(args), { code: 'PAYMENT_STATE_CONFLICT' });
      await assert.rejects(gateway.webhook(mock.callback(attempt)), { code: 'PAYMENT_REVIEW_REQUIRED' });
      const current = await ExtraHoursRequest.findById(request._id).lean();
      assert.equal(current.settlementStatus, 'CANCELLED'); assert.equal(current.paymentReviewRequired, true);
      assert.equal(authorization(current), null); assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: current._id }), 0);
      const rotated = createExtraHoursHostedPaymentService({ provider: { ...mock.provider, merchantId: '999' } });
      await assert.rejects(rotated.reconcile(args), { code: 'PAYMENT_REVIEW_REQUIRED' });
      const fresh = await pending(), freshArgs = { ...args, requestId: String(fresh._id) };
      const freshResult = await gateway.initiate(freshArgs);
      await assert.rejects(rotated.initiate(freshArgs), { code: 'PAYMENT_STATE_CONFLICT' });
      const foreign = mock.callback(await ExtraHoursGatewayAttempt.findById(freshResult.attemptId).lean());
      const otherMerchant = createExtraHoursHostedPaymentService({ provider: { ...mock.provider, webhook: async () => ({ ...await mock.provider.webhook(foreign), merchantId: '999' }) } });
      await assert.rejects(otherMerchant.webhook(foreign), { code: 'PROVIDER_EVIDENCE_INVALID' });
    });
    await t.test('audit: a second capture or reversal persists a review hold and blocks Req94 evidence/authorization', async () => {
      for (const issue of ['MULTIPLE_CAPTURES', 'REVERSED_PAYMENT', 'PARTIAL_REFUND']) {
        const mock = req91ProviderFixture(origin), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
        const request = await pending(), args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
        const created = await gateway.initiate(args), attempt = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
        const original = mock.callback(attempt); await gateway.webhook(original);
        const problem = mock.callback(attempt, 'SUCCEEDED', issue === 'REVERSED_PAYMENT'
          ? { id: original.body.obj.id, is_refunded: true }
          : issue === 'PARTIAL_REFUND' ? { is_refund: true, amount_cents: 1 } : {});
        await assert.rejects(gateway.webhook(problem), { code: 'PAYMENT_REVIEW_REQUIRED' });
        const current = await ExtraHoursRequest.findById(request._id).lean();
        assert.equal(current.settlementStatus, 'PAID'); // Historical settlement is not rewritten as a fake refund.
        assert.equal(current.paymentReviewRequired, true); assert.equal(authorization(current), null);
        assert.equal(current.statusHistory.filter(item => item.value === 'PAID').length, 1);
        const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: request._id }).lean();
        assert.equal(await extraHoursPaymentVerifier.verify({ request: current, record: ledger }), null);
        const held = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
        assert.equal(held.reconciliationReason, issue === 'PARTIAL_REFUND' ? 'REVERSED_PAYMENT' : issue);
        await assert.rejects(gateway.initiate(args), { code: 'PAYMENT_REVIEW_REQUIRED' });
        await assert.rejects(gateway.webhook(original), { code: 'PAYMENT_REVIEW_REQUIRED' });
        assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
        assert.equal(mock.calls.filter(call => call.path === '/v1/intention/').length, 1);
      }
    });
    await t.test('audit: status reads are one snapshot and reject reversals or altered payment timestamps', async audit => {
      const mock = req91ProviderFixture(origin), gateway = createExtraHoursHostedPaymentService({ provider: mock.provider });
      const runtime = await activateReq91Payments({ database: dbName, datasetId: dbName }, { provider: mock.provider });
      const request = await pending(), args = { requestId: String(request._id), actor, phoneNumber: '+201000000000' };
      const created = await gateway.initiate(args), attempt = await ExtraHoursGatewayAttempt.findById(created.attemptId).lean();
      let enter, release, paused = false;
      const entered = new Promise(resolve => { enter = resolve; }), barrier = new Promise(resolve => { release = resolve; });
      const original = StudentWallet.collection.findOne.bind(StudentWallet.collection);
      const hook = audit.mock.method(StudentWallet.collection, 'findOne', async (...params) => {
        if (!paused) { paused = true; enter(); await barrier; } return original(...params);
      });
      let view;
      try {
        const pendingView = runtime.get(args); await entered;
        await gateway.webhook(mock.callback(attempt)); release(); view = await pendingView;
      } finally { release(); hook.mock.restore(); }
      assert.equal(view.paymentVerified, false); assert.equal((await runtime.get(args)).paymentVerified, true);
      const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: request._id }).lean();
      await ExtraHoursFinancialRecord.updateOne({ _id: ledger._id }, { $set: { occurredAt: new Date(0) } });
      assert.equal((await runtime.get(args)).paymentVerified, false);
      await ExtraHoursFinancialRecord.updateOne({ _id: ledger._id }, { $set: { occurredAt: ledger.occurredAt } });
      const reversal = await ExtraHoursFinancialRecord.create({ studentId: actor.studentId, extraHoursRequestId: request._id,
        recordType: 'REFUND', status: 'PENDING', settlementOption: 'PAYMENT_GATEWAY', amount: ledger.amount, reversesRecordId: ledger._id });
      assert.equal((await runtime.get(args)).paymentVerified, false);
      assert.equal(await extraHoursPaymentVerifier.verify({ request: await ExtraHoursRequest.findById(request._id).lean(), record: ledger }), null);
      await ExtraHoursFinancialRecord.deleteOne({ _id: reversal._id });
      assert.equal((await runtime.get(args)).paymentVerified, true);
    });
  }
});
