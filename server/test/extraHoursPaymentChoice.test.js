import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createExtraHoursPaymentChoiceService } from '../src/services/extraHoursPaymentChoiceService.js';
import { createExtraHoursPaymentChoiceRouter } from '../src/routes/extraHoursPaymentChoiceRoutes.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { Schedule } from '../src/models/Schedule.js';
import { Notification } from '../src/models/Notification.js';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';

const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24);
const confirmedAt = new Date('2026-11-07T10:00:00Z');
const args = { requestId, studentId, userId };
function fixture(overrides = {}) {
  return { _id: requestId, studentId, requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
    approvedTotalCost: 600, settlementStatus: 'AWAITING_PAYMENT_CHOICE', settlementOption: null,
    paymentChoice: null, paymentChoiceConfirmedAt: null, statusHistory: [], ...overrides };
}

// In-memory conditional-update fixture. Each lean() update matches and writes in
// one synchronous step, modeling MongoDB's single-document atomicity.
// MongoDB compares BSON dates by value, not JavaScript object identity.
function matchesValue(actual, expected) {
  if (actual instanceof Date || expected instanceof Date) {
    return actual instanceof Date && expected instanceof Date && actual.getTime() === expected.getTime();
  }
  return (actual ?? null) === expected;
}
function setup(initial = fixture(), { attempts = [], unresolvedRecord = false } = {}) {
  let record = structuredClone(initial);
  const writes = [], filters = [];
  const requests = {
    findOne(filter) { return { lean: async () => record && Object.entries(filter).every(([key, value]) => record[key] === value) ? structuredClone(record) : null }; },
    findOneAndUpdate(filter, update, options) {
      filters.push(filter);
      return { lean: async () => {
        if (!record || !Object.entries(filter).every(([key, value]) => matchesValue(record[key], value))) return null;
        assert.deepEqual(options, { returnDocument: 'after', runValidators: true });
        writes.push(update);
        Object.assign(record, update.$set);
        record.statusHistory.push(update.$push.statusHistory);
        return structuredClone(record);
      } };
    },
  };
  const financialRecords = { exists: async () => unresolvedRecord };
  const gatewayAttempts = { find: () => ({ lean: async () => attempts }) };
  const evidence = { exists: async () => false };
  return { service: createExtraHoursPaymentChoiceService({ requests, records: financialRecords, gatewayAttempts, evidence, now: () => confirmedAt }), writes, filters, record: () => record };
}

test.afterEach(() => mock.restoreAll());

for (const choice of ['PAY_NOW', 'PAY_LATER']) {
  test(`${choice}: explicit confirmation saves timing, timestamp and one history event only`, async () => {
    const app = setup();
    for (const model of [StudentWallet, ExtraHoursFinancialRecord, Schedule, Student, Notification]) {
      for (const method of ['create', 'updateOne', 'updateMany', 'findOneAndUpdate', 'insertMany', 'bulkWrite']) {
        mock.method(model, method, () => { assert.fail(`Unexpected ${model.modelName}.${method}`); });
      }
      mock.method(model.prototype, 'save', () => { assert.fail(`Unexpected ${model.modelName}.save`); });
    }
    assert.equal((await app.service.get(args)).settlementStatus, 'AWAITING_PAYMENT_CHOICE');
    assert.equal(app.writes.length, 0);
    const result = await app.service.confirm({ ...args, choice });
    assert.equal(result.paymentChoice, choice);
    assert.deepEqual(result.paymentChoiceConfirmedAt, confirmedAt);
    assert.equal(result.settlementStatus, 'PAYMENT_PENDING');
    assert.equal(app.record().settlementOption, null);
    assert.deepEqual(Object.keys(app.writes[0].$set).sort(), ['paymentChoice', 'paymentChoiceConfirmedAt', 'settlementStatus']);
    assert.deepEqual(app.record().statusHistory, [{ eventType: 'PAYMENT_CHOICE_CONFIRMED', value: choice,
      changedByUserId: userId, changedAt: confirmedAt,
      note: 'Payment timing confirmed; no financial transaction or hours activation performed.' }]);
    assert.deepEqual(await app.service.confirm({ ...args, choice }), result);
    assert.equal(app.writes.length, 1);
    const reversed = choice === 'PAY_NOW' ? 'PAY_LATER' : 'PAY_NOW';
    assert.equal((await app.service.confirm({ ...args, choice: reversed })).paymentChoice, reversed);
    assert.equal(app.writes.length, 2);
  });
}

