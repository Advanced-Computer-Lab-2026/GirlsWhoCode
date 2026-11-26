import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import mongoose from 'mongoose';
import { createExtraHoursWalletPaymentService, walletPaymentStore } from '../src/services/extraHoursWalletPaymentService.js';
import { createExtraHoursWalletPaymentRouter } from '../src/routes/extraHoursWalletPaymentRoutes.js';
import { extraHoursWalletPaymentSchema } from '../src/validation/extraHoursWalletPaymentSchema.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';
import { amountPiasters } from '../src/services/extraHoursPolicy.js';

const requestId = '1'.repeat(24), studentId = '2'.repeat(24), userId = '3'.repeat(24), walletId = '4'.repeat(24);
const at = new Date('2026-11-08T10:00:00Z');
const actor = { id: userId, studentId, studentType: 'ADVISING', actor: 'advising_student' };
const input = { requestId, actor };
const request = () => ({ _id: requestId, studentId, academicTermId: '6'.repeat(24), updatedAt: at,
  requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', approvedTotalCost: 600.25,
  paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: at, settlementStatus: 'PAYMENT_PENDING',
  settlementOption: null, requestedHours: 1, requestedCourses: [{ courseId: 'course', requestedHours: 1 }], statusHistory: [] });

test.beforeEach(() => {
  mock.method(mongoose, 'connect', () => assert.fail('Database connections forbidden'));
  mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('Database connections forbidden'));
  mock.method(mongoose, 'startSession', () => assert.fail('Live sessions forbidden'));
  for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'bulkWrite']) {
    mock.method(mongoose.Collection.prototype, method, () => assert.fail('Live writes forbidden'));
  }
});
test.afterEach(() => mock.restoreAll());

