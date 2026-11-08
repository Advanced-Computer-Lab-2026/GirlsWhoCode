import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { createInstallmentBillingService } from '../src/services/installmentBillingService.js';
import { createExtraHoursDeferralService, deferralStore } from '../src/services/extraHoursDeferralService.js';
import { createExtraHoursDeferralEligibilityService } from '../src/services/extraHoursDeferralEligibilityService.js';

// Never read application .env or a configurable URI. Run only against a separately
// provisioned, disposable loopback replica set; default execution is skipped.
test('real disposable installment transactions', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async t => {
  const dbName = `req92_disposable_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect('mongodb://127.0.0.1:27099/?replicaSet=req92-isolated&directConnection=true', {
    dbName, serverSelectionTimeoutMS: 3000, autoIndex: false,
  });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  assert.equal((await mongoose.connection.db.admin().command({ hello: 1 })).setName, 'req92-isolated');
  await StudentInstallment.createCollection(); await InstallmentDeferredCharge.createCollection();
  await StudentInstallment.createIndexes(); await InstallmentDeferredCharge.createIndexes();
  const actor = { id: new mongoose.Types.ObjectId().toString(), studentId: new mongoose.Types.ObjectId().toString(), actor: 'advising_student', studentType: 'ADVISING' };
  const academicTermId = new mongoose.Types.ObjectId(), fixedNow = new Date('2030-01-01T00:00:00Z');
  const billing = createInstallmentBillingService({ now: () => fixedNow });
  const service = createExtraHoursDeferralService({ billing });
  let requestId;
  async function request() {
    return String((await ExtraHoursRequest.create({ studentId: actor.studentId, academicTermId, requestedByUserId: actor.id,
      requestedHours: 1, requestedCourses: [{ courseId: new mongoose.Types.ObjectId(), requestedHours: 1, courseCategory: 'NEW', costPerHour: 800, calculatedCost: 800 }],
      eligibilitySnapshot: { eligible: true, checks: { isolatedFixture: true } }, approvedTotalCost: 800,
      coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: fixedNow, settlementStatus: 'PAYMENT_PENDING' }))._id);
  }
  async function seed(installment = true) {
    for (const model of [StudentInstallment, InstallmentDeferredCharge, ExtraHoursRequest, ExtraHoursFinancialRecord]) await model.deleteMany({});
    requestId = await request();
    if (installment) await StudentInstallment.create({ studentId: actor.studentId, academicTermId, reference: 'SYNTHETIC-ONLY',
      dueAt: new Date('2030-02-01T00:00:00Z'), currency: 'EGP', status: 'OPEN', acceptsExtraHours: true,
      sourceSystem: 'DISPOSABLE-TEST', sourceReference: 'SYNTHETIC-ONLY', provisionedByUserId: actor.id });
  }
  await t.test('successful posting, read-back and duplicate rejection', async () => {
    await seed(); await service.confirm({ requestId, actor });
    assert.equal(await InstallmentDeferredCharge.countDocuments({ amountPiasters: 80000 }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ status: 'SUCCEEDED', amount: 800 }), 1);
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
    assert.equal((await createExtraHoursDeferralEligibilityService({ billing }).get({ requestId, studentId: actor.studentId })).postingVerified, true);
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'SETTLEMENT_CONFLICT' });
  });
  await t.test('missing installment and immediate reservation produce no posting', async () => {
    await seed(false); await assert.rejects(service.confirm({ requestId, actor }), { code: 'NEXT_INSTALLMENT_MISSING' });
    await ExtraHoursRequest.updateOne({ _id: requestId }, { $set: { settlementOption: 'WALLET' } });
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'SETTLEMENT_CONFLICT' });
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
  });
  await t.test('same-request concurrent confirmation cannot double post', async () => {
    await seed();
    const results = await Promise.allSettled([service.confirm({ requestId, actor }), service.confirm({ requestId, actor })]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 1);
  });
  await t.test('different requests sharing an installment survive write conflicts without losing charges', async () => {
    await seed(); const otherId = await request();
    await Promise.all([service.confirm({ requestId, actor }), service.confirm({ requestId: otherId, actor })]);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 2);
    assert.equal((await StudentInstallment.findOne({}).lean()).postingVersion, 2);
  });
  await t.test('failure after real charge insertion rolls back charge, installment lock and request', async () => {
    await seed();
    const failing = createExtraHoursDeferralService({ billing, runTransaction: async work => {
      const session = await mongoose.startSession();
      try { return await session.withTransaction(() => work({ ...deferralStore(session), async record() { throw new Error('injected ledger failure'); } })); }
      finally { await session.endSession(); }
    } });
    await assert.rejects(failing.confirm({ requestId, actor }), /injected ledger failure/);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
    assert.equal((await StudentInstallment.findOne({}).lean()).postingVersion, 0);
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).settlementStatus, 'PAYMENT_PENDING');
  });
});
