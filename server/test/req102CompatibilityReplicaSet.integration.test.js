import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { Schedule } from '../src/models/Schedule.js';
import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { reverseExtraHoursFinancialRecord } from '../src/services/extraHoursFinancialReversalService.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

test('Req92 -> Req102 -> Req94 real isolated lifecycle', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async t => {
  const database = `req102_test_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(`mongodb://127.0.0.1:27099/${database}?replicaSet=req92-isolated&directConnection=true`,
    { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 3000 });
  assert.equal((await mongoose.connection.db.admin().command({ hello: 1 })).setName, 'req92-isolated');
  assert.equal((await mongoose.connection.db.admin().command({ getCmdLineOpts: 1 })).parsed.net.bindIp, '127.0.0.1');
  t.after(async () => { try { if (mongoose.connection.name === database && mongoose.connection.host === '127.0.0.1') await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); } });
  for (const model of [InstallmentDeferredCharge, StudentInstallment, ExtraHoursRequest, ExtraHoursFinancialRecord, StudentWallet, Schedule]) {
    await model.createCollection(); await model.createIndexes();
  }
  const id = () => new mongoose.Types.ObjectId();
  const studentId = id(), termId = id(), actor = { actor: 'coordinator', id: String(id()) };
  const courseId = id();
  const confirm = createExtraHoursConfirmationService();
  async function seed({ paid = false, cancelled = true } = {}) {
    for (const model of [InstallmentDeferredCharge, StudentInstallment, ExtraHoursRequest, ExtraHoursFinancialRecord, StudentWallet, Schedule]) await model.deleteMany({});
    const request = await ExtraHoursRequest.create({ studentId, academicTermId: termId, requestedByUserId: actor.id,
      requestStatus: cancelled ? 'CANCELLED' : 'SUBMITTED', requestedHours: 1,
      requestedCourses: [{ courseId, requestedHours: 1, courseCategory: 'NEW', costPerHour: 800, calculatedCost: 800 }],
      eligibilitySnapshot: { eligible: true, checks: { synthetic: true } }, approvedTotalCost: 800,
      coordinatorDecision: 'APPROVED', paymentChoice: paid ? 'PAY_NOW' : 'PAY_LATER', paymentChoiceConfirmedAt: new Date('2026-01-01'),
      settlementStatus: paid ? 'PAID' : 'DEFERRED_TO_NEXT_INSTALLMENT', settlementOption: paid ? 'WALLET' : 'NEXT_UNIVERSITY_INSTALLMENT' });
    const installment = await StudentInstallment.create({ studentId, academicTermId: termId, reference: 'SYNTHETIC-REQ102',
      dueAt: new Date('2099-01-01'), currency: 'EGP', status: 'OPEN', acceptsExtraHours: true,
      sourceSystem: 'ISOLATED-TEST', sourceReference: 'TEST', provisionedByUserId: actor.id });
    const charge = paid ? null : await InstallmentDeferredCharge.create({ studentId, installmentId: installment._id,
      extraHoursRequestId: request._id, postingKey: `extra-hours:${request._id}`, amountPiasters: 80000, currency: 'EGP', status: 'OUTSTANDING' });
    const record = await ExtraHoursFinancialRecord.create({ studentId, extraHoursRequestId: request._id,
      recordType: paid ? 'PAYMENT_ATTEMPT' : 'DEFERRED_CHARGE', status: 'SUCCEEDED',
      settlementOption: paid ? 'WALLET' : 'NEXT_UNIVERSITY_INSTALLMENT', amount: 800, currency: 'EGP',
      ...(charge ? { deferredChargeReference: String(charge._id), installmentReference: installment.reference, installmentDueDate: installment.dueAt } : {}),
      occurredAt: new Date('2026-01-02') });
    await StudentWallet.create({ studentId, balance: 0 });
    await Schedule.create({ studentId, academicTermId: termId, scheduleType: 'ADVISING', state: 'DRAFT',
      courseAssignments: [{ courseOfferingId: id(), assignedSlotIds: [], selectionType: 'NON_MANDATORY', addedByExtraHoursRequestId: request._id }] });
    return { request, charge, record, args: { requestId: String(request._id), studentId: String(studentId) } };
  }
  const reverse = fixture => reverseExtraHoursFinancialRecord({ actor, recordId: String(fixture.record._id), reason: 'Approved isolated cancellation' });
  await t.test('OUTSTANDING confirmation available; cancelled charge without reversal cannot produce success', async () => {
    const f = await seed({ cancelled: false }); assert.equal((await confirm.get(f.args)).status, 'AVAILABLE');
    await InstallmentDeferredCharge.updateOne({ _id: f.charge._id }, { $set: { status: 'CANCELLED' } }, { runValidators: true });
    assert.equal((await confirm.get(f.args)).status, 'BLOCKED');
  });
  await t.test('cancellation is atomic, retains metadata/history, revokes additions and never credits wallet', async () => {
    const f = await seed(); const result = await reverse(f); assert.equal(result.action, 'DEFERRED_CHARGE_CANCELLATION');
    const charge = await InstallmentDeferredCharge.findById(f.charge._id).lean();
    assert.equal(charge.status, 'CANCELLED'); assert.ok(charge.cancelledAt instanceof Date);
    assert.equal(String(charge.cancelledByUserId), actor.id); assert.equal(charge.cancellationReason, 'Approved isolated cancellation');
    assert.equal((await StudentWallet.findOne({ studentId }).lean()).balance, 0);
    assert.equal((await Schedule.findOne({ studentId }).lean()).courseAssignments.length, 0);
    const settled = await ExtraHoursRequest.findById(f.request._id).lean(); assert.equal(settled.settlementStatus, 'CANCELLED');
    assert.equal(selectExtraHoursAuthorization({ requests: [settled], courseId, courseCreditHours: 1, selectedHours: 31, standardAllowedHours: 30 }), null);
    assert.equal((await confirm.get(f.args)).status, 'BLOCKED'); assert.equal((await confirm.get(f.args)).downloadAvailable, false);
    await assert.rejects(reverse(f), { code: 'FINANCIAL_RECORD_ALREADY_REVERSED' });
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ reversesRecordId: f.record._id }), 1);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: f.request._id }), 1);
  });
  await t.test('audit failure rolls back charge and schedule changes', async () => {
    const f = await seed(); const create = ExtraHoursFinancialRecord.create;
    ExtraHoursFinancialRecord.create = async () => { throw new Error('injected ledger failure'); };
    try { await assert.rejects(reverse(f), /injected ledger failure/); } finally { ExtraHoursFinancialRecord.create = create; }
    assert.equal((await InstallmentDeferredCharge.findById(f.charge._id).lean()).status, 'OUTSTANDING');
    assert.equal((await Schedule.findOne({ studentId }).lean()).courseAssignments.length, 1);
    assert.equal((await ExtraHoursRequest.findById(f.request._id).lean()).settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
  });
  await t.test('concurrent cancellation commits once', async () => {
    const f = await seed(); const results = await Promise.allSettled([reverse(f), reverse(f)]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ reversesRecordId: f.record._id }), 1);
  });
  await t.test('active requests and student actors cannot reverse', async () => {
    const f = await seed({ cancelled: false }); await assert.rejects(reverse(f), { code: 'REQUEST_NOT_CANCELLED' });
    await assert.rejects(reverseExtraHoursFinancialRecord({ actor: { ...actor, actor: 'advising_student' }, recordId: String(f.record._id), reason: 'Isolated invalid actor' }), { code: 'FORBIDDEN' });
    assert.equal((await InstallmentDeferredCharge.findById(f.charge._id).lean()).status, 'OUTSTANDING');
  });
  await t.test('Req102 paid refund credits wallet once and preserves Req92 charges', async () => {
    const f = await seed({ paid: true }); assert.equal((await reverse(f)).action, 'REFUND');
    assert.equal((await StudentWallet.findOne({ studentId }).lean()).balance, 800);
    assert.equal(await InstallmentDeferredCharge.countDocuments(), 0);
    await assert.rejects(reverse(f), { code: 'FINANCIAL_RECORD_ALREADY_REVERSED' });
  });
  await t.test('review holds, pending operations, duplicate originals and mismatched facts reject without writes', async () => {
    for (const scenario of ['hold', 'pending-reversal', 'pending-payment', 'duplicate-original', 'mismatch']) {
      const f = await seed();
      if (scenario === 'hold') await ExtraHoursRequest.updateOne({ _id: f.request._id }, { $set: { paymentReviewRequired: true } });
      else if (scenario === 'mismatch') await ExtraHoursRequest.updateOne({ _id: f.request._id }, { $set: { approvedTotalCost: 801 } });
      else await ExtraHoursFinancialRecord.create({ studentId, extraHoursRequestId: f.request._id,
        recordType: scenario === 'pending-reversal' ? 'DEFERRED_CHARGE_CANCELLATION' : 'PAYMENT_ATTEMPT',
        status: scenario === 'duplicate-original' ? 'SUCCEEDED' : 'PENDING',
        settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT', amount: 800, currency: 'EGP' });
      const before = await ExtraHoursFinancialRecord.countDocuments();
      await assert.rejects(reverse(f), { code: scenario === 'hold' ? 'PAYMENT_REVIEW_REQUIRED'
        : scenario === 'mismatch' ? 'FINANCIAL_EVIDENCE_MISMATCH' : 'FINANCIAL_OPERATIONS_CONFLICT' });
      assert.equal(await ExtraHoursFinancialRecord.countDocuments(), before);
      assert.equal((await InstallmentDeferredCharge.findById(f.charge._id).lean()).status, 'OUTSTANDING');
      assert.equal((await Schedule.findOne({ studentId }).lean()).courseAssignments.length, 1);
      assert.equal((await StudentWallet.findOne({ studentId }).lean()).balance, 0);
    }
    await assert.rejects(reverseExtraHoursFinancialRecord({ actor, recordId: 'bad', reason: 'Invalid identifier test' }), { code: 'INVALID_RECORD_ID' });
  });
});
