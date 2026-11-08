import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { createExtraHoursWalletPaymentService, walletPaymentStore } from '../src/services/extraHoursWalletPaymentService.js';
import { createExtraHoursGatewayPaymentService } from '../src/services/extraHoursGatewayPaymentService.js';

// Opt-in only. Never read MONGO_URI, .env, Atlas credentials, or a caller-supplied
// database URL. The dedicated local process must be provisioned separately.
const enabled = process.env.REQ91_RUN_DISPOSABLE_TESTS === 'yes';
test('real disposable req91-isolated replica-set payment transactions', { skip: !enabled }, async t => {
  const databaseName = `req91_disposable_${randomUUID().replaceAll('-', '')}`;
  const uri = 'mongodb://127.0.0.1:27099/?replicaSet=req91-isolated&directConnection=true';
  await mongoose.connect(uri, { dbName: databaseName, serverSelectionTimeoutMS: 3000, autoIndex: false });
  t.after(async () => {
    try {
      if (mongoose.connection.name === databaseName && mongoose.connection.host === '127.0.0.1'
          && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  assert.equal((await mongoose.connection.db.admin().command({ hello: 1 })).setName, 'req91-isolated');
  const actor = { id: new mongoose.Types.ObjectId().toString(), studentId: new mongoose.Types.ObjectId().toString(),
    actor: 'advising_student', studentType: 'ADVISING' };
  let requestId;
  async function seed(balance = 1000) {
    // These collections belong solely to the randomly named database above.
    await ExtraHoursRequest.deleteMany({}); await StudentWallet.deleteMany({}); await ExtraHoursFinancialRecord.deleteMany({});
    const request = await ExtraHoursRequest.create({ studentId: actor.studentId, academicTermId: new mongoose.Types.ObjectId(),
      requestedByUserId: actor.id, requestedHours: 1, requestedCourses: [{ courseId: new mongoose.Types.ObjectId(),
        requestedHours: 1, courseCategory: 'NEW', costPerHour: 800, calculatedCost: 800 }],
      eligibilitySnapshot: { eligible: true, checks: { isolatedTest: true } }, approvedTotalCost: 800,
      requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW',
      paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', settlementOption: null });
    requestId = String(request._id);
    await StudentWallet.create({ studentId: actor.studentId, balance });
  }
  const wallet = createExtraHoursWalletPaymentService();
  async function balances(expectedBalance, expectedRecords, expectedStatus) {
    assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, expectedBalance);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ status: 'SUCCEEDED' }), expectedRecords);
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).settlementStatus, expectedStatus);
  }
  const gateway = createExtraHoursGatewayPaymentService({ adapter: {
    sandbox: true,
    async initiate(context) { return { providerReference: `isolated-${context.attemptId}` }; },
    async verify(context) { return { ...context, verified: true, status: 'SUCCEEDED' }; },
  } }); // Test fake only; no HTTP or provider operations.

  await t.test('wallet success and duplicate submission', async () => {
    await seed();
    assert.equal((await wallet.pay({ requestId, actor })).amountPiasters, 80000);
    await balances(200, 1, 'PAID');
    await assert.rejects(wallet.pay({ requestId, actor }), { code: 'PAYMENT_STATE_CONFLICT' });
    await balances(200, 1, 'PAID');
  });
  await t.test('insufficient balance makes no financial writes', async () => {
    await seed(799.99);
    await assert.rejects(wallet.pay({ requestId, actor }), { code: 'INSUFFICIENT_WALLET_BALANCE' });
    await balances(799.99, 0, 'PAYMENT_PENDING');
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 0);
  });
  await t.test('concurrent wallet submissions settle once', async () => {
    await seed();
    const results = await Promise.allSettled([wallet.pay({ requestId, actor }), wallet.pay({ requestId, actor })]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    await balances(200, 1, 'PAID');
  });
  await t.test('real transaction abort rolls back request claim and wallet debit', async () => {
    await seed();
    const failing = createExtraHoursWalletPaymentService({ runTransaction: async work => {
      const session = await mongoose.startSession();
      try {
        return await session.withTransaction(() => work({ ...walletPaymentStore(session),
          async record() { throw new Error('isolated injected ledger failure'); },
        }));
      } finally { await session.endSession(); }
    } });
    await assert.rejects(failing.pay({ requestId, actor }), /isolated injected ledger failure/);
    await balances(1000, 0, 'PAYMENT_PENDING');
  });
  await t.test('gateway reservation excludes wallet and replay settles once', async () => {
    await seed();
    const attempt = await gateway.initiate({ requestId, actor });
    await assert.rejects(wallet.pay({ requestId, actor }), { code: 'PAYMENT_STATE_CONFLICT' });
    await Promise.all([gateway.reconcile({ attemptId: attempt.attemptId, actor }), gateway.reconcile({ attemptId: attempt.attemptId, actor })]);
    await gateway.reconcile({ attemptId: attempt.attemptId, actor });
    await balances(1000, 1, 'PAID');
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).statusHistory.length, 1);
  });
  await t.test('concurrent wallet and gateway reservation have only one winner', async () => {
    await seed();
    const results = await Promise.allSettled([wallet.pay({ requestId, actor }), gateway.initiate({ requestId, actor })]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    const request = await ExtraHoursRequest.findById(requestId).lean();
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 1);
    await balances(request.settlementOption === 'WALLET' ? 200 : 1000,
      request.settlementOption === 'WALLET' ? 1 : 0, request.settlementOption === 'WALLET' ? 'PAID' : 'PAYMENT_PENDING');
  });
  await t.test('snapshot write conflict causes driver transaction callback retry', async () => {
    await seed();
    let entered = 0, release;
    const barrier = new Promise(resolve => { release = resolve; });
    async function competingWrite() {
      let callbacks = 0;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          callbacks++;
          const wallet = await StudentWallet.findOne({ studentId: actor.studentId }).session(session).lean();
          if (callbacks === 1) {
            entered++;
            if (entered === 2) release();
            await barrier;
          }
          await StudentWallet.updateOne({ _id: wallet._id }, { $inc: { balance: 1 } }, { session });
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
        return callbacks;
      } finally { await session.endSession(); }
    }
    const callbacks = await Promise.all([competingWrite(), competingWrite()]);
    assert.ok(callbacks[0] + callbacks[1] >= 3);
    assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 1002);
  });
});
