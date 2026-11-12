import { receiptPdfText } from './helpers/receiptPdfText.js';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { evaluateExtraHoursConfirmation } from '../src/services/extraHoursConfirmationPolicy.js';
import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { createExtraHoursConfirmationRouter } from '../src/routes/extraHoursConfirmationRoutes.js';

const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24), recordId = '4'.repeat(24);
const choiceDate = new Date('2026-11-07T08:00:00Z'), settlementDate = new Date('2026-11-07T10:00:00Z');
function requestFixture(deferred = false, overrides = {}) {
  return { _id: requestId, studentId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    approvedTotalCost: 600, paymentChoice: deferred ? 'PAY_LATER' : 'PAY_NOW', paymentChoiceConfirmedAt: choiceDate,
    settlementStatus: deferred ? 'DEFERRED_TO_NEXT_INSTALLMENT' : 'PAID',
    settlementOption: deferred ? 'NEXT_UNIVERSITY_INSTALLMENT' : 'WALLET', ...overrides };
}
function recordFixture(deferred = false, overrides = {}) {
  return { _id: recordId, studentId, extraHoursRequestId: requestId, status: 'SUCCEEDED',
    recordType: deferred ? 'DEFERRED_CHARGE' : 'PAYMENT_ATTEMPT',
    settlementOption: deferred ? 'NEXT_UNIVERSITY_INSTALLMENT' : 'WALLET',
    amount: 600, currency: 'EGP', occurredAt: settlementDate,
    ...(deferred ? { installmentReference: 'SYNTHETIC-INSTALLMENT' } : { transactionReference: 'SYNTHETIC-PAYMENT' }), ...overrides };
}
const codes = result => result.blockingReasons.map(item => item.code);
const verifyFixture = input => evaluateExtraHoursConfirmation(input, { producerContractVerified: true });

let writes, connections, walletCalls;
test.beforeEach(() => {
  writes = 0; connections = 0; walletCalls = 0;
  for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'findOneAndUpdate',
    'findOneAndReplace', 'findOneAndDelete', 'deleteOne', 'deleteMany', 'bulkWrite']) {
    mock.method(mongoose.Collection.prototype, method, () => { writes++; assert.fail(`Forbidden database write: ${method}`); });
  }
  for (const method of ['findOne', 'findById', 'updateOne', 'findOneAndUpdate', 'create']) {
    mock.method(StudentWallet, method, () => { walletCalls++; assert.fail('No wallet access'); });
  }
  mock.method(mongoose, 'connect', () => { connections++; assert.fail('No database connections'); });
  mock.method(mongoose.Connection.prototype, 'openUri', () => { connections++; assert.fail('No database connections'); });
});
test.afterEach(() => {
  mock.restoreAll();
  assert.equal(writes, 0); assert.equal(connections, 0); assert.equal(walletCalls, 0);
});