const invalid = [
  ...['PENDING', 'REJECTED'].map(coordinatorDecision => ({ coordinatorDecision })),
  ...['WITHDRAWN', 'CANCELLED', 'PENDING'].map(requestStatus => ({ requestStatus })),
  ...['NOT_STARTED', 'PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'FAILED', 'CANCELLED', 'REFUNDED', 'PAYMENT_PENDING'].map(settlementStatus => ({ settlementStatus })),
  ...[null, undefined, 0, -1, NaN, Infinity, '600'].map(approvedTotalCost => ({ approvedTotalCost })),
  { paymentChoice: 'PAY_NOW' }, { paymentChoiceConfirmedAt: confirmedAt },
];
for (const [index, overrides] of invalid.entries()) {
  test(`rejects ineligible fixture ${index}: ${JSON.stringify(overrides)}`, async () => {
    const app = setup(fixture(overrides));
    await assert.rejects(app.service.get(args), { status: 409 });
    await assert.rejects(app.service.confirm({ ...args, choice: 'PAY_NOW' }), { status: 409 });
    assert.equal(app.writes.length, 0);
  });
}

test('settled requests reject even a previously confirmed same choice', async () => {
  for (const settlementStatus of ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT', 'REFUNDED']) {
    const app = setup(fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt, settlementStatus }));
    await assert.rejects(app.service.confirm({ ...args, choice: 'PAY_NOW' }), { status: 409 });
  }
});

test('missing request and another student are unavailable on read and confirmation', async () => {
  for (const initial of [null, fixture({ studentId: '4'.repeat(24) })]) {
    const app = setup(initial);
    await assert.rejects(app.service.get(args), { status: 404 });
    await assert.rejects(app.service.confirm({ ...args, choice: 'PAY_NOW' }), { status: 404 });
    assert.equal(app.writes.length, 0);
  }
});

for (const choices of [['PAY_NOW', 'PAY_LATER'], ['PAY_NOW', 'PAY_NOW']]) {
  test(`concurrent confirmations ${choices.join('/')} write only once`, async () => {
    const app = setup();
    const results = await Promise.allSettled(choices.map(choice => app.service.confirm({ ...args, choice })));
    assert.equal(app.writes.length, 1);
    assert.equal(app.record().statusHistory.length, 1);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, choices[0] === choices[1] ? 2 : 1);
    for (const result of results) if (result.status === 'rejected') assert.equal(result.reason.status, 409);
    assert.deepEqual(app.filters[0], { _id: requestId, studentId, requestStatus: 'SUBMITTED',
      coordinatorDecision: 'APPROVED', approvedTotalCost: 600, settlementStatus: 'AWAITING_PAYMENT_CHOICE',
      paymentChoice: null, paymentChoiceConfirmedAt: null });
  });
}

test('approval, owner, amount or settlement changing between read and write cannot be overwritten', async () => {
  for (const change of [{ coordinatorDecision: 'REJECTED' }, { studentId: '4'.repeat(24) },
    { approvedTotalCost: 700 }, { settlementStatus: 'PAID' }, { requestStatus: 'WITHDRAWN' }]) {
    let reads = 0;
    const current = fixture();
    const service = createExtraHoursPaymentChoiceService({ requests: {
      findOne: filter => ({ lean: async () => {
        reads++;
        if (reads === 1) return structuredClone(current);
        return current.studentId === filter.studentId ? structuredClone(current) : null;
      } }),
      findOneAndUpdate: filter => ({ lean: async () => {
        Object.assign(current, change);
        assert.equal(Object.entries(filter).every(([key, value]) => current[key] === value), false);
        return null;
      } }),
    } });
    await assert.rejects(service.confirm({ ...args, choice: 'PAY_NOW' }), error => [404, 409].includes(error.status));
    assert.equal(current.paymentChoice, null);
  }
});

async function http(t, options = {}) {
  const { role = 'STUDENT', active = true, signedIn = true, initial } = options;
  const studentType = Object.hasOwn(options, 'studentType') ? options.studentType : 'ADVISING';
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: userId, role, accountStatus: active ? 'ACTIVE' : 'INACTIVE', advisorMembership: { isActive: true } }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({
    _id: studentId, ...(studentType === undefined ? {} : { studentType }),
  }) }) }));
  const fixtureApp = setup(initial);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.session = signedIn ? { userId, csrfToken: 'fixture-token' } : {}; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursPaymentChoiceRouter({ service: fixtureApp.service }));
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { code: err.code } }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return {
    ...fixtureApp,
    async send({ method = 'GET', body, csrf = true, id = requestId } = {}) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours-payments/${id}/choice`, {
        method, headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${server.address().port}`,
          ...(csrf ? { 'X-CSRF-Token': 'fixture-token' } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') };
    },
  };
}

