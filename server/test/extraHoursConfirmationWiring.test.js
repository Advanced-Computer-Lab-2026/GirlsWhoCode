import { receiptPdfText } from './helpers/receiptPdfText.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { createExtraHoursConfirmationRouter } from '../src/routes/extraHoursConfirmationRoutes.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const id = n => String(n).repeat(24);
const requestId = id(1), studentId = id(2), userId = id(3), recordId = id(4), termId = id(5), chargeId = id(6), installmentId = id(7);
const at = new Date('2026-11-10T10:00:00Z'), due = new Date('2027-01-15T12:00:00Z');
function fixture(method = 'WALLET') {
  const deferred = method === 'NEXT_UNIVERSITY_INSTALLMENT';
  return {
    request: { _id: requestId, studentId, academicTermId: termId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', approvedTotalCost: 800,
      paymentChoice: deferred ? 'PAY_LATER' : 'PAY_NOW', paymentChoiceConfirmedAt: at, settlementStatus: deferred ? 'DEFERRED_TO_NEXT_INSTALLMENT' : 'PAID', settlementOption: method },
    record: { _id: recordId, studentId, extraHoursRequestId: requestId, recordType: deferred ? 'DEFERRED_CHARGE' : 'PAYMENT_ATTEMPT', status: 'SUCCEEDED',
      amount: 800, currency: 'EGP', settlementOption: method, transactionReference: 'verified-transaction', occurredAt: at,
      ...(deferred ? { deferredChargeReference: chargeId, installmentReference: 'UPCOMING-1', installmentDueDate: due } : {}) },
    proof: { recordId, requestId, studentId, academicTermId: termId, amountPiasters: 80000, currency: 'EGP', paymentMethod: method,
      transactionReference: 'verified-transaction', verifiedAt: at, provider: method === 'WALLET' ? 'INTERNAL_WALLET' : 'PAYMOB', merchantId: 'merchant', providerOrderId: 'order' },
    charge: { _id: chargeId, studentId, extraHoursRequestId: requestId, installmentId, postingKey: `extra-hours:${requestId}`, status: 'OUTSTANDING', currency: 'EGP', amountPiasters: 80000 },
    installment: { _id: installmentId, studentId, academicTermId: termId, currency: 'EGP', reference: 'UPCOMING-1', dueAt: due },
    gatewayVerified: true, operations: 1,
  };
}

