import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import mongoose from 'mongoose';
import { createExtraHoursGatewayPaymentService, gatewayPaymentStore } from '../src/services/extraHoursGatewayPaymentService.js';
import { createExtraHoursWalletPaymentService } from '../src/services/extraHoursWalletPaymentService.js';
import { createExtraHoursGatewayPaymentRouter } from '../src/routes/extraHoursGatewayPaymentRoutes.js';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';

const id = n => String(n).repeat(24), requestId = id(1), studentId = id(2), attemptId = id(4);
const actor = { id: id(3), studentId, actor: 'advising_student', studentType: 'ADVISING' };
const input = { requestId, actor }, at = new Date('2026-11-08T10:00:00Z');
test.beforeEach(() => {
  mock.method(mongoose, 'connect', () => assert.fail('No database connections'));
  mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('No database connections'));
  mock.method(mongoose, 'startSession', () => assert.fail('No live sessions'));
  for (const method of ['insertOne', 'updateOne', 'insertMany', 'bulkWrite']) {
    mock.method(mongoose.Collection.prototype, method, () => assert.fail('No live writes'));
  }
});
test.afterEach(() => mock.restoreAll());

// Fake adapter ONLY in tests. Its evidence follows our proposed internal
// adapter contract, not an unspecified real provider's API or signature format.
function fixture({ overrides = {}, evidence = {}, initiateError = false, verifyError = false, failure = null,
  configured = true, walletWins = false } = {}) {
  let state = { request: { _id: requestId, studentId, updatedAt: at, approvedTotalCost: 600.25,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: at,
    settlementStatus: walletWins ? 'PAID' : 'PAYMENT_PENDING', settlementOption: walletWins ? 'WALLET' : null, ...overrides },
    records: [], history: [] };
  let tail = Promise.resolve(), starts = 0, verifies = 0;
  const runTransaction = work => {
    const result = tail.then(async () => {
      const draft = structuredClone(state);
      const store = {
        request: async (rid, owner) => String(draft.request._id) === String(rid) && draft.request.studentId === owner ? draft.request : null,
        operations: async () => draft.records.filter(r => ['PENDING', 'SUCCEEDED'].includes(r.status)),
        attempt: async (aid, owner) => draft.records.find(r => String(r._id) === String(aid) && r.studentId === owner),
        async reserve(request, record) {
          draft.request.settlementOption = 'PAYMENT_GATEWAY';
          draft.records.push(structuredClone(record));
          if (failure === 'reserve') throw new Error('injected reserve rollback');
          return true;
        },
        async bind(record, reference) { record.transactionReference = reference; return true; },
        async finish(request, record, proof) {
          request.settlementStatus = { SUCCEEDED: 'PAID', FAILED: 'FAILED', CANCELLED: 'CANCELLED' }[proof.status];
          draft.history.push(request.settlementStatus);
          if (failure === 'finish') throw new Error('injected finish rollback');
          if (failure === 'finishCas') return false;
          record.status = proof.status; record.transactionReference = proof.providerReference;
          return true;
        },
        // Wallet service uses the same fixture/state and sees the gateway reservation.
        conflictingRecord: async () => draft.records.find(r => ['PENDING', 'SUCCEEDED'].includes(r.status)),
        wallet: async () => assert.fail('Reserved gateway request must not reach wallet'),
      };
      const value = await work(store);
      state = draft;
      return value;
    });
    tail = result.catch(() => {});
    return result;
  };
  const adapter = { sandbox: true,
    async initiate(context) {
      starts++;
      assert.equal(context.idempotencyKey, attemptId); assert.equal(context.amountPiasters, 60025);
      assert.equal(context.currency, 'EGP');
      if (initiateError) throw new Error('provider timeout');
      return { providerReference: 'sandbox-test-reference' };
    },
    async verify(context) {
      verifies++;
      assert.equal(context.idempotencyKey, attemptId);
      if (verifyError) throw new Error('verification timeout');
      return evidence === null ? null : { verified: true, attemptId, providerReference: 'sandbox-test-reference',
        amountPiasters: 60025, currency: 'EGP', status: 'SUCCEEDED', ...evidence };
    },
  };
  const service = createExtraHoursGatewayPaymentService({ adapter: configured ? adapter : null,
    runTransaction, newId: () => attemptId, now: () => at });
  return { service, state: () => structuredClone(state), calls: () => ({ starts, verifies }),
    wallet: createExtraHoursWalletPaymentService({ runTransaction }),
    reconcile: () => service.reconcile({ attemptId, actor }),
    corrupt(fn) { fn(state); } };
}