for (const choice of ['PAY_NOW', 'PAY_LATER']) test(`HTTP GET and ${choice} POST use real auth, validation and CSRF middleware`, async t => {
  const app = await http(t);
  assert.equal((await app.send()).status, 200);
  assert.equal((await app.send()).cache, 'no-store');
  assert.equal(app.writes.length, 0);
  assert.equal((await app.send({ method: 'POST', body: { choice } })).status, 200);
  assert.equal((await app.send({ method: 'POST', body: { choice } })).status, 200);
  assert.equal((await app.send({ method: 'POST', body: { choice: choice === 'PAY_NOW' ? 'PAY_LATER' : 'PAY_NOW' } })).status, 200);
  assert.equal(app.writes.length, 2);
});

for (const options of [{ signedIn: false }, { active: false }, { studentType: 'NORMAL' },
  { studentType: undefined }, { studentType: null }, { studentType: 'UNKNOWN' },
  { studentType: 'advising' }, { studentType: '' }, { studentType: 1 },
  { studentType: ['ADVISING'] }, { studentType: { type: 'ADVISING' } },
  { role: 'COORDINATOR' }, { role: 'ADVISOR' }, { role: 'ADMINISTRATOR' }]) {
  test(`HTTP rejects unauthorized identity ${JSON.stringify(options)}`, async t => {
    const app = await http(t, options);
    const expected = options.signedIn === false || options.active === false ? 401 : 403;
    for (const result of [await app.send(), await app.send({ method: 'POST', body: { choice: 'PAY_NOW' } })]) {
      assert.equal(result.status, expected);
      assert.equal(result.body.error.code, expected === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN');
    }
    assert.equal(app.writes.length, 0);
  });
}

test('HTTP rejects invalid IDs, missing/invalid choice, browser financial fields and absent CSRF', async t => {
  const app = await http(t);
  assert.equal((await app.send({ id: 'invalid' })).status, 400);
  for (const body of [{}, { choice: 'WALLET' }, { choice: 'pay_now' }, { choice: null },
    ...['studentId', 'approvedTotalCost', 'coordinatorDecision', 'settlementStatus', 'settlementOption'].map(key => ({ choice: 'PAY_NOW', [key]: 'untrusted' }))]) {
    assert.equal((await app.send({ method: 'POST', body })).status, 400);
  }
  assert.equal((await app.send({ method: 'POST', body: { choice: 'PAY_NOW' }, csrf: false })).status, 403);
  assert.equal(app.writes.length, 0);
});

test('new schema fields are optional and separate from method; payment choice checks gateway reservations', async () => {
  const request = new ExtraHoursRequest();
  assert.equal(request.paymentChoice, null);
  assert.equal(request.paymentChoiceConfirmedAt, null);
  assert.equal(request.settlementOption, null);
  const source = await readFile(new URL('../src/services/extraHoursPaymentChoiceService.js', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/^import .* from '(.*)';/gm)].map(match => match[1]), ['../models/ExtraHoursRequest.js', '../models/ExtraHoursGatewayAttempt.js', '../models/ExtraHoursFinancialRecord.js', '../models/ExtraHoursPaymentEvidence.js']);
});

test('real Mongoose query preserves conditional filter, casts history and persists optional choice fields', async () => {
  const record = fixture({ _id: new mongoose.Types.ObjectId(requestId), studentId: new mongoose.Types.ObjectId(studentId) });
  mock.method(ExtraHoursRequest.collection, 'findOne', async () => record);
  let updateCount = 0;
  mock.method(ExtraHoursRequest.collection, 'findOneAndUpdate', async (filter, update, options) => {
    updateCount++;
    assert.equal(String(filter._id), requestId);
    assert.equal(String(filter.studentId), studentId);
    assert.equal(filter.coordinatorDecision, 'APPROVED');
    assert.equal(filter.requestStatus, 'SUBMITTED');
    assert.equal(filter.approvedTotalCost, 600);
    assert.equal(filter.settlementStatus, 'AWAITING_PAYMENT_CHOICE');
    assert.equal(filter.paymentChoice, null);
    assert.equal(filter.paymentChoiceConfirmedAt, null);
    assert.equal(options.returnDocument, 'after');
    assert.equal(update.$set.paymentChoice, 'PAY_NOW');
    assert.deepEqual(update.$set.paymentChoiceConfirmedAt, confirmedAt);
    assert.equal(String(update.$push.statusHistory.changedByUserId), userId);
    assert.equal(update.$push.statusHistory.eventType, 'PAYMENT_CHOICE_CONFIRMED');
    assert.deepEqual(Object.keys(update).sort(), ['$push', '$set']);
    assert.deepEqual(Object.keys(update.$set).sort(), ['paymentChoice', 'paymentChoiceConfirmedAt', 'settlementStatus', 'updatedAt']);
    return { ...record, ...update.$set };
  });
  const service = createExtraHoursPaymentChoiceService({ now: () => confirmedAt });
  assert.equal((await service.confirm({ ...args, choice: 'PAY_NOW' })).paymentChoice, 'PAY_NOW');
  assert.equal(updateCount, 1);
});


