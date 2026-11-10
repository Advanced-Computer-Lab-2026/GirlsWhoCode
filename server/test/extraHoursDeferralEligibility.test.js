import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { evaluateExtraHoursDeferralEligibility } from '../src/services/extraHoursDeferralEligibilityPolicy.js';
import { createExtraHoursDeferralEligibilityService } from '../src/services/extraHoursDeferralEligibilityService.js';
import { createExtraHoursDeferralRouter } from '../src/routes/extraHoursDeferralRoutes.js';

const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24);
const expectedContracts = ['NEXT_INSTALLMENT_CONTRACT_UNCONFIRMED', 'DEFERRAL_EXECUTION_NOT_ENABLED'];
const codes = result => result.blockingReasons.map(item => item.code);
function fixture(overrides = {}) {
  return { _id: requestId, studentId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    approvedTotalCost: 600, paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date('2026-11-07T10:00:00Z'),
    settlementStatus: 'PAYMENT_PENDING', settlementOption: null, ...overrides };
}
function record(overrides = {}) {
  return { _id: '4'.repeat(24), studentId, extraHoursRequestId: requestId,
    recordType: 'DEFERRED_CHARGE', status: 'SUCCEEDED', ...overrides };
}

let writes, connections, walletCalls;
test.beforeEach(() => {
  writes = 0;
  connections = 0;
  walletCalls = 0;
  for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'findOneAndUpdate',
    'findOneAndReplace', 'findOneAndDelete', 'deleteOne', 'deleteMany', 'bulkWrite']) {
    mock.method(mongoose.Collection.prototype, method, () => { writes++; assert.fail(`Database write forbidden: ${method}`); });
  }
  for (const method of ['findOne', 'findById', 'updateOne', 'findOneAndUpdate', 'create']) {
    mock.method(StudentWallet, method, () => { walletCalls++; assert.fail('No wallet operations in deferral eligibility'); });
  }
  mock.method(mongoose, 'connect', () => { connections++; assert.fail('Live database connections forbidden'); });
  mock.method(mongoose.Connection.prototype, 'openUri', () => { connections++; assert.fail('Live database connections forbidden'); });
});
test.afterEach(() => {
  mock.restoreAll();
  assert.equal(writes, 0, 'No database or financial-record writes');
  assert.equal(connections, 0, 'No live database connections');
  assert.equal(walletCalls, 0, 'No wallet calls');
});

async function http(t, options = {}) {
  const { signedIn = true, active = true, role = 'STUDENT', request = fixture(), records = [] } = options;
  const studentType = Object.hasOwn(options, 'studentType') ? options.studentType : 'ADVISING';
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({
    _id: userId, role, accountStatus: active ? 'ACTIVE' : 'INACTIVE', advisorMembership: { isActive: true },
  }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => options.noStudent ? null : ({
    _id: studentId, ...(studentType === undefined ? {} : { studentType }),
  }) }) }));
  const lookups = [], projections = [], financialLookups = [], financialProjections = [];
  mock.method(ExtraHoursRequest, 'findOne', filter => {
    lookups.push(filter);
    return { select(projection) {
      projections.push(projection);
      return { lean: async () => request && request._id === filter._id && request.studentId === filter.studentId
        ? structuredClone(request) : null };
    } };
  });
  mock.method(ExtraHoursFinancialRecord, 'findOne', filter => {
    financialLookups.push(filter);
    return { select(projection) {
      financialProjections.push(projection);
      return { lean: async () => records.find(item => item.studentId === filter.studentId
        && item.extraHoursRequestId === filter.extraHoursRequestId
        && filter.recordType.$in.includes(item.recordType) && filter.status.$in.includes(item.status)) ?? null };
    } };
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = signedIn ? { userId } : {}; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursDeferralRouter());
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.status || 500).json({ error: { code: error.code, message: error.message } });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const localFetch = globalThis.fetch;
  mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(new URL(url).origin, origin, 'No gateway or billing requests');
    return localFetch(url, init);
  });
  return {
    lookups, projections, financialLookups, financialProjections,
    async send({ id = requestId, query = '', method = 'GET', body } = {}) {
      const response = await fetch(`${origin}/api/extra-hours-payments/${id}/deferral-eligibility${query}`, {
        method, headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, cache: response.headers.get('cache-control'),
        body: response.headers.get('content-type')?.includes('application/json') ? await response.json() : null };
    },
  };
}