// A serialized, snapshot/rollback fixture exercises service behavior only.
// It is NOT a MongoDB concurrency or replica-set integration test.
function fixture({ overrides = {}, balance = 1000.50, records = [], gatewayAttempt = null, failure, claim = true, debit = true, missingWallet = false } = {}) {
  let state = { request: { ...request(), ...overrides }, wallet: { _id: walletId, studentId, balance }, records };
  let tail = Promise.resolve();
  const calls = [];
  const runTransaction = work => {
    const operation = tail.then(async () => {
      const draft = structuredClone(state);
      const result = await work({
        async request(id, owner) { calls.push('read'); return draft.request._id === id && draft.request.studentId === owner ? draft.request : null; },
        async conflictingRecord() { return draft.records.find(r => ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'].includes(r.recordType) && ['PENDING', 'SUCCEEDED'].includes(r.status)); },
        async gatewayAttempt() { return gatewayAttempt; },
        async wallet() { return missingWallet ? null : draft.wallet; },
        async settle(_request, owner, user, paidAt) {
          calls.push('settle');
          assert.equal(owner, studentId); assert.equal(user, userId); assert.deepEqual(paidAt, at);
          if (!claim) return false;
          Object.assign(draft.request, { settlementStatus: 'PAID', settlementOption: 'WALLET' });
          draft.request.statusHistory.push({ value: 'PAID' });
          if (failure === 'settle') throw new Error('injected settle failure');
          return true;
        },
        async debit(_wallet, owner, next) {
          calls.push('debit'); assert.equal(owner, studentId);
          if (!debit) return false;
          draft.wallet.balance = next;
          if (failure === 'debit') throw new Error('injected debit failure');
          return true;
        },
        async record(record) {
          calls.push('record'); draft.records.push(record);
          if (failure === 'record') throw new Error('injected record failure');
        },
      });
      if (failure === 'commit') throw new Error('injected commit failure');
      state = draft;
      return result;
    });
    tail = operation.catch(() => {});
    return operation;
  };
  return { service: createExtraHoursWalletPaymentService({ runTransaction, now: () => at, reference: () => 'WALLET-test-reference' }),
    state: () => structuredClone(state), calls };
}

test('wallet payment uses server EGP cost, exact piasters, correct ledger and settled authorization', async () => {
  const app = fixture();
  const result = await app.service.pay({ ...input, amount: 1, amountPiasters: 1 });
  assert.deepEqual(result, { requestId, settlementStatus: 'paid', paymentMethod: 'wallet',
    amountPiasters: 60025, balanceAfterPiasters: 40025, currency: 'EGP',
    transactionReference: 'WALLET-test-reference', paidAt: at.toISOString() });
  const state = app.state();
  assert.equal(state.wallet.balance, 400.25);
  assert.equal(state.request.settlementStatus, 'PAID');
  assert.equal(state.request.settlementOption, 'WALLET');
  assert.deepEqual(state.records, [{ studentId, extraHoursRequestId: requestId, walletId,
    recordType: 'PAYMENT_ATTEMPT', status: 'SUCCEEDED', settlementOption: 'WALLET',
    amount: 600.25, balanceAfter: 400.25, transactionReference: 'WALLET-test-reference', occurredAt: at, createdAt: at }]);
  await new ExtraHoursFinancialRecord(state.records[0]).validate();
  assert.equal(selectExtraHoursAuthorization({ requests: [state.request], courseId: 'course', courseCreditHours: 1,
    selectedHours: 25, standardAllowedHours: 24 }).requestId, requestId);
});

for (const balance of [600.25, 600.26]) test(`exact/near-exact sufficient EGP balance ${balance}`, async () => {
  const app = fixture({ balance });
  const result = await app.service.pay(input);
  assert.equal(result.balanceAfterPiasters, balance === 600.25 ? 0 : 1);
});

test('unrepresentable EGP remainder is rejected before request claim or debit', async () => {
  const balance = 90071992547399.94;
  const remainder = amountPiasters(balance) - 1;
  assert.notEqual(amountPiasters(remainder / 100), remainder, 'Reproduce EGP Number precision loss');
  const app = fixture({ balance, overrides: { approvedTotalCost: 0.01 } }), before = app.state();
  await assert.rejects(app.service.pay(input), { status: 409, code: 'PAYMENT_PRECISION_UNSUPPORTED' });
  assert.deepEqual(app.state(), before);
  assert.deepEqual(app.calls, ['read']);
});

test('large exactly representable balances preserve piasters in wallet and ledger', async () => {
  const app = fixture({ balance: 90071992547399.94, overrides: { approvedTotalCost: 0.02 } });
  const result = await app.service.pay(input), state = app.state();
  assert.equal(result.amountPiasters, 2);
  assert.equal(amountPiasters(state.wallet.balance), result.balanceAfterPiasters);
  assert.equal(amountPiasters(state.records[0].balanceAfter), result.balanceAfterPiasters);
  assert.equal(amountPiasters(state.records[0].amount), 2);
});

for (const balance of [0, 600.24, null]) test(`insufficient balance ${balance} makes no changes`, async () => {
  const app = fixture({ balance }), before = app.state();
  await assert.rejects(app.service.pay(input), { code: 'INSUFFICIENT_WALLET_BALANCE' });
  assert.deepEqual(app.state(), before);
  assert.deepEqual(app.calls, ['read']);
});

test('missing wallet cannot pay or create financial records', async () => {
  const app = fixture({ missingWallet: true }), before = app.state();
  await assert.rejects(app.service.pay(input), { code: 'INSUFFICIENT_WALLET_BALANCE' });
  assert.deepEqual(app.state(), before);
});
for (const balance of [-1, Infinity, NaN, '1000', 1000.501]) test(`invalid stored wallet balance ${balance} fails closed`, async () => {
  const app = fixture({ balance }), before = app.state();
  await assert.rejects(app.service.pay(input), { code: 'INVALID_STORED_AMOUNT' });
  assert.deepEqual(app.state(), before);
});

const invalid = [
  [{ studentId: '5'.repeat(24) }, 'REQUEST_NOT_FOUND'],
  ...['PENDING', 'REJECTED'].map(coordinatorDecision => [{ coordinatorDecision }, 'REQUEST_NOT_APPROVED']),
  ...['WITHDRAWN', 'CANCELLED'].map(requestStatus => [{ requestStatus }, 'REQUEST_NOT_APPROVED']),
  ...['PAY_LATER', null].map(paymentChoice => [{ paymentChoice }, 'CONFIRMED_PAY_NOW_REQUIRED']),
  ...[null, new Date('invalid')].map(paymentChoiceConfirmedAt => [{ paymentChoiceConfirmedAt }, 'CONFIRMED_PAY_NOW_REQUIRED']),
  ...['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'DEFERRED_TO_NEXT_INSTALLMENT'].map(settlementStatus => [{ settlementStatus }, 'PAYMENT_STATE_CONFLICT']),
  [{ settlementOption: 'PAYMENT_GATEWAY' }, 'PAYMENT_STATE_CONFLICT'],
  ...[0, null].map(approvedTotalCost => [{ approvedTotalCost }, 'INVALID_APPROVED_COST']),
  ...[-1, Infinity, NaN, '600', 600.251, Number.MAX_SAFE_INTEGER].map(approvedTotalCost => [{ approvedTotalCost }, 'INVALID_STORED_AMOUNT']),
];
for (const [i, [overrides, code]] of invalid.entries()) test(`invalid request ${i} rejects ${code}`, async () => {
  const app = fixture({ overrides }), before = app.state();
  await assert.rejects(app.service.pay(input), { code });
  assert.deepEqual(app.state(), before);
  assert.deepEqual(app.calls, ['read']);
});

test('invalid service actor and request ID reject before starting transaction', async () => {
  const service = createExtraHoursWalletPaymentService({ runTransaction() { assert.fail('Unexpected transaction'); } });
  for (const bad of [undefined, { ...actor, studentType: 'NORMAL' }, { ...actor, actor: 'advisor' }, { ...actor, studentId: undefined }]) {
    await assert.rejects(service.pay({ requestId, actor: bad }), { status: 403 });
  }
  await assert.rejects(service.pay({ ...input, requestId: 'invalid' }), { status: 400 });
});

for (const recordType of ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE']) for (const status of ['PENDING', 'SUCCEEDED']) {
  test(`conflicting ${recordType}/${status} prevents payment`, async () => {
    const app = fixture({ records: [{ recordType, status }] }), before = app.state();
    await assert.rejects(app.service.pay(input), { code: 'PAYMENT_STATE_CONFLICT' });
    assert.deepEqual(app.state(), before);
  });
}
for (const status of ['CREATING', 'PENDING', 'UNKNOWN', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED']) {
  test(`gateway ${status} blocks wallet even when its reservation marker and ledger are missing`, async () => {
    const app = fixture({ gatewayAttempt: { requestId, studentId, provider: 'STRIPE', status } }), before = app.state();
    await assert.rejects(app.service.pay(input), { status: 409, code: 'PAYMENT_STATE_CONFLICT' });
    assert.deepEqual(app.state(), before); assert.deepEqual(app.calls, ['read']);
  });
}

test('previous failed attempt does not establish payment success', async () => {
  const app = fixture({ records: [{ recordType: 'PAYMENT_ATTEMPT', status: 'FAILED' }] });
  await app.service.pay(input);
  assert.equal(app.state().records.filter(r => r.status === 'SUCCEEDED').length, 1);
});
test('duplicate submission returns conflict without a second debit or success record', async () => {
  const app = fixture(); await app.service.pay(input);
  const before = app.state();
  await assert.rejects(app.service.pay(input), { code: 'PAYMENT_STATE_CONFLICT' });
  assert.deepEqual(app.state(), before);
});
test('competing submissions in serialized fixture yield one success and one conflict', async () => {
  const app = fixture();
  const results = await Promise.allSettled([app.service.pay(input), app.service.pay(input)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.find(r => r.status === 'rejected').reason.code, 'PAYMENT_STATE_CONFLICT');
  assert.equal(app.state().records.length, 1); assert.equal(app.state().wallet.balance, 400.25);
});
for (const failure of ['settle', 'debit', 'record', 'commit']) test(`fixture rolls back injected ${failure} failure`, async () => {
  const app = fixture({ failure }), before = app.state();
  await assert.rejects(app.service.pay(input), new RegExp(`injected ${failure} failure`));
  assert.deepEqual(app.state(), before);
});
for (const settings of [{ claim: false }, { debit: false }]) test(`conditional write conflict rolls back ${JSON.stringify(settings)}`, async () => {
  const app = fixture(settings), before = app.state();
  await assert.rejects(app.service.pay(input), { code: settings.claim === false ? 'PAYMENT_STATE_CONFLICT' : 'WALLET_CHANGED' });
  assert.deepEqual(app.state(), before);
});

test('production adapter uses ownership/CAS filters and same session for every operation', async () => {
  const session = {}, reads = [], writes = [], creations = [];
  const model = name => ({
    findOne(filter) { reads.push([name, filter]); return { session(s) { assert.equal(s, session); return { lean: async () => ({}) }; } }; },
    async updateOne(filter, update, options) { writes.push([name, filter, update]); assert.equal(options.session, session); assert.equal(options.runValidators, true); return { modifiedCount: 1 }; },
    async create(items, options) { assert.equal(options.session, session); creations.push(items); return [{ ...items[0], _id: '7'.repeat(24) }]; },
  });
const store = walletPaymentStore(session, {
  notifyStudent: async event => assert.equal(event.session, session),
  requests: model('request'),
  wallets: model('wallet'),
  records: model('record'),
  evidence: model('evidence'),
  gatewayAttempts: model('gateway')
});
  await store.request(requestId, studentId); await store.conflictingRecord(requestId, studentId); await store.wallet(studentId);
  assert.deepEqual(reads[0][1], { _id: requestId, studentId });
  assert.deepEqual(reads[1][1].status, { $in: ['PENDING', 'SUCCEEDED'] });
  await store.gatewayAttempt(requestId);
  assert.deepEqual(reads.at(-1), ['gateway', { requestId, $or: [
    { status: { $nin: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
    { provider: { $ne: 'STRIPE' } },
    { reconciliationRequired: true },
    { verifiedAt: null },
    { providerOrderId: null },
  ] }]);
  await store.settle(request(), studentId, userId, at);
  await store.debit({ _id: walletId, balance: 1000.50 }, studentId, 400.25, at);
  await store.record({ amount: 600.25, studentId, extraHoursRequestId: requestId, transactionReference: 'WALLET-test-reference', occurredAt: at }, request());
  assert.deepEqual(writes[0][1], { _id: requestId, studentId, updatedAt: at,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: at,
    approvedTotalCost: 600.25, settlementStatus: 'PAYMENT_PENDING', settlementOption: null });
  assert.deepEqual(writes[1][1], { _id: walletId, studentId, balance: 1000.50 });
  assert.deepEqual(writes[1][2].$set, { balance: 400.25, updatedAt: at });
  assert.equal(creations.length, 2); assert.equal(creations[0][0].currency, 'EGP'); assert.equal(creations[1][0].amountPiasters, 60025); assert.equal(creations[1][0].recordId, '7'.repeat(24));
});

test('default runner uses a transaction with snapshot/majority and ends session on failure', async () => {
  let ended = 0;
  mock.method(mongoose, 'startSession', async () => ({
    async withTransaction(work, options) {
      assert.deepEqual(options, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
      return work();
    },
    async endSession() { ended++; },
  }));
  mock.method(ExtraHoursRequest, 'findOne', () => ({ session: () => ({ lean: async () => null }) }));
  await assert.rejects(createExtraHoursWalletPaymentService().pay(input), { code: 'REQUEST_NOT_FOUND' });
  assert.equal(ended, 1);
});

test('real Mongoose casting preserves wallet/request filters, history and ledger on one mocked session', async () => {
  class TestSession {}
  const session = new TestSession(), seen = [];
  const checkSession = options => assert.equal(options.session, session);
  mock.method(ExtraHoursRequest.collection, 'findOne', async (filter, options) => {
    checkSession(options); assert.equal(String(filter.studentId), studentId);
    return { ...request(), _id: new mongoose.Types.ObjectId(requestId) };
  });
  mock.method(StudentWallet.collection, 'findOne', async (filter, options) => {
    checkSession(options); assert.equal(String(filter.studentId), studentId);
    return { _id: new mongoose.Types.ObjectId(walletId), studentId, balance: 1000.50 };
  });
  mock.method(ExtraHoursFinancialRecord.collection, 'findOne', async (_filter, options) => { checkSession(options); return null; });
  mock.method(ExtraHoursGatewayAttempt.collection, 'findOne', async (filter, options) => { checkSession(options); assert.equal(String(filter.requestId), requestId); return null; });
  mock.method(ExtraHoursRequest.collection, 'updateOne', async (filter, update, options) => {
    checkSession(options); seen.push('request');
    assert.equal(String(filter._id), requestId); assert.equal(String(filter.studentId), studentId);
    assert.equal(filter.approvedTotalCost, 600.25); assert.deepEqual(filter.updatedAt, at);
    assert.equal(filter.settlementStatus, 'PAYMENT_PENDING'); assert.equal(filter.settlementOption, null);
    assert.equal(update.$set.settlementStatus, 'PAID'); assert.equal(update.$set.settlementOption, 'WALLET');
    assert.equal(String(update.$push.statusHistory.changedByUserId), userId);
    return { modifiedCount: 1 };
  });
  mock.method(StudentWallet.collection, 'updateOne', async (filter, update, options) => {
    checkSession(options); seen.push('wallet');
    assert.equal(String(filter._id), walletId); assert.equal(String(filter.studentId), studentId);
    assert.equal(filter.balance, 1000.50); assert.equal(update.$set.balance, 400.25);
    return { modifiedCount: 1 };
  });
  mock.method(ExtraHoursFinancialRecord.collection, 'insertOne', async (record, options) => {
    checkSession(options); seen.push('ledger');
    assert.equal(String(record.studentId), studentId); assert.equal(String(record.extraHoursRequestId), requestId);
    assert.equal(String(record.walletId), walletId); assert.equal(record.amount, 600.25);
    assert.equal(record.balanceAfter, 400.25); assert.equal(record.status, 'SUCCEEDED');
    return { acknowledged: true, insertedId: record._id };
  });
  mock.method(ExtraHoursPaymentEvidence.collection, 'insertOne', async (proof, options) => { checkSession(options); seen.push('evidence'); assert.equal(proof.amountPiasters, 60025); assert.equal(proof.currency, 'EGP'); return { acknowledged: true, insertedId: proof._id }; });
  const service = createExtraHoursWalletPaymentService({ runTransaction: work => work(walletPaymentStore(session, { notifyStudent: async event => assert.equal(event.session, session) })), now: () => at });
  const result = await service.pay(input);
  assert.match(result.transactionReference, /^WALLET-[a-f\d-]+$/);
  assert.deepEqual(seen, ['request', 'wallet', 'ledger', 'evidence']);
});

async function http(t, options = {}) {
  let calls = 0;
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: userId,
    role: options.role || 'STUDENT', accountStatus: options.inactive ? 'INACTIVE' : 'ACTIVE', advisorMembership: { isActive: true } }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId, studentType: options.studentType || 'ADVISING' }) }) }));
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = options.anonymous ? {} : { userId, csrfToken: 'token' }; next(); });
  app.use('/api/extra-hours-payments', createExtraHoursWalletPaymentRouter({ service: { async pay(args) {
    calls++; assert.equal(args.actor.studentId, studentId); assert.equal(args.actor.id, userId);
    if (options.realFixture) return options.realFixture.service.pay(args);
    return { settlementStatus: 'paid' };
  } } }));
  app.use((error, _req, res, next) => { void next; res.status(error.status || 500).json({ error: { code: error.code } }); });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { calls: () => calls, async send({ id = requestId, body = {}, query = '', csrf = true } = {}) {
    return fetch(`http://127.0.0.1:${server.address().port}/api/extra-hours-payments/${id}/wallet-payment${query}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(csrf ? { Origin: 'http://localhost:5173', 'X-CSRF-Token': 'token' } : {}) },
      body: JSON.stringify(body),
    });
  } };
}
for (const options of [{ anonymous: true }, { inactive: true }, { role: 'ADVISOR' }, { role: 'COORDINATOR' }, { role: 'ADMINISTRATOR' }, { studentType: 'NORMAL' }]) {
  test(`router denies unauthorized actor ${JSON.stringify(options)}`, async t => {
    const app = await http(t, options);
    assert.equal((await app.send()).status, options.anonymous || options.inactive ? 401 : 403);
    assert.equal(app.calls(), 0);
  });
}
test('router rejects CSRF, forged values, malformed IDs and queries before service', async t => {
  const app = await http(t);
  assert.equal((await app.send({ csrf: false })).status, 403);
  for (const key of ['amount', 'amountPiasters', 'studentId', 'currency', 'status', 'settlementOption']) {
    assert.equal((await app.send({ body: { [key]: 1 } })).status, 400);
  }
  assert.equal((await app.send({ id: 'invalid' })).status, 400);
  assert.equal((await app.send({ query: '?amount=1' })).status, 400);
  assert.equal(app.calls(), 0);
});
test('router passes trusted identity to isolated service and reports generic 404 for wrong owner', async t => {
  const app = await http(t, { realFixture: fixture({ overrides: { studentId: '5'.repeat(24) } }) });
  assert.equal((await app.send()).status, 404);
});
test('router success response uses backend piaster amount and no-store', async t => {
  const app = await http(t, { realFixture: fixture() });
  const response = await app.send();
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).data.amountPiasters, 60025);
});
test('normal entry point mounts only the isolated runtime-gated execution router', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /extraHoursWalletPayment|wallet-payment/);
  assert.match(source, /createExtraHoursImmediatePaymentRouter/);
  assert.match(source, /req91Runtime \|\| req91Disabled\(\)/);
  assert.equal(extraHoursWalletPaymentSchema.safeParse({ params: { requestId }, query: {}, body: {} }).success, true);
});