test('student may change Pay Later to Pay Now before an installment is posted', async () => {
  const app = setup(fixture({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING' }));
  const next = await app.service.confirm({ ...args, choice: 'PAY_NOW' });
  assert.equal(next.paymentChoice, 'PAY_NOW');
  assert.equal(next.settlementStatus, 'PAYMENT_PENDING');
  assert.equal(app.writes.length, 1);
});

test('active or unknown Stripe attempt forbids switching to Pay Later', async () => {
  const original = fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' });
  for (const status of ['CREATING', 'PENDING', 'UNKNOWN', 'SUCCEEDED']) {
    const app = setup(original, { attempts: [{ status, provider: 'STRIPE', providerOrderId: 'cs_test_old', verifiedAt: confirmedAt }] });
    await assert.rejects(app.service.confirm({ ...args, choice: 'PAY_LATER' }), { code: 'PAYMENT_RECONCILIATION_REQUIRED' });
    assert.equal(app.writes.length, 0);
  }
});

test('verified unpaid expired Stripe attempt permits Pay Later and releases old method reservation', async () => {
  const original = fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' });
  const verified = { status: 'EXPIRED', provider: 'STRIPE', providerOrderId: 'cs_test_old',
    verifiedAt: confirmedAt, reconciliationRequired: false };
  const app = setup(original, { attempts: [verified] });
  const updated = await app.service.confirm({ ...args, choice: 'PAY_LATER' });
  assert.equal(updated.paymentChoice, 'PAY_LATER');
  assert.equal(app.record().settlementOption, null);
  assert.equal(app.writes.length, 1);
});

test('reselecting Pay Now releases only a closed, verified failed checkout', async () => {
  const original = fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' });
  const app = setup(original, { attempts: [{ status: 'CANCELLED', provider: 'STRIPE', providerOrderId: 'cs_test_old',
    verifiedAt: confirmedAt, reconciliationRequired: false }] });
  await app.service.confirm({ ...args, choice: 'PAY_NOW' });
  assert.equal(app.record().settlementOption, null);
});

test('financial reservation or unverified terminal Stripe attempt prevents switching', async () => {
  const original = fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' });
  const a = setup(original, { unresolvedRecord: true });
  await assert.rejects(a.service.confirm({ ...args, choice: 'PAY_LATER' }), { code: 'PAYMENT_RECONCILIATION_REQUIRED' });
  const b = setup(original, { attempts: [{ status: 'EXPIRED', provider: 'STRIPE', providerOrderId: 'cs_test_old' }] });
  await assert.rejects(b.service.confirm({ ...args, choice: 'PAY_LATER' }), { code: 'PAYMENT_RECONCILIATION_REQUIRED' });
});


test('same-choice confirmation cannot report a gateway reservation released after a failed CAS', async () => {
  const original = fixture({ paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: confirmedAt,
    settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY', updatedAt: confirmedAt });
  const service = createExtraHoursPaymentChoiceService({
    requests: {
      findOne: () => ({ lean: async () => structuredClone(original) }),
      findOneAndUpdate: () => ({ lean: async () => null }),
    },
    gatewayAttempts: { find: () => ({ lean: async () => [{ status: 'EXPIRED', provider: 'STRIPE',
      providerOrderId: 'cs_test_old', verifiedAt: confirmedAt, reconciliationRequired: false }] }) },
    records: { exists: async () => false }, evidence: { exists: async () => false },
    now: () => confirmedAt,
  });
  await assert.rejects(service.confirm({ ...args, choice: 'PAY_NOW' }), { code: 'CHOICE_CONFLICT' });
});
