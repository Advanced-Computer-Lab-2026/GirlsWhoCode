import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import mongoose from 'mongoose';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { createExtraHoursPaymentEligibilityRouter } from '../src/routes/extraHoursPaymentEligibilityRoutes.js';
import { createExtraHoursPaymentEligibilityService } from '../src/services/extraHoursPaymentEligibilityService.js';
import { evaluateExtraHoursPaymentEligibility } from '../src/services/extraHoursPaymentEligibilityPolicy.js';

const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24);
const expectedContracts = ['PAYMENT_INFRASTRUCTURE_UNAVAILABLE', 'PAYMENT_LIFECYCLE_UNAVAILABLE', 'APPROVAL_SNAPSHOT_CONTRACT_UNCONFIRMED', 'APPROVED_CURRENCY_CONTRACT_UNCONFIRMED', 'ACTIVATION_CONTRACT_UNCONFIRMED'];
const codes = result => result.blockingReasons.map(item => item.code);
function fixture(overrides = {}) {
  return { _id: requestId, studentId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    approvedTotalCost: 600, paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date('2026-11-07T10:00:00Z'),
    settlementStatus: 'PAYMENT_PENDING', ...overrides };
}

let writes, connections;
test.beforeEach(() => {
  writes = 0;
  connections = 0;
  for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne',
    'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'deleteOne', 'deleteMany', 'bulkWrite']) {
    mock.method(mongoose.Collection.prototype, method, () => { writes++; assert.fail(`Unexpected database write: ${method}`); });
  }
  mock.method(mongoose, 'connect', () => { connections++; assert.fail('Database connections are forbidden in this suite'); });
  mock.method(mongoose.Connection.prototype, 'openUri', () => { connections++; assert.fail('Database connections are forbidden in this suite'); });
});
test.afterEach(() => {
  mock.restoreAll();
  assert.equal(writes, 0, 'No database writes');
  assert.equal(connections, 0, 'No database connections');
});