test('no configured adapter fails closed before persistence', async () => {
  const app = fixture({ configured: false }), before = app.state();
  await assert.rejects(app.service.initiate(input), { status: 503, code: 'GATEWAY_UNAVAILABLE' });
  assert.deepEqual(app.state(), before);
});
test('initiation reserves one durable PENDING record with approved EGP amount; verification alone settles', async () => {
  const app = fixture();
  const started = await app.service.initiate({ ...input, amountPiasters: 1 });
  assert.equal(started.amountPiasters, 60025); assert.equal(started.status, 'pending');
  assert.equal(app.state().request.settlementStatus, 'PAYMENT_PENDING');
  assert.equal(app.state().request.settlementOption, 'PAYMENT_GATEWAY');
  assert.equal(app.state().records[0].amount, 600.25);
  await new ExtraHoursFinancialRecord(app.state().records[0]).validate();
  const paid = await app.reconcile();
  assert.equal(paid.status, 'succeeded'); assert.equal(app.state().request.settlementStatus, 'PAID');
  assert.equal(app.state().records[0].status, 'SUCCEEDED'); assert.deepEqual(app.state().history, ['PAID']);
});
test('duplicate initiation reuses attempt and provider reference', async () => {
  const app = fixture();
  assert.deepEqual(await app.service.initiate(input), await app.service.initiate(input));
  assert.equal(app.state().records.length, 1); assert.equal(app.calls().starts, 1);
});
test('concurrent initiation uses the same durable idempotency key and single record', async () => {
  const app = fixture();
  const results = await Promise.all([app.service.initiate(input), app.service.initiate(input)]);
  assert.equal(results[0].attemptId, results[1].attemptId); assert.equal(app.state().records.length, 1);
});
for (const actorOverride of [null, { ...actor, actor: 'advisor' }, { ...actor, studentType: 'NORMAL' }]) {
  test(`service rejects unauthorized actor ${JSON.stringify(actorOverride)}`, async () => {
    const app = fixture();
    await assert.rejects(app.service.initiate({ requestId, actor: actorOverride }), { status: 403 });
    assert.equal(app.calls().starts, 0);
  });
}
for (const overrides of [{ paymentChoice: 'PAY_LATER' }, { coordinatorDecision: 'PENDING' },
  { requestStatus: 'CANCELLED' }, { paymentChoiceConfirmedAt: null }, { approvedTotalCost: 0 },
  { approvedTotalCost: 600.251 }, { settlementOption: 'WALLET' }, { settlementStatus: 'PAID' }]) {
  test(`ineligible request ${JSON.stringify(overrides)} cannot initiate`, async () => {
    const app = fixture({ overrides }), before = app.state();
    await assert.rejects(app.service.initiate(input), { status: 409 });
    assert.deepEqual(app.state(), before); assert.equal(app.calls().starts, 0);
  });
}
test('cross-student initiation and reconciliation return generic 404 without provider calls', async () => {
  const app = fixture(); await app.service.initiate(input);
  const other = { ...actor, studentId: id(5) };
  await assert.rejects(app.service.initiate({ requestId, actor: other }), { status: 404 });
  await assert.rejects(app.service.reconcile({ attemptId, actor: other }), { status: 404 });
  assert.equal(app.calls().verifies, 0);
});
for (const evidence of [null, { verified: false }, { attemptId: id(5) }, { providerReference: 'other-reference' },
  { amountPiasters: 1 }, { amountPiasters: '60025' }, { currency: 'USD' }, { status: 'SUCCESS' }, { providerReference: '' }]) {
  test(`invalid verification ${JSON.stringify(evidence)} never settles`, async () => {
    const app = fixture({ evidence }); await app.service.initiate(input);
    const before = app.state();
    await assert.rejects(app.reconcile(), { code: 'GATEWAY_EVIDENCE_INVALID' });
    assert.deepEqual(app.state(), before);
  });
}
for (const status of ['FAILED', 'CANCELLED', 'PENDING', 'UNKNOWN']) test(`verified ${status} does not mark paid`, async () => {
  const app = fixture({ evidence: { status } }); await app.service.initiate(input);
  await app.reconcile();
  const expected = ['PENDING', 'UNKNOWN'].includes(status) ? 'PAYMENT_PENDING' : status;
  assert.equal(app.state().request.settlementStatus, expected);
  assert.equal(app.state().records[0].status, expected === 'PAYMENT_PENDING' ? 'PENDING' : status);
});
test('initiation timeout retains attempt and reservation, then reconcile recovers by idempotency key', async () => {
  const app = fixture({ initiateError: true });
  const started = await app.service.initiate(input);
  assert.equal(started.reconciliationRequired, true); assert.equal(started.providerReference, null);
  assert.equal((await app.reconcile()).status, 'succeeded');
});
test('verification timeout remains pending', async () => {
  const app = fixture({ verifyError: true }); await app.service.initiate(input);
  assert.equal((await app.reconcile()).reconciliationRequired, true);
  assert.equal(app.state().request.settlementStatus, 'PAYMENT_PENDING');
});
test('duplicate notification-triggered reconciliations replay stored outcome without another verification/write', async () => {
  const app = fixture(); await app.service.initiate(input);
  const first = await app.reconcile(), before = app.state();
  assert.deepEqual(await app.reconcile(), first); assert.deepEqual(app.state(), before);
  assert.equal(app.calls().verifies, 1);
});
test('concurrent verification results settle once in serialized transaction fixture', async () => {
  const app = fixture(); await app.service.initiate(input);
  await Promise.all([app.reconcile(), app.reconcile()]);
  assert.deepEqual(app.state().history, ['PAID']); assert.equal(app.state().records.length, 1);
});
for (const failure of ['reserve', 'finish']) test(`fixture rolls back ${failure} database failure`, async () => {
  const app = fixture({ failure });
  if (failure === 'finish') await app.service.initiate(input);
  const before = app.state();
  await assert.rejects(failure === 'reserve' ? app.service.initiate(input) : app.reconcile(), /rollback/);
  assert.deepEqual(app.state(), before);
  if (failure === 'reserve') assert.equal(app.calls().starts, 0);
});
test('gateway reservation blocks wallet execution; wallet settlement blocks gateway', async () => {
  const app = fixture(); await app.service.initiate(input);
  await assert.rejects(app.wallet.pay(input), { code: 'PAYMENT_STATE_CONFLICT' });
  const walletPaid = fixture({ walletWins: true });
  await assert.rejects(walletPaid.service.initiate(input), { code: 'PAYMENT_STATE_CONFLICT' });
  assert.equal(walletPaid.calls().starts, 0);
});
test('changed approved amount or competing financial record blocks verified settlement', async () => {
  for (const corrupt of [s => { s.request.approvedTotalCost = 1; }, s => { s.records.push({ _id: id(6), status: 'SUCCEEDED' }); }]) {
    const app = fixture(); await app.service.initiate(input); app.corrupt(corrupt);
    await assert.rejects(app.reconcile(), { code: 'PAYMENT_STATE_CONFLICT' });
    assert.equal(app.state().request.settlementStatus, 'PAYMENT_PENDING');
  }
});
test('failed conditional ledger transition aborts request settlement', async () => {
  const app = fixture({ failure: 'finishCas' }); await app.service.initiate(input);
  const before = app.state();
  await assert.rejects(app.reconcile(), { code: 'PAYMENT_STATE_CONFLICT' });
  assert.deepEqual(app.state(), before);
});
test('existing wallet or deferred financial operation blocks gateway reservation', async () => {
  for (const method of ['WALLET', 'NEXT_UNIVERSITY_INSTALLMENT']) {
    const app = fixture();
    app.corrupt(s => s.records.push({ _id: id(6), status: 'PENDING', settlementOption: method }));
    await assert.rejects(app.service.initiate(input), { code: 'PAYMENT_STATE_CONFLICT' });
    assert.equal(app.calls().starts, 0);
  }
});