async function http(t, options = {}) {
  const { signedIn = true, active = true, role = 'STUDENT', request = requestFixture(), records = [] } = options;
  const studentType = Object.hasOwn(options, 'studentType') ? options.studentType : 'ADVISING';
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: userId, role,
    accountStatus: active ? 'ACTIVE' : 'INACTIVE', advisorMembership: { isActive: true } }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => options.noStudent ? null : ({
    _id: studentId, ...(studentType === undefined ? {} : { studentType }),
  }) }) }));
  const lookups = [], financialLookups = [], projections = [];
  mock.method(ExtraHoursRequest, 'findOne', filter => {
    lookups.push(filter);
    return { select(projection) {
      projections.push(projection);
      return { session() { return this; }, lean: async () => request && request._id === filter._id && request.studentId === filter.studentId ? structuredClone(request) : null };
    } };
  });
  mock.method(ExtraHoursFinancialRecord, 'find', filter => {
    financialLookups.push(filter);
    return { select(projection) {
      projections.push(projection);
      return { session() { return this; }, lean: async () => structuredClone(records.filter(item => item.studentId === filter.studentId
        && item.extraHoursRequestId === filter.extraHoursRequestId && filter.recordType.$in.includes(item.recordType))) };
    } };
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = signedIn ? { userId } : {}; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursConfirmationRouter({ service: createExtraHoursConfirmationService({
    runRead: work => work({}), paymentVerifier: options.paymentVerifier,
    charges: { findOne: () => ({ session() { return this; }, lean: async () => null }) },
  }) }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.status || 500).json({ error: { code: error.code, message: error.message } });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`, localFetch = globalThis.fetch;
  mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(new URL(url).origin, origin, 'No gateway or external requests');
    return localFetch(url, init);
  });
  return { lookups, financialLookups, projections,
    async send({ id = requestId, query = '', method = 'GET', body, suffix = '' } = {}) {
      const response = await fetch(`${origin}/api/extra-hours-payments/${id}/confirmation${suffix}${query}`, {
        method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const json = response.headers.get('content-type')?.includes('application/json');
      return { status: response.status, cache: response.headers.get('cache-control'), disposition: response.headers.get('content-disposition'),
        body: json ? await response.json() : null, text: json ? null : await response.text() };
    },
  };
}

for (const options of [{ signedIn: false }, { active: false }, { role: 'UNKNOWN' }, { role: 'ADVISOR' },
  { role: 'COORDINATOR' }, { role: 'ADMINISTRATOR' }, { studentType: 'NORMAL' }, { studentType: undefined },
  { studentType: null }, { studentType: 'UNKNOWN' }, { studentType: 'advising' }, { studentType: '' },
  { studentType: 1 }, { studentType: ['ADVISING'] }, { studentType: { type: 'ADVISING' } }, { noStudent: true }]) {
  test(`rejects unauthorized account ${JSON.stringify(options)}`, async t => {
    const app = await http(t, options), response = await app.send();
    assert.equal(response.status, options.signedIn === false || options.active === false ? 401 : 403);
    assert.equal(response.body.data, undefined);
    assert.equal((await app.send({ suffix: '/download' })).status, response.status);
    assert.equal(app.lookups.length, 0); assert.equal(app.financialLookups.length, 0);
  });
}

test('strict ID/query validation rejects before domain lookups', async t => {
  const app = await http(t);
  for (const id of ['invalid', 'g'.repeat(24), '1'.repeat(23), '1'.repeat(25), '123456789012', '%20' + requestId]) {
    assert.equal((await app.send({ id })).status, 400);
  }
  for (const query of ['?studentId=' + studentId, '?recordId=' + recordId, '?producerContractVerified=true', '?currency=EGP']) {
    assert.equal((await app.send({ query })).status, 400);
    assert.equal((await app.send({ query, suffix: '/download' })).status, 400);
  }
  assert.equal(app.lookups.length, 0); assert.equal(app.financialLookups.length, 0);
});

test('missing and other-student requests have identical generic 404 responses', async t => {
  const app = await http(t, { request: requestFixture(false, { studentId: '5'.repeat(24) }), records: [recordFixture()] });
  const other = await app.send(), missing = await app.send({ id: '6'.repeat(24) });
  assert.equal(other.status, 404); assert.equal(missing.status, 404);
  assert.equal((await app.send({ suffix: '/download' })).status, 404);
  assert.deepEqual(other.body, missing.body);
  assert.deepEqual(other.body, { error: { code: 'REQUEST_NOT_FOUND', message: 'Extra-hours request unavailable.' } });
  assert.equal(app.financialLookups.length, 0);
});

for (const paymentMethod of ['WALLET', 'PAYMENT_GATEWAY']) {
  test(`verified fictional ${paymentMethod} payment can download its actual method/reference; no verifier blocks it`, async t => {
    const app = await http(t, { request: requestFixture(false, { settlementOption: paymentMethod }),
      records: [recordFixture(false, { settlementOption: paymentMethod })],
      paymentVerifier: { verify: async () => ({ verified: true, recordId, requestId, studentId, amountPiasters: 60000,
        currency: 'EGP', paymentMethod, transactionReference: 'SYNTHETIC-PAYMENT', settledAt: settlementDate }) },
    });
    const response = await app.send({ suffix: '/download' });
    assert.equal(response.status, 200); assert.equal(response.cache, 'no-store');
    assert.match(response.disposition, /attachment; filename="extra-hours-receipt-/);
    assert.match(response.text, /^%PDF-/);
    assert.match(response.disposition, /\.pdf/);
    const pdfText = receiptPdfText(response.text);
    assert.ok(pdfText.includes(`Payment method: ${paymentMethod}`));
    assert.match(pdfText, /Transaction reference: SYNTHETIC-PAYMENT/);
    assert.match(pdfText, /Amount paid: 600.00 EGP/);
    assert.doesNotMatch(pdfText, /UNPAID|Related installment/);
  });
}

test('records must belong to the student and the same request', async t => {
  const app = await http(t, { records: [recordFixture(false, { studentId: '5'.repeat(24) }),
    recordFixture(false, { extraHoursRequestId: '6'.repeat(24) })] });
  const result = (await app.send()).body.data;
  assert.equal(result.status, 'BLOCKED');
  assert.deepEqual(codes(result), ['SETTLEMENT_RECORD_MISSING']);
  assert.equal(result.document, null);
  assert.deepEqual(app.financialLookups, [{ studentId, extraHoursRequestId: requestId,
    recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE', 'REFUND', 'DEFERRED_CHARGE_CANCELLATION'] } }]);
});

for (const status of [null, 'PENDING', 'FAILED', 'CANCELLED']) {
  test(`no completed settlement (${status}) is UNAVAILABLE, not successful`, async t => {
    const app = await http(t, { request: requestFixture(false, { settlementStatus: 'PAYMENT_PENDING', settlementOption: null }),
      records: status ? [recordFixture(false, { status })] : [] });
    const result = (await app.send()).body.data;
    assert.equal(result.status, 'UNAVAILABLE'); assert.equal(result.documentType, null);
    assert.equal(result.document, null); assert.equal(result.downloadAvailable, false);
  });
}

for (const deferred of [false, true]) {
  test(`unverified service evidence cannot promote plausible ${deferred ? 'deferred' : 'paid'} evidence`, async t => {
    const app = await http(t, { request: requestFixture(deferred, { producerContractVerified: true }),
      records: [recordFixture(deferred, { producerContractVerified: true, rawGatewayPayload: { secret: 'hidden' }, balanceAfter: 1000 })] });
    const response = await app.send(), result = response.body.data;
    assert.equal(response.status, 200); assert.equal(response.cache, 'no-store');
    assert.deepEqual(Object.keys(result).sort(), ['requestId', 'status', 'documentType', 'document', 'downloadAvailable', 'blockingReasons'].sort());
    assert.equal(result.status, 'BLOCKED'); assert.equal(result.document, null); assert.equal(result.documentType, null);
    assert.equal(result.downloadAvailable, false);
    assert.deepEqual(codes(result), ['PRODUCER_CONTRACT_UNVERIFIED']);
    assert.doesNotMatch(JSON.stringify(response.body), /secret|hidden|rawGatewayPayload|balanceAfter|studentId|SYNTHETIC/);
    assert.ok(app.projections.every(projection => !/rawGateway|balanceAfter|responseNote/.test(projection)));
  });
}

for (const method of ['WALLET', 'PAYMENT_GATEWAY']) {
  test(`pure synthetic verified ${method} fixture yields an allowlisted paid receipt`, () => {
    const input = { request: requestFixture(false, { settlementOption: method }), records: [recordFixture(false, { settlementOption: method,
      rawGatewayPayload: 'hidden', walletId: 'hidden', balanceAfter: 1000 })] };
    const before = structuredClone(input), result = verifyFixture(input);
    assert.equal(result.status, 'AVAILABLE'); assert.equal(result.documentType, 'PAID_RECEIPT');
    assert.deepEqual(result.document, { amount: 600, currency: 'EGP', paymentMethod: method,
      transactionReference: 'SYNTHETIC-PAYMENT', settlementDate: settlementDate.toISOString() });
    assert.equal(result.downloadAvailable, true); assert.deepEqual(result.blockingReasons, []);
    assert.deepEqual(input, before);
  });
}

test('pure synthetic verified deferred fixture yields an outstanding confirmation, not a paid receipt', () => {
  const result = verifyFixture({ request: requestFixture(true), records: [recordFixture(true)] });
  assert.equal(result.status, 'AVAILABLE'); assert.equal(result.documentType, 'DEFERRED_CONFIRMATION');
  assert.deepEqual(result.document, { amountDue: 600, currency: 'EGP', installmentReference: 'SYNTHETIC-INSTALLMENT', confirmationDate: settlementDate.toISOString() });
  assert.equal(result.document.paymentMethod, undefined); assert.equal(result.document.transactionReference, undefined);
  assert.equal(result.downloadAvailable, true);
});

const invalidRecords = [
  ...[null, '', ' ', 'x\nref', 'x'.repeat(201), 123].map(transactionReference => [{ transactionReference }, 'TRANSACTION_REFERENCE_REQUIRED']),
  ...[undefined, null, '', 'egp', 1].map(currency => [{ currency }, 'SETTLEMENT_CURRENCY_UNCONFIRMED']),
  ...[null, undefined, new Date('invalid'), '2026-11-07T10:00:00Z'].map(occurredAt => [{ occurredAt }, 'INVALID_SETTLEMENT_TIMESTAMP']),
  ...[null, 0, -1, NaN, Infinity, '600'].map(amount => [{ amount }, 'INVALID_SETTLEMENT_AMOUNT']),
  [{ settlementOption: 'NEXT_UNIVERSITY_INSTALLMENT' }, 'SETTLEMENT_OUTCOME_MISMATCH'],
];
for (const [index, [overrides, expected]] of invalidRecords.entries()) {
  test(`incomplete paid evidence ${index}: ${expected}`, () => {
    const result = verifyFixture({ request: requestFixture(), records: [recordFixture(false, overrides)] });
    assert.equal(result.status, 'BLOCKED'); assert.equal(result.document, null); assert.ok(codes(result).includes(expected));
  });
}

for (const installmentReference of [null, '', ' ', 123, 'bad\nref']) {
  test(`deferred evidence needs an authoritative installment reference: ${JSON.stringify(installmentReference)}`, () => {
    const result = verifyFixture({ request: requestFixture(true), records: [recordFixture(true, { installmentReference })] });
    assert.equal(result.status, 'BLOCKED'); assert.ok(codes(result).includes('INSTALLMENT_REFERENCE_REQUIRED'));
  });
}

for (const overrides of [{ paymentChoice: 'PAY_LATER' }, { paymentChoiceConfirmedAt: null },
  { settlementStatus: 'PAYMENT_PENDING' }, { settlementOption: 'PAYMENT_GATEWAY' },
  { requestStatus: 'CANCELLED' }, { coordinatorDecision: 'PENDING' }]) {
  test(`request/record mismatch blocks confirmation: ${JSON.stringify(overrides)}`, () => {
    const result = verifyFixture({ request: requestFixture(false, overrides), records: [recordFixture()] });
    assert.equal(result.status, 'BLOCKED'); assert.equal(result.document, null);
  });
}

test('choice timestamp is never used as the settlement timestamp', () => {
  const result = verifyFixture({ request: requestFixture(), records: [recordFixture(false, { occurredAt: undefined, createdAt: settlementDate })] });
  assert.equal(result.status, 'BLOCKED'); assert.ok(codes(result).includes('INVALID_SETTLEMENT_TIMESTAMP'));
});

test('duplicate successful records, even for different methods, are blocked', () => {
  for (const other of [recordFixture(false, { _id: '5'.repeat(24) }), recordFixture(true, { _id: '5'.repeat(24) })]) {
    const result = verifyFixture({ request: requestFixture(), records: [recordFixture(), other] });
    assert.deepEqual(codes(result), ['DUPLICATE_SUCCESSFUL_SETTLEMENTS']); assert.equal(result.document, null);
  }
});

test('another pending operation blocks an otherwise completed settlement', () => {
  const result = verifyFixture({ request: requestFixture(), records: [recordFixture(), recordFixture(false, { _id: '5'.repeat(24), status: 'PENDING' })] });
  assert.equal(result.status, 'BLOCKED'); assert.ok(codes(result).includes('PENDING_SETTLEMENT_CONFLICT'));
});

for (const deferred of [false, true]) {
  for (const reversalStatus of ['SUCCEEDED', 'PENDING', 'FAILED', 'CANCELLED']) {
    test(`${deferred ? 'deferral cancellation' : 'refund'} ${reversalStatus} is interpreted without changing records`, () => {
      const reversal = recordFixture(deferred, { _id: '5'.repeat(24), recordType: deferred ? 'DEFERRED_CHARGE_CANCELLATION' : 'REFUND', status: reversalStatus, reversesRecordId: recordId });
      const result = verifyFixture({ request: requestFixture(deferred), records: [recordFixture(deferred), reversal] });
      assert.equal(result.status, ['SUCCEEDED', 'PENDING'].includes(reversalStatus) ? 'BLOCKED' : 'AVAILABLE');
      if (reversalStatus === 'SUCCEEDED') assert.ok(codes(result).includes('SETTLEMENT_REVERSED'));
    });
  }
}

test('unlinked successful reversals and invalid record IDs fail closed', () => {
  const result = verifyFixture({ request: requestFixture(), records: [recordFixture(), recordFixture(false, {
    _id: '5'.repeat(24), recordType: 'REFUND', reversesRecordId: null,
  })] });
  assert.ok(codes(result).includes('REVERSAL_LINKAGE_UNRESOLVED'));
  for (const overrides of [{ _id: 'invalid' }, { studentId: '5'.repeat(24) }, { extraHoursRequestId: '5'.repeat(24) }]) {
    assert.deepEqual(codes(verifyFixture({ request: requestFixture(), records: [recordFixture(false, overrides)] })), ['RECORD_LINKAGE_INVALID']);
  }
});

test('service validates identity without queries', async () => {
  const service = createExtraHoursConfirmationService({ requests: { findOne() { assert.fail('Unexpected lookup'); } } });
  await assert.rejects(service.get({ requestId, studentId: undefined }), { status: 403 });
  await assert.rejects(service.get({ requestId: 'invalid', studentId }), { status: 400 });
});

test('repeated reads have no effects; unavailable downloads and all mutations are refused', async t => {
  const request = requestFixture(), records = [recordFixture()], before = structuredClone({ request, records });
  const app = await http(t, { request, records });
  assert.deepEqual((await app.send()).body, (await app.send()).body);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await app.send({ method, body: { confirm: true } })).status, 404);
  assert.equal((await app.send({ suffix: '/download' })).status, 409);
  assert.deepEqual({ request, records }, before);
});

test('normal app mounts one confirmation router and evidence reader has no financial writes', async () => {
  const index = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.equal((index.match(/app.use\('\/api\/extra-hours-payments', createExtraHoursConfirmationRouter\(\)\)/g) ?? []).length, 1);
  const source = await readFile(new URL('../src/services/extraHoursConfirmationService.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /findOneAndUpdate|\.save\(|\.create\(|\.update|gatewayService|activationService/i);
});