test('valid approved confirmed PAY_LATER remains BLOCKED by missing real billing integration', async t => {
  const app = await http(t, { request: fixture({ responseNote: 'private note', requestedByUserId: userId,
    statusHistory: [{ private: true }], requestedCourses: [{ private: true }] }) });
  const result = await app.send();
  assert.equal(result.status, 200);
  assert.equal(result.cache, 'no-store');
  assert.deepEqual(Object.keys(result.body), ['data']);
  assert.deepEqual(Object.keys(result.body.data).sort(), ['requestId', 'status', 'readyForConfirmation', 'approvedAmount',
    'currency', 'approvedAmountPiasters', 'paymentChoice', 'settlementStatus', 'installmentReference', 'installmentDueDate', 'blockingReasons', 'installmentAvailable', 'postingVerified', 'deferredCharge'].sort());
  assert.equal(result.body.data.status, 'BLOCKED');
  assert.equal(result.body.data.readyForConfirmation, false);
  assert.equal(result.body.data.approvedAmount, 600);
  assert.equal(result.body.data.currency, 'EGP');
  assert.equal(result.body.data.approvedAmountPiasters, 60000);
  assert.equal(result.body.data.paymentChoice, 'PAY_LATER');
  assert.equal(result.body.data.settlementStatus, 'PAYMENT_PENDING');
  assert.equal(result.body.data.installmentReference, null);
  assert.equal(result.body.data.installmentDueDate, null);
  assert.deepEqual(codes(result.body.data), expectedContracts);
  assert.deepEqual(app.lookups, [{ _id: requestId, studentId }]);
  assert.equal(app.projections[0], '_id academicTermId requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus settlementOption paymentReviewRequired');
  assert.deepEqual(app.financialLookups, [{ studentId, extraHoursRequestId: requestId,
    recordType: { $in: ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'] }, status: { $in: ['PENDING', 'SUCCEEDED'] } }]);
  assert.deepEqual(app.financialProjections, ['_id recordType status amount currency settlementOption installmentReference installmentDueDate deferredChargeReference']);
  assert.doesNotMatch(JSON.stringify(result.body), /private|responseNote|requestedByUserId|statusHistory|requestedCourses|studentId/);
});

for (const options of [{ signedIn: false }, { active: false }, { role: 'UNKNOWN' }, { role: 'ADVISOR' },
  { role: 'COORDINATOR' }, { role: 'ADMINISTRATOR' }, { studentType: 'NORMAL' },
  { studentType: undefined }, { studentType: null }, { studentType: 'UNKNOWN' }, { studentType: '' },
  { studentType: 'advising' }, { studentType: 1 }, { studentType: ['ADVISING'] },
  { studentType: { type: 'ADVISING' } }, { noStudent: true }]) {
  test(`rejects unauthorized account ${JSON.stringify(options)} before domain lookups`, async t => {
    const app = await http(t, options);
    const result = await app.send();
    assert.equal(result.status, options.signedIn === false || options.active === false ? 401 : 403);
    assert.equal(result.body.data, undefined);
    assert.equal(app.lookups.length, 0);
    assert.equal(app.financialLookups.length, 0);
  });
}

test('invalid request IDs and unexpected query fields fail before database lookup', async t => {
  const app = await http(t);
  for (const id of ['invalid', '1'.repeat(23), '1'.repeat(25), 'g'.repeat(24), '123456789012', '%20' + requestId, requestId + '%20']) {
    assert.equal((await app.send({ id })).status, 400);
  }
  for (const query of ['?studentId=' + studentId, '?currency=EGP', '?installmentReference=FAKE', '?readyForConfirmation=true']) {
    assert.equal((await app.send({ query })).status, 400);
  }
  assert.equal(app.lookups.length, 0);
  assert.equal(app.financialLookups.length, 0);
});

test('other-student requests and missing requests have identical generic 404 responses', async t => {
  const app = await http(t, { request: fixture({ studentId: '5'.repeat(24), responseNote: 'hidden' }), records: [record()] });
  const other = await app.send();
  const missing = await app.send({ id: '6'.repeat(24) });
  assert.equal(other.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(other.body, missing.body);
  assert.deepEqual(other.body, { error: { code: 'REQUEST_NOT_FOUND', message: 'Extra-hours request unavailable.' } });
  assert.equal(app.financialLookups.length, 0);
});

const invalid = [
  ...['PENDING', 'REJECTED', null].map(coordinatorDecision => [{ coordinatorDecision }, 'COORDINATOR_APPROVAL_REQUIRED']),
  ...['CANCELLED', 'WITHDRAWN', 'PENDING', null].map(requestStatus => [{ requestStatus }, 'REQUEST_NOT_ACTIVE']),
  ...['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED'].map(settlementStatus => [{ settlementStatus }, 'SETTLEMENT_NOT_PENDING']),
  ...[null, undefined, 0, -1, NaN, Infinity, '600'].map(approvedTotalCost => [{ approvedTotalCost }, 'INVALID_APPROVED_AMOUNT']),
  ...['PAY_NOW', null, 'NEXT_UNIVERSITY_INSTALLMENT'].map(paymentChoice => [{ paymentChoice }, 'CONFIRMED_PAY_LATER_REQUIRED']),
  ...[null, undefined, new Date('invalid'), 'not-a-date', '2026-11-07T10:00:00Z'].map(paymentChoiceConfirmedAt => [{ paymentChoiceConfirmedAt }, 'CONFIRMED_PAY_LATER_REQUIRED']),
  ...['WALLET', 'PAYMENT_GATEWAY', 'NEXT_UNIVERSITY_INSTALLMENT'].map(settlementOption => [{ settlementOption }, 'CONFLICTING_SETTLEMENT']),
];
for (const [index, [overrides, expected]] of invalid.entries()) {
  test(`ineligible fixture ${index}: ${expected}`, async t => {
    const app = await http(t, { request: fixture(overrides) });
    const result = await app.send();
    assert.equal(result.status, 200);
    assert.equal(result.body.data.status, 'INELIGIBLE');
    assert.equal(result.body.data.readyForConfirmation, false);
    assert.ok(codes(result.body.data).includes(expected));
    assert.equal(codes(result.body.data).some(code => expectedContracts.includes(code)), false);
    if (expected === 'INVALID_APPROVED_AMOUNT' || expected === 'COORDINATOR_APPROVAL_REQUIRED') assert.equal(result.body.data.approvedAmount, null);
  });
}

for (const recordType of ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE']) {
  for (const status of ['PENDING', 'SUCCEEDED']) {
    test(`existing ${recordType}/${status} prevents a fresh deferral`, async t => {
      const app = await http(t, { records: [record({ recordType, status, transactionReference: 'private-reference' })] });
      const result = await app.send();
      assert.equal(result.body.data.status, 'INELIGIBLE');
      assert.ok(codes(result.body.data).includes('CONFLICTING_SETTLEMENT'));
      assert.doesNotMatch(JSON.stringify(result.body), /private-reference|transactionReference/);
    });
  }
}

test('ledger conflict lookup is scoped and excludes failures, cancellations and reversals', async t => {
  const app = await http(t, { records: [record({ studentId: '7'.repeat(24) }),
    record({ extraHoursRequestId: '8'.repeat(24) }), record({ status: 'FAILED' }), record({ status: 'CANCELLED' }),
    record({ recordType: 'REFUND' }), record({ recordType: 'DEFERRED_CHARGE_CANCELLATION' })] });
  assert.equal((await app.send()).body.data.status, 'BLOCKED');
});

test('unsupported currency, installment and approval flags never resolve Stage 1 blockers', () => {
  const request = fixture({ approvedCurrency: 'EGP', currency: 'EGP', amountPiasters: 60000,
    installmentReference: 'UNVERIFIED', installmentDueDate: new Date(),
    approvedSnapshot: { immutable: true }, activationAvailable: true });
  const before = structuredClone(request);
  const result = evaluateExtraHoursDeferralEligibility(request);
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.readyForConfirmation, false);
  assert.equal(result.currency, 'EGP');
  assert.equal(result.installmentReference, null);
  assert.equal(result.installmentDueDate, null);
  assert.deepEqual(codes(result), expectedContracts);
  assert.deepEqual(request, before);
});

test('invalid sub-piaster approved amount cannot be used for deferral', () => {
  const result = evaluateExtraHoursDeferralEligibility(fixture({ approvedTotalCost: 600.125 }));
  assert.equal(result.approvedAmount, null);
  assert.equal(result.approvedAmountPiasters, null);
  assert.equal(result.readyForConfirmation, false);
  assert.ok(codes(result).includes('INVALID_APPROVED_AMOUNT'));
});

test('payment review hold makes Pay Later ineligible with an actionable reason', () => {
  const result = evaluateExtraHoursDeferralEligibility(fixture({ paymentReviewRequired: true }));
  assert.equal(result.status, 'INELIGIBLE'); assert.equal(result.readyForConfirmation, false);
  assert.ok(codes(result).includes('PAYMENT_REVIEW_REQUIRED'));
});

test('service refuses absent identity or invalid IDs before queries', async () => {
  const service = createExtraHoursDeferralEligibilityService({ requests: { findOne() { assert.fail('Unexpected lookup'); } } });
  await assert.rejects(service.get({ requestId, studentId: undefined }), { status: 403 });
  await assert.rejects(service.get({ requestId: 'invalid', studentId }), { status: 400 });
});

test('repeated GETs leave requests and financial records unchanged', async t => {
  const request = fixture(), records = [];
  const before = structuredClone(request);
  const app = await http(t, { request, records });
  assert.deepEqual((await app.send()).body, (await app.send()).body);
  assert.deepEqual(request, before);
  assert.deepEqual(records, []);
});

test('concurrent readiness requests neither post a charge nor authorize hours', async t => {
  const request = fixture(), records = [];
  const app = await http(t, { request, records });
  const results = await Promise.all([app.send(), app.send()]);
  assert.ok(results.every(result => result.body.data.readyForConfirmation === false));
  assert.equal(request.settlementStatus, 'PAYMENT_PENDING');
  assert.deepEqual(records, []);
});

test('stored EGP is exposed as exact integer piasters; invalid precision is rejected', () => {
  assert.equal(evaluateExtraHoursDeferralEligibility(fixture({ approvedTotalCost: 800.01 })).approvedAmountPiasters, 80001);
  for (const approvedTotalCost of [600.001, Number.MAX_SAFE_INTEGER, Infinity, -1]) {
    const result = evaluateExtraHoursDeferralEligibility(fixture({ approvedTotalCost }));
    assert.equal(result.approvedAmountPiasters, null); assert.equal(result.status, 'INELIGIBLE');
  }
});

test('no confirmation or other mutation endpoints exist', async t => {
  const app = await http(t);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await app.send({ method, body: { confirm: true } })).status, 404);
  }
  assert.equal(app.lookups.length, 0);
  assert.equal(app.financialLookups.length, 0);
});

test('eligibility service has only expected read dependencies and operations', async () => {
  const source = await readFile(new URL('../src/services/extraHoursDeferralEligibilityService.js', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/^import .* from '(.*)';/gm)].map(match => match[1]), [
    '../models/ExtraHoursRequest.js', '../models/ExtraHoursFinancialRecord.js',
    '../validation/extraHoursDeferralSchema.js', './extraHoursDeferralEligibilityPolicy.js', './installmentBillingService.js',
  ]);
  assert.doesNotMatch(source, /findOneAndUpdate|\.save\(|\.create\(|\.update|wallet|gateway/i);
});