test('normal Req94 router uses real Req91 verification for owned wallet/gateway receipts and Req92 evidence for deferral downloads', async t => {
  for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'bulkWrite']) t.mock.method(mongoose.Collection.prototype, method, () => assert.fail('No database writes'));
  t.mock.method(mongoose, 'connect', () => assert.fail('No database connections'));
  t.mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('No database connections'));
  t.mock.method(console, 'error', () => {});
  const session = {}, selected = [];
  let state = fixture();
  const query = data => ({ select(fields) { selected.push(fields); return this; }, session(actual) { assert.equal(actual, session); return this; }, lean: async () => structuredClone(data), then(resolve, reject) { return Promise.resolve(structuredClone(data)).then(resolve, reject); } });
  // Service receives the exact session object returned by startSession.
  session.withTransaction = async (work, options) => { assert.equal(options.readConcern.level, 'snapshot'); return work(); };
  session.endSession = async () => {};
  t.mock.method(mongoose, 'startSession', async () => session);
  t.mock.method(User, 'findById', key => ({ select() { return this; }, lean: async () => ({ _id: key, role: key === id(8) ? 'ADVISOR' : 'STUDENT', accountStatus: 'ACTIVE', advisorMembership: { isActive: true } }) }));
  t.mock.method(Student, 'findOne', filter => ({ select() { return this; }, lean: async () => ({ _id: filter.userId === userId ? studentId : id(9), studentType: 'ADVISING' }) }));
  t.mock.method(ExtraHoursRequest, 'findOne', filter => query(filter.studentId === studentId ? state.request : null));
  t.mock.method(ExtraHoursRequest, 'exists', filter => { assert.deepEqual(filter.paymentReviewRequired, { $ne: true }); return query(state.request.paymentReviewRequired === true ? null : { _id: requestId }); });
  t.mock.method(ExtraHoursFinancialRecord, 'find', () => query([state.record]));
  t.mock.method(ExtraHoursFinancialRecord, 'countDocuments', () => query(state.operations));
  t.mock.method(ExtraHoursPaymentEvidence, 'findOne', filter => { assert.equal(filter.studentId, studentId); assert.equal(filter.recordId, recordId); return query(state.proof?.blocked ? null : state.proof); });
  t.mock.method(ExtraHoursGatewayAttempt, 'exists', filter => { assert.equal(filter.status, 'SUCCEEDED'); if (state.proof.provider === 'STRIPE') assert.equal(filter.provider, 'STRIPE'); assert.deepEqual(filter.reconciliationRequired, { $ne: true }); return query(state.gatewayVerified ? { _id: id(8) } : null); });
  t.mock.method(InstallmentDeferredCharge, 'findOne', () => query(state.charge));
  t.mock.method(StudentInstallment, 'findOne', () => query(state.installment));
  const app = express();
  app.use((req, _res, next) => { req.session = { userId: req.get('test-user') || userId }; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursConfirmationRouter());
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/extra-hours-payments/${requestId}/confirmation`;
  const get = (suffix = '', user = userId) => fetch(url + suffix, { headers: { 'test-user': user } });
  for (const method of ['WALLET', 'PAYMENT_GATEWAY', 'STRIPE', 'NEXT_UNIVERSITY_INSTALLMENT']) {
    state = fixture(method === 'STRIPE' ? 'PAYMENT_GATEWAY' : method); if (method === 'STRIPE') state.proof.provider = 'STRIPE'; const before = structuredClone(state);
    const response = await get(); assert.equal(response.status, 200); const result = (await response.json()).data;
    assert.equal(result.status, 'AVAILABLE'); assert.equal(result.downloadAvailable, true);
    assert.equal(result.documentType, method === 'NEXT_UNIVERSITY_INSTALLMENT' ? 'DEFERRED_CONFIRMATION' : 'PAID_RECEIPT');
    const first = await get('/download'); assert.equal(first.status, 200);
    assert.match(first.headers.get('content-type'), method === 'NEXT_UNIVERSITY_INSTALLMENT' ? /text\/plain/ : /application\/pdf/); assert.equal(first.headers.get('cache-control'), 'no-store');
    const text = await first.text(); assert.equal(await (await get('/download')).text(), text);
    const content = method === 'NEXT_UNIVERSITY_INSTALLMENT' ? text : receiptPdfText(text);
    if (method !== 'NEXT_UNIVERSITY_INSTALLMENT') { assert.match(text, /^%PDF-/); assert.match(first.headers.get('content-disposition'), /\.pdf/); }
    assert.match(content, /800.00 EGP/);
    assert.match(content, method === 'NEXT_UNIVERSITY_INSTALLMENT' ? /DEFERRED \/ UNPAID/ : /Transaction reference: verified-transaction/);
    assert.deepEqual(state, before);
    for (const suffix of ['', '/download']) { assert.equal((await get(suffix, id(9))).status, 404); assert.equal((await get(suffix, id(8))).status, 403); }
  }
  assert.ok(selected.some(fields => fields.includes('paymentReviewRequired')));
  const badCases = [
    state => { state.proof = null; }, state => { state.proof.blocked = true; },
    state => { state.proof.amountPiasters = 1; }, state => { state.proof.currency = 'USD'; },
    state => { state.operations = 2; }, state => { state.request.paymentReviewRequired = true; },
  ];
  for (const corrupt of badCases) { state = fixture(); corrupt(state); const result = (await (await get()).json()).data; assert.equal(result.downloadAvailable, false); assert.equal((await get('/download')).status, 409); }
  state = fixture('PAYMENT_GATEWAY'); state.gatewayVerified = false; assert.equal((await (await get()).json()).data.downloadAvailable, false);
  for (const method of ['WALLET', 'NEXT_UNIVERSITY_INSTALLMENT']) {
    for (const corrupt of [s => { s.request.paymentReviewRequired = true; }, s => { s.record.currency = 'USD'; }, s => { s.request.requestStatus = 'CANCELLED'; }]) {
      state = fixture(method); corrupt(state); assert.equal((await get('/download')).status, 409);
    }
  }
  state = fixture('NEXT_UNIVERSITY_INSTALLMENT'); delete state.record.currency;
  assert.equal((await (await get()).json()).data.downloadAvailable, true, 'legacy Req92 currency must be independently confirmed by EGP charge evidence');
});
