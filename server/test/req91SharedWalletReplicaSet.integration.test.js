import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { activateReq91SharedWallet } from '../src/services/req91SharedWalletRuntime.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { extraHoursPaymentVerifier } from '../src/services/extraHoursPaymentEvidenceService.js';
import { reverseExtraHoursFinancialRecord } from '../src/services/extraHoursFinancialReversalService.js';
import { createExtraHoursImmediatePaymentRouter } from '../src/routes/extraHoursImmediatePaymentRoutes.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

test('shared wallet runtime on isolated MongoDB', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async t => {
  const database = `req91_shared_test_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(`mongodb://127.0.0.1:27099/${database}?replicaSet=req92-isolated&directConnection=true`, { autoCreate: false, autoIndex: false });
  assert.equal((await mongoose.connection.db.admin().command({ hello: 1 })).setName, 'req92-isolated');
  assert.equal((await mongoose.connection.db.admin().command({ getCmdLineOpts: 1 })).parsed.net.bindIp, '127.0.0.1');
  t.after(async () => { try { if (mongoose.connection.name === database && mongoose.connection.host === '127.0.0.1') await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); } });
  const f = await seedReq92DemoFixture(database);
  for (const model of [ExtraHoursPaymentEvidence, ExtraHoursFinancialRecord, StudentWallet]) { await model.createCollection(); await model.createIndexes(); }
  const config = { host: '127.0.0.1', database, approvalReference: 'ISOLATED-TEST-ONLY' };
  const actor = { actor: 'advising_student', id: String(f.user._id), studentId: String(f.profile._id), studentType: 'ADVISING' };
  const make = overrides => f.newRequest({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', ...overrides });
  const confirmation = createExtraHoursConfirmationService({ paymentVerifier: extraHoursPaymentVerifier });
  await t.test('identity, missing indexes and malformed fictional balances fail startup', async () => {
    await assert.rejects(activateReq91SharedWallet({ ...config, database: 'wrong' }), { code: 'DATABASE_IDENTITY_MISMATCH' });
    await ExtraHoursPaymentEvidence.collection.dropIndex('transactionKey_1');
    await assert.rejects(activateReq91SharedWallet(config), { code: 'WALLET_INDEXES_REQUIRED' }); await ExtraHoursPaymentEvidence.createIndexes();
    await StudentWallet.collection.updateOne({ studentId: f.profile._id }, { $set: { balance: 0.001 } });
    await assert.rejects(activateReq91SharedWallet(config), { code: 'INVALID_FICTIONAL_WALLET' });
    await StudentWallet.updateOne({ studentId: f.profile._id }, { $set: { balance: 1000 } });
  });
  const runtime = await activateReq91SharedWallet(config);
  await t.test('wallet payment, independent proof and Req94 persist; duplicate rejected and gateway disabled', async () => {
    const request = await make(); const args = { requestId: String(request._id), actor };
    assert.equal((await runtime.get(args)).walletEnabled, true); assert.equal((await runtime.get(args)).gatewayEnabled, false);
    await assert.rejects(async () => runtime.initiate(args), { code: 'GATEWAY_DISABLED' });
    await runtime.pay(args);
    const settled = await ExtraHoursRequest.findById(request._id).lean();
    assert.equal(String(selectExtraHoursAuthorization({ requests: [settled], courseId: f.courseId,
      courseCreditHours: 1, selectedHours: 25, standardAllowedHours: 24 }).requestId), args.requestId);
    assert.equal((await StudentWallet.findOne({ studentId: f.profile._id }).lean()).balance, 399.75);
    assert.equal((await runtime.get(args)).paymentVerified, true);
    const first = await confirmation.get({ requestId: args.requestId, studentId: actor.studentId });
    assert.equal(first.status, 'AVAILABLE'); assert.equal(first.documentType, 'PAID_RECEIPT');
    assert.deepEqual(await confirmation.get({ requestId: args.requestId, studentId: actor.studentId }), first);
    await assert.rejects(runtime.pay(args), { code: 'PAYMENT_STATE_CONFLICT' });
    await ExtraHoursRequest.updateOne({ _id: request._id }, { $set: { requestStatus: 'CANCELLED' } });
    const record = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: request._id, status: 'SUCCEEDED' }).lean();
    await reverseExtraHoursFinancialRecord({ actor: { actor: 'administrator', id: f.manifest.administratorUserId }, recordId: String(record._id), reason: 'Isolated shared wallet refund' });
    assert.equal((await StudentWallet.findOne({ studentId: f.profile._id }).lean()).balance, 1000);
    assert.equal((await confirmation.get({ requestId: args.requestId, studentId: actor.studentId })).status, 'BLOCKED');
  });
  await t.test('insufficient funds, wrong owner, Pay Later, review holds and pending reversals do not debit', async () => {
    for (const type of ['insufficient', 'owner', 'later', 'hold', 'pending']) {
      const request = await make(type === 'later' ? { paymentChoice: 'PAY_LATER' } : type === 'hold' ? { paymentReviewRequired: true } : {});
      if (type === 'insufficient') await StudentWallet.updateOne({ studentId: f.profile._id }, { $set: { balance: 1 } });
      if (type === 'pending') await ExtraHoursFinancialRecord.create({ studentId: f.profile._id, extraHoursRequestId: request._id,
        recordType: 'REFUND', status: 'PENDING', settlementOption: 'WALLET', amount: 600.25 });
      const before = (await StudentWallet.findOne({ studentId: f.profile._id }).lean()).balance;
      await assert.rejects(runtime.pay({ requestId: String(request._id), actor: type === 'owner' ? { ...actor, studentId: String(f.otherProfile._id) } : actor }));
      assert.equal((await StudentWallet.findOne({ studentId: f.profile._id }).lean()).balance, before);
      assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 0);
      await StudentWallet.updateOne({ studentId: f.profile._id }, { $set: { balance: 1000 } });
    }
  });
  await t.test('concurrent payment commits once and evidence failure rolls back wallet/ledger/request', async () => {
    const request = await make(), args = { requestId: String(request._id), actor };
    const results = await Promise.allSettled([runtime.pay(args), runtime.pay(args)]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await ExtraHoursPaymentEvidence.countDocuments({ requestId: request._id }), 1);
    await StudentWallet.updateOne({ studentId: f.profile._id }, { $set: { balance: 1000 } });
    const failing = await make(); const create = ExtraHoursPaymentEvidence.create;
    ExtraHoursPaymentEvidence.create = async () => { throw Error('injected evidence failure'); };
    try { await assert.rejects(runtime.pay({ requestId: String(failing._id), actor }), /injected evidence failure/); }
    finally { ExtraHoursPaymentEvidence.create = create; }
    assert.equal((await StudentWallet.findOne({ studentId: f.profile._id }).lean()).balance, 1000);
    assert.equal((await ExtraHoursRequest.findById(failing._id).lean()).settlementStatus, 'PAYMENT_PENDING');
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: failing._id }), 0);
  });
  await t.test('existing HTTP router protects shared runtime with active ownership and CSRF', async () => {
    const app = express(); app.use(express.json());
    app.use((req, res, next) => { req.session = { userId: req.get('test-user'), csrfToken: 'isolated-token' }; next(); });
    app.use('/payments', createExtraHoursImmediatePaymentRouter({ runtime: () => runtime }));
    app.use((error, req, res, next) => { void next; res.status(error.status || 500).json({ error: { code: error.code } }); });
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`, previous = process.env.CLIENT_ORIGINS; process.env.CLIENT_ORIGINS = origin;
    try { const request = await make();
      const send = (headers = {}, body = {}) => fetch(`${origin}/payments/${request._id}/wallet-payment`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin, 'X-CSRF-Token': 'isolated-token', 'test-user': actor.id, ...headers }, body: JSON.stringify(body) });
      assert.equal((await send({ 'test-user': '' })).status, 401);
      assert.equal((await send({ 'test-user': f.manifest.administratorUserId })).status, 403);
      assert.equal((await send({ 'X-CSRF-Token': '' })).status, 403);
      assert.equal((await send({}, { amount: 1 })).status, 400);
      assert.equal((await send()).status, 200);
    } finally { if (previous === undefined) delete process.env.CLIENT_ORIGINS; else process.env.CLIENT_ORIGINS = previous;
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
});