test('store uses one session, owner/version/state conditional updates and atomic pending record transition', async () => {
  const session = {}, writes = [];
  const query = result => ({ session(s) { assert.equal(s, session); return { lean: async () => result }; } });
  const model = { findOne: () => query(null), find: () => query([]),
    async updateOne(filter, update, options) { assert.equal(options.session, session); assert.equal(options.runValidators, true);
      writes.push({ filter, update }); return { modifiedCount: 1 }; },
    async create(records, options) { assert.equal(options.session, session); assert.equal(records[0].status, 'PENDING'); },
  };
  const store = gatewayPaymentStore(session, { requests: model, records: model });
  const request = { _id: requestId, studentId, updatedAt: at, paymentChoiceConfirmedAt: at, approvedTotalCost: 600.25 };
  const record = { _id: attemptId, studentId, status: 'PENDING', amount: 600.25 };
  await store.request(requestId, studentId); await store.operations(requestId, studentId); await store.attempt(attemptId, studentId);
  assert.equal(await store.reserve(request, record), true);
  assert.equal(writes[0].filter.settlementOption, null); assert.equal(writes[0].filter.studentId, studentId);
  await store.bind(record, 'ref');
  assert.equal(writes[1].filter.transactionReference, null);
  await store.finish({ ...request, settlementOption: 'PAYMENT_GATEWAY' }, record, { status: 'SUCCEEDED', providerReference: 'ref' }, actor.id, at);
  assert.equal(writes[2].filter.settlementOption, 'PAYMENT_GATEWAY'); assert.equal(writes[2].filter.updatedAt, at);
  assert.equal(writes[2].update.$set.settlementStatus, 'PAID');
  assert.equal(writes[3].filter.status, 'PENDING'); assert.equal(writes[3].update.$set.status, 'SUCCEEDED');
});