async function http(t, options = {}) {
  const { signedIn = true, active = true, role = 'STUDENT', request = fixture() } = options;
  const studentType = Object.hasOwn(options, 'studentType') ? options.studentType : 'ADVISING';
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({
    _id: userId, role, accountStatus: active ? 'ACTIVE' : 'INACTIVE', advisorMembership: { isActive: true },
  }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => options.noStudent ? null : ({
    _id: studentId, ...(studentType === undefined ? {} : { studentType }),
  }) }) }));
  const lookups = [], projections = [];
  const find = mock.method(ExtraHoursRequest, 'findOne', filter => {
    lookups.push(filter);
    return { select(projection) {
      projections.push(projection);
      return { lean: async () => request && request._id === filter._id && request.studentId === filter.studentId
        ? structuredClone(request) : null };
    } };
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = signedIn ? { userId } : {}; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursPaymentEligibilityRouter());
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.status || 500).json({ error: { code: error.code, message: error.message } });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return {
    lookups, projections, find,
    async send({ id = requestId, query = '', method = 'GET', body } = {}) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours-payments/${id}/payment-eligibility${query}`, {
        method, headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, cache: response.headers.get('cache-control'),
        body: response.headers.get('content-type')?.includes('application/json') ? await response.json() : null };
    },
  };
}

test('approved confirmed PAY_NOW is BLOCKED, never ready; response is allowlisted', async t => {
  const app = await http(t, { request: fixture({ responseNote: 'private staff note', requestedByUserId: userId,
    statusHistory: [{ secret: 'private history' }], requestedCourses: [{ private: true }] }) });
  const result = await app.send();
  assert.equal(result.status, 200);
  assert.equal(result.cache, 'no-store');
  assert.deepEqual(Object.keys(result.body), ['data']);
  assert.deepEqual(Object.keys(result.body.data).sort(), ['requestId', 'status', 'readyForSettlement', 'approvedAmount', 'currency', 'blockingReasons'].sort());
  assert.equal(result.body.data.status, 'BLOCKED');
  assert.equal(result.body.data.readyForSettlement, false);
  assert.equal(result.body.data.approvedAmount, 600);
  assert.equal(result.body.data.currency, null);
  assert.deepEqual(codes(result.body.data), expectedContracts);
  assert.deepEqual(app.lookups, [{ _id: requestId, studentId }]);
  assert.equal(app.projections[0], '_id requestStatus coordinatorDecision approvedTotalCost paymentChoice paymentChoiceConfirmedAt settlementStatus');
  assert.doesNotMatch(JSON.stringify(result.body), /private|requestedByUserId|statusHistory|requestedCourses|studentId/);
});

for (const options of [{ signedIn: false }, { active: false }, { role: 'NORMAL_STUDENT' },
  { role: 'ADVISOR' }, { role: 'COORDINATOR' }, { role: 'ADMINISTRATOR' },
  { studentType: 'NORMAL' }, { studentType: undefined }, { studentType: null },
  { studentType: 'UNKNOWN' }, { studentType: 'advising' }, { studentType: '' },
  { studentType: 1 }, { studentType: ['ADVISING'] }, { studentType: { type: 'ADVISING' } }, { noStudent: true }]) {
  test(`authorization rejects ${JSON.stringify(options)} before reading a request`, async t => {
    const app = await http(t, options);
    const result = await app.send();
    assert.equal(result.status, options.signedIn === false || options.active === false ? 401 : 403);
    assert.equal(app.find.mock.callCount(), 0);
    assert.equal(result.body.data, undefined);
  });
}

test('strict IDs and query validation reject before lookup', async t => {
  const app = await http(t);
  for (const id of ['invalid', '123', 'g'.repeat(24), '1'.repeat(23), '1'.repeat(25), '123456789012', '%20' + requestId, requestId + '%20']) {
    assert.equal((await app.send({ id })).status, 400);
  }
  for (const query of ['?studentId=' + studentId, '?approvedTotalCost=1', '?currency=EGP', '?readyForSettlement=true']) {
    assert.equal((await app.send({ query })).status, 400);
  }
  assert.equal(app.find.mock.callCount(), 0);
});

test('another student request and missing request return the same generic 404', async t => {
  const app = await http(t, { request: fixture({ studentId: '4'.repeat(24), responseNote: 'hidden' }) });
  const other = await app.send();
  const missing = await app.send({ id: '5'.repeat(24) });
  assert.equal(other.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(other.body, missing.body);
  assert.deepEqual(other.body, { error: { code: 'REQUEST_NOT_FOUND', message: 'Extra-hours request unavailable.' } });
});

const invalid = [
  ...['PENDING', 'REJECTED', null].map(coordinatorDecision => [{ coordinatorDecision }, 'COORDINATOR_APPROVAL_REQUIRED']),
  ...['CANCELLED', 'WITHDRAWN', 'PENDING', null].map(requestStatus => [{ requestStatus }, 'REQUEST_NOT_ACTIVE']),
  ...['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED'].map(settlementStatus => [{ settlementStatus }, 'SETTLEMENT_NOT_PENDING']),
  ...[null, undefined, 0, -1, NaN, Infinity, '600'].map(approvedTotalCost => [{ approvedTotalCost }, 'INVALID_APPROVED_AMOUNT']),
  ...['PAY_LATER', null, 'WALLET'].map(paymentChoice => [{ paymentChoice }, 'CONFIRMED_PAY_NOW_REQUIRED']),
  ...[null, undefined, new Date('invalid'), 'not-a-date', '2026-11-07T10:00:00Z'].map(paymentChoiceConfirmedAt => [{ paymentChoiceConfirmedAt }, 'CONFIRMED_PAY_NOW_REQUIRED']),
];
for (const [index, [overrides, expected]] of invalid.entries()) {
  test(`ineligible request ${index}: ${expected}`, async t => {
    const app = await http(t, { request: fixture(overrides) });
    const result = await app.send();
    assert.equal(result.status, 200);
    assert.equal(result.body.data.status, 'INELIGIBLE');
    assert.equal(result.body.data.readyForSettlement, false);
    assert.ok(codes(result.body.data).includes(expected));
    assert.equal(codes(result.body.data).some(code => expectedContracts.includes(code)), false);
    if (expected === 'INVALID_APPROVED_AMOUNT' || expected === 'COORDINATOR_APPROVAL_REQUIRED') assert.equal(result.body.data.approvedAmount, null);
  });
}

test('currency and immutability are never invented from unsupported request fields', () => {
  for (const overrides of [{}, { currency: 'EGP' }, { approvedCurrency: 'EGP' },
    { immutable: true, approvedSnapshot: { currency: 'EGP' }, activationAvailable: true }]) {
    const request = fixture(overrides);
    const before = structuredClone(request);
    const result = evaluateExtraHoursPaymentEligibility(request);
    assert.equal(result.currency, null);
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.readyForSettlement, false);
    assert.deepEqual(codes(result), expectedContracts);
    assert.deepEqual(request, before);
  }
});

test('pure policy retains valid fractional amount without choosing currency precision', () => {
  assert.equal(evaluateExtraHoursPaymentEligibility(fixture({ approvedTotalCost: 600.125 })).approvedAmount, 600.125);
});

test('service refuses missing identity and malformed ID without issuing a query', async () => {
  const service = createExtraHoursPaymentEligibilityService({ requests: { findOne() { assert.fail('Unexpected lookup'); } } });
  await assert.rejects(service.get({ requestId, studentId: undefined }), { status: 403 });
  await assert.rejects(service.get({ requestId: 'invalid', studentId }), { status: 400 });
});

test('router rejects mutation methods without writes', async t => {
  const app = await http(t);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await app.send({ method, body: { method: 'WALLET' } })).status, 404);
  }
  assert.equal(app.find.mock.callCount(), 0);
});

test('repeated reads do not change state or fields', async t => {
  const request = fixture();
  const before = structuredClone(request);
  const app = await http(t, { request });
  assert.deepEqual((await app.send()).body, (await app.send()).body);
  assert.deepEqual(request, before);
});

test('production mounts the read-only eligibility router; service imports no write services', async () => {
  const index = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /app\.use\('\/api\/extra-hours-payments', createExtraHoursPaymentEligibilityRouter\(\)\)/);
  const source = await readFile(new URL('../src/services/extraHoursPaymentEligibilityService.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /findOneAndUpdate|\.save\(|\.create\(|\.update|wallet|gateway|activationService/i);
});
