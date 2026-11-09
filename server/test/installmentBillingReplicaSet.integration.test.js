import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import express from 'express';
import session from 'express-session';
import { Student } from '../src/models/Student.js';
import { User } from '../src/models/User.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { createExtraHoursDeferralRouter } from '../src/routes/extraHoursDeferralRoutes.js';
import { createExtraHoursDeferralConfirmationRouter } from '../src/routes/extraHoursDeferralConfirmationRoutes.js';
import { issueCsrfToken } from '../src/middleware/csrfProtection.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';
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
    for (const model of [StudentInstallment, InstallmentDeferredCharge, ExtraHoursRequest, ExtraHoursFinancialRecord, Student, AcademicTerm, User, StudentWallet]) await model.deleteMany({});
    // Minimal synthetic identity/reference fixtures; no university billing data.
    await User.collection.insertOne({ _id: new mongoose.Types.ObjectId(actor.id), role: 'STUDENT', accountStatus: 'ACTIVE' });
    await Student.collection.insertOne({ _id: new mongoose.Types.ObjectId(actor.studentId), userId: new mongoose.Types.ObjectId(actor.id), studentType: 'ADVISING', studentNumber: 'SYNTHETIC-ONLY' });
    await AcademicTerm.collection.insertOne({ _id: academicTermId, academicYear: '2029/2030', season: 'WINTER' });
    await StudentWallet.create({ studentId: actor.studentId, balance: 1000 });
    requestId = await request();
    if (installment) await billing.provision({ actor: { actor: 'administrator', id: actor.id }, installment: {
      studentId: actor.studentId, academicTermId: String(academicTermId), reference: 'SYNTHETIC-ONLY',
      dueAt: '2030-02-01T00:00:00Z', currency: 'EGP', acceptsExtraHours: true,
      sourceSystem: 'DISPOSABLE-TEST', sourceReference: 'SYNTHETIC-ONLY' } });
  }
  await t.test('successful posting, read-back and duplicate rejection', async () => {
    await seed(); await service.confirm({ requestId, actor });
    assert.equal(await InstallmentDeferredCharge.countDocuments({ amountPiasters: 80000 }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ status: 'SUCCEEDED', amount: 800 }), 1);
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
    assert.equal((await createExtraHoursDeferralEligibilityService({ billing }).get({ requestId, studentId: actor.studentId })).postingVerified, true);
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'SETTLEMENT_CONFLICT' });
    assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 1000);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ recordType: 'PAYMENT_ATTEMPT' }), 0);
  });
  await t.test('payment review holds block confirmation without any financial writes', async () => {
    await seed();
    await ExtraHoursRequest.updateOne({ _id: requestId }, { $set: { paymentReviewRequired: true } });
    const before = await ExtraHoursRequest.findById(requestId).lean();
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'PAYMENT_REVIEW_REQUIRED' });
    assert.deepEqual(await ExtraHoursRequest.findById(requestId).lean(), before);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 0);
    const readiness = await createExtraHoursDeferralEligibilityService({ billing }).get({ requestId, studentId: actor.studentId });
    assert.equal(readiness.status, 'INELIGIBLE'); assert.equal(readiness.postingVerified, false);
    assert.ok(readiness.blockingReasons.some(reason => reason.code === 'PAYMENT_REVIEW_REQUIRED'));
  });
  await t.test('deferred ledger persists currency and read-back rejects conflicting currency or review holds', async () => {
    await seed(); await service.confirm({ requestId, actor });
    const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: requestId }).lean();
    assert.equal(ledger.currency, 'EGP');
    const read = () => createExtraHoursDeferralEligibilityService({ billing }).get({ requestId, studentId: actor.studentId });
    assert.equal((await read()).postingVerified, true);
    // Deliberately corrupt fictional raw data, bypassing schema validation only
    // to verify fail-closed read-back. No real/shared record is involved.
    await ExtraHoursFinancialRecord.collection.updateOne({ _id: ledger._id }, { $set: { currency: 'USD' } });
    assert.equal((await read()).postingVerified, false);
    await ExtraHoursFinancialRecord.collection.updateOne({ _id: ledger._id }, { $unset: { currency: '' } });
    assert.equal((await read()).postingVerified, true, 'Legacy omitted currency remains backed by the exact EGP charge');
    await ExtraHoursRequest.updateOne({ _id: requestId }, { $set: { paymentReviewRequired: true } });
    assert.equal((await read()).postingVerified, false);
  });
  await t.test('next installment selects the earliest eligible owned term record with stable ties', async () => {
    await seed();
    const provision = (reference, dueAt, acceptsExtraHours = true) => billing.provision({
      actor: { actor: 'administrator', id: actor.id }, installment: {
        studentId: actor.studentId, academicTermId: String(academicTermId), reference, dueAt,
        currency: 'EGP', acceptsExtraHours, sourceSystem: 'DISPOSABLE-TEST', sourceReference: reference,
      },
    });
    await provision('SYNTHETIC-B', '2030-01-15T00:00:00Z');
    await provision('SYNTHETIC-A', '2030-01-15T00:00:00Z');
    await provision('SYNTHETIC-DISABLED', '2030-01-02T00:00:00Z', false);
    const closed = await provision('SYNTHETIC-CLOSED', '2030-01-03T00:00:00Z');
    await StudentInstallment.updateOne({ _id: closed._id }, { $set: { status: 'CLOSED' } });
    assert.equal((await billing.nextInstallment({ studentId: actor.studentId, academicTermId })).reference, 'SYNTHETIC-A');
    assert.equal(await billing.nextInstallment({ studentId: new mongoose.Types.ObjectId(), academicTermId }), null);
    assert.equal(await billing.nextInstallment({ studentId: actor.studentId, academicTermId: new mongoose.Types.ObjectId() }), null);
    await service.confirm({ requestId, actor });
    const charge = await InstallmentDeferredCharge.findOne({}).lean();
    assert.equal((await StudentInstallment.findById(charge.installmentId).lean()).reference, 'SYNTHETIC-A');
  });
  await t.test('database unique indexes reject duplicate posting keys and imported provenance', async () => {
    await seed(); await service.confirm({ requestId, actor });
    const charge = await InstallmentDeferredCharge.findOne({}).lean();
    await assert.rejects(InstallmentDeferredCharge.create({ ...charge, _id: new mongoose.Types.ObjectId(),
      extraHoursRequestId: new mongoose.Types.ObjectId() }), error => error.code === 11000);
    await assert.rejects(InstallmentDeferredCharge.create({ ...charge, _id: new mongoose.Types.ObjectId(),
      postingKey: `extra-hours:${new mongoose.Types.ObjectId()}` }), error => error.code === 11000);
    const installment = await StudentInstallment.findOne({}).lean();
    await assert.rejects(StudentInstallment.create({ ...installment, _id: new mongoose.Types.ObjectId(), reference: 'DIFFERENT-REFERENCE' }), error => error.code === 11000);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 1);
    assert.equal(await StudentInstallment.countDocuments({}), 1);
  });
  await t.test('missing installment and immediate reservation produce no posting', async () => {
    await seed(false); await assert.rejects(service.confirm({ requestId, actor }), { code: 'NEXT_INSTALLMENT_MISSING' });
    for (const settlementOption of ['WALLET', 'PAYMENT_GATEWAY']) {
      await ExtraHoursRequest.updateOne({ _id: requestId }, { $set: { settlementOption } });
      await assert.rejects(service.confirm({ requestId, actor }), { code: 'SETTLEMENT_CONFLICT' });
    }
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
    let reads = 0, release;
    const bothRead = new Promise(resolve => { release = resolve; });
    const contended = createExtraHoursDeferralService({ billing: { ...billing, async nextInstallment(context) {
      const installment = await billing.nextInstallment(context);
      // Force both transaction snapshots to read the same pre-write installment.
      // A real write conflict must retry one callback through withTransaction.
      reads++;
      if (reads === 2) release();
      if (reads <= 2) await bothRead;
      return installment;
    } } });
    await Promise.all([contended.confirm({ requestId, actor }), contended.confirm({ requestId: otherId, actor })]);
    assert.ok(reads >= 3, 'MongoDB write contention must retry a transaction callback');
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
    assert.equal((await ExtraHoursRequest.findById(requestId).lean()).statusHistory.length, 0);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 0);
    assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 1000);
  });
  await t.test('closed/overdue installments and another student cannot post', async () => {
    await seed();
    await StudentInstallment.updateOne({}, { $set: { status: 'CLOSED' } });
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'NEXT_INSTALLMENT_MISSING' });
    await assert.rejects(service.confirm({ requestId, actor: { ...actor, studentId: new mongoose.Types.ObjectId().toString() } }), { status: 404 });
    await seed(false);
    await billing.provision({ actor: { actor: 'administrator', id: actor.id }, installment: {
      studentId: actor.studentId, academicTermId: String(academicTermId), reference: 'SYNTHETIC-OVERDUE', dueAt: '2029-12-01T00:00:00Z',
      currency: 'EGP', acceptsExtraHours: true, sourceSystem: 'DISPOSABLE-TEST', sourceReference: 'SYNTHETIC-OVERDUE' } });
    await assert.rejects(service.confirm({ requestId, actor }), { code: 'NEXT_INSTALLMENT_MISSING' });
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
  });
  await t.test('real session/CSRF HTTP confirmation persists read-back and authorization without wallet debit', async () => {
    await seed();
    const app = express(); app.use(express.json());
    app.use(session({ secret: randomUUID(), resave: false, saveUninitialized: false }));
    // Bootstrap exists ONLY in this disposable test app, never production.
    app.post('/test-session', (req, res) => { req.session.userId = actor.id; res.json({ data: {} }); });
    app.get('/api/auth/csrf-token', issueCsrfToken);
    app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter({ service: createExtraHoursDeferralEligibilityService({ billing }) }));
    app.use('/api/extra-hours-payments', createExtraHoursDeferralConfirmationRouter({ service }));
    app.use((error, _req, res, next) => {
      if (res.headersSent) return next(error);
      return res.status(error.status || 500).json({ error: { code: error.code } });
    });
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    try {
      const origin = `http://127.0.0.1:${server.address().port}`;
      const path = `/api/extra-hours-payments/${requestId}`;
      assert.equal((await fetch(`${origin}${path}/deferral-eligibility`)).status, 401);
      const login = await fetch(`${origin}/test-session`, { method: 'POST' });
      const cookie = login.headers.get('set-cookie').split(';')[0];
      const tokenResponse = await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie: cookie } });
      const csrfToken = (await tokenResponse.json()).data.csrfToken;
      const headers = { Cookie: cookie, Origin: origin, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' };
      const before = await (await fetch(`${origin}${path}/deferral-eligibility`, { headers })).json();
      assert.equal(before.data.postingVerified, false);
      assert.equal((await fetch(`${origin}${path}/deferral`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
      assert.equal((await fetch(`${origin}${path}/deferral`, { method: 'POST', headers, body: '{"amountPiasters":1}' })).status, 400);
      assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
      const confirmed = await fetch(`${origin}${path}/deferral`, { method: 'POST', headers, body: '{}' });
      assert.equal(confirmed.status, 200);
      const refreshed = await (await fetch(`${origin}${path}/deferral-eligibility`, { headers })).json();
      assert.equal(refreshed.data.postingVerified, true);
      assert.equal((await fetch(`${origin}${path}/deferral`, { method: 'POST', headers, body: '{}' })).status, 409);
      const settled = await ExtraHoursRequest.findById(requestId).lean();
      assert.equal(settled.statusHistory.length, 1);
      assert.equal(selectExtraHoursAuthorization({ requests: [settled], courseId: settled.requestedCourses[0].courseId,
        courseCreditHours: 1, selectedHours: 25, standardAllowedHours: 24 }).requestId.toString(), requestId);
      assert.equal((await StudentWallet.findOne({ studentId: actor.studentId }).lean()).balance, 1000);
    } finally { await new Promise(resolve => server.close(resolve)); }
  });
});