test('real Mongoose casting retains request reservation, attempt identity and atomic terminal transitions', async () => {
  class TestSession {}
  const session = new TestSession(), seen = [];
  const check = options => assert.equal(options.session, session);
  mock.method(ExtraHoursRequest.collection, 'updateOne', async (filter, update, options) => {
    check(options); seen.push('request');
    assert.equal(String(filter.studentId), studentId); assert.equal(String(filter._id), requestId);
    assert.equal(filter.approvedTotalCost, 600.25); assert.deepEqual(filter.updatedAt, at);
    assert.equal(filter.settlementStatus, 'PAYMENT_PENDING');
    if (update.$set.settlementStatus) assert.equal(update.$set.settlementStatus, 'PAID');
    else assert.equal(update.$set.settlementOption, 'PAYMENT_GATEWAY');
    return { modifiedCount: 1 };
  });
  mock.method(ExtraHoursFinancialRecord.collection, 'insertOne', async (record, options) => {
    check(options); seen.push('insert');
    assert.equal(String(record._id), attemptId); assert.equal(String(record.extraHoursRequestId), requestId);
    assert.equal(record.status, 'PENDING'); assert.equal(record.amount, 600.25);
    return { acknowledged: true, insertedId: record._id };
  });
  mock.method(ExtraHoursFinancialRecord.collection, 'updateOne', async (filter, update, options) => {
    check(options); seen.push('record');
    assert.equal(String(filter._id), attemptId); assert.equal(filter.status, 'PENDING');
    assert.equal(update.$set.transactionReference, 'sandbox-test-reference');
    return { modifiedCount: 1 };
  });
  const store = gatewayPaymentStore(session);
  const request = { _id: requestId, studentId, approvedTotalCost: 600.25, updatedAt: at, paymentChoiceConfirmedAt: at };
  const record = { _id: attemptId, studentId, extraHoursRequestId: requestId, recordType: 'PAYMENT_ATTEMPT',
    settlementOption: 'PAYMENT_GATEWAY', amount: 600.25, status: 'PENDING', createdAt: at, occurredAt: at };
  await store.reserve(request, record);
  await store.bind(record, 'sandbox-test-reference');
  await store.finish({ ...request, settlementOption: 'PAYMENT_GATEWAY' }, record,
    { status: 'SUCCEEDED', providerReference: 'sandbox-test-reference' }, actor.id, at);
  assert.deepEqual(seen, ['request', 'insert', 'record', 'request', 'record']);
});

test('execution routes are unmounted, no callback exists, no fake default adapter', async () => {
  const index = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(index, /extraHoursGatewayPayment|gateway-payment|gateway-attempts/);
  const app = fixture({ configured: false });
  await assert.rejects(app.reconcile(), { status: 503 });
});

test('router rejects unauthenticated, Normal Student, missing CSRF and browser-supplied proof', async t => {
  let anonymous = true, normal = false, calls = 0;
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: actor.id, role: 'STUDENT', accountStatus: 'ACTIVE' }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId, studentType: normal ? 'NORMAL' : 'ADVISING' }) }) }));
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = anonymous ? {} : { userId: actor.id, csrfToken: 'token' }; next(); });
  app.use('/test', createExtraHoursGatewayPaymentRouter({ service: {
    async initiate() { calls++; return {}; }, async reconcile() { calls++; return {}; },
  } }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const send = (path, body = {}, csrf = true) => fetch(`http://127.0.0.1:${server.address().port}/test/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(csrf ? { Origin: 'http://localhost:5173', 'X-CSRF-Token': 'token' } : {}) }, body: JSON.stringify(body),
  });
  assert.equal((await send(`${requestId}/gateway-payment`)).status, 401);
  anonymous = false; normal = true;
  assert.equal((await send(`${requestId}/gateway-payment`)).status, 403);
  normal = false;
  assert.equal((await send(`${requestId}/gateway-payment`, {}, false)).status, 403);
  for (const body of [{ amountPiasters: 1 }, { currency: 'EGP' }, { studentId }, { success: true }]) {
    assert.equal((await send(`${requestId}/gateway-payment`, body)).status, 400);
  }
  assert.equal((await send(`gateway-attempts/${attemptId}/reconcile`, { verified: true, status: 'SUCCEEDED' })).status, 400);
  assert.equal(calls, 0);
  assert.equal((await send(`${requestId}/gateway-payment`)).status, 200);
  assert.equal((await send(`gateway-attempts/${attemptId}/reconcile`)).status, 200);
  assert.equal(calls, 2);
});
