import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import express from 'express';
import { User } from '../src/models/User.js';
import { Student } from '../src/models/Student.js';
import { createExtraHoursDeferralConfirmationRouter } from '../src/routes/extraHoursDeferralConfirmationRoutes.js';
import { createExtraHoursDeferralService, deferralStore } from '../src/services/extraHoursDeferralService.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';
const requestId = '1'.repeat(24), studentId = '2'.repeat(24), at = new Date('2027-01-01T00:00:00Z');
const actor = { id: '3'.repeat(24), studentId, actor: 'advising_student', studentType: 'ADVISING' };
const input = { requestId, actor };
test.beforeEach(() => {
  mock.method(mongoose, 'connect', () => assert.fail('No connections'));
  mock.method(mongoose.Connection.prototype, 'openUri', () => assert.fail('No connections'));
  mock.method(mongoose, 'startSession', () => assert.fail('No real sessions'));
});
test.afterEach(() => mock.restoreAll());
// Synthetic billing fixture implements the proposed contract ONLY for tests.
// Serialized rollback is not proof of MongoDB isolation or real billing posting.
function fixture({ overrides = {}, missing = false, invalid = {}, failure, postingOverride = {} } = {}) {
  let state = { request: { _id: requestId, studentId, academicTermId: '4'.repeat(24), updatedAt: at,
    requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: at,
    approvedTotalCost: 600.25, settlementStatus: 'PAYMENT_PENDING', settlementOption: null,
    requestedHours: 1, requestedCourses: [{ courseId: 'course', requestedHours: 1 }], ...overrides }, records: [], postings: [] };
  let tail = Promise.resolve();
  const runTransaction = work => {
    const result = tail.then(async () => {
      const draft = structuredClone(state), session = { draft };
      const result = await work({ session,
        request: async (id, owner) => draft.request._id === id && draft.request.studentId === owner ? draft.request : null,
        operations: async () => draft.records,
        async claim() { draft.request.settlementStatus = 'DEFERRED_TO_NEXT_INSTALLMENT'; draft.request.settlementOption = 'NEXT_UNIVERSITY_INSTALLMENT'; return true; },
        async record(record) { if (failure === 'ledger') throw new Error('ledger failed'); draft.records.push(record); },
      });
      state = draft; return result;
    });
    tail = result.catch(() => {}); return result;
  };
  const billing = { transactional: true,
    async nextInstallment({ studentId: owner, session }) {
      assert.equal(owner, studentId); assert.ok(session.draft);
      return missing ? null : { studentId, reference: 'TEST-BILLING-INSTALLMENT', currency: 'EGP', dueAt: at, acceptsExtraHours: true, ...invalid };
    },
    async postExtraHours(args) {
      const posting = { ...args, reference: 'TEST-POSTING', outstanding: true, ...postingOverride };
      delete posting.session; args.session.draft.postings.push(posting);
      if (failure === 'posting') throw new Error('posting failed');
      return posting;
    },
  };
  return { service: createExtraHoursDeferralService({ billing, runTransaction, now: () => at }), state: () => structuredClone(state),
    conflict() { state.records.push({ status: 'PENDING', recordType: 'PAYMENT_ATTEMPT' }); } };
}
test('missing production billing fails before transaction or persistence', async () => {
  await assert.rejects(createExtraHoursDeferralService().confirm(input), { status: 503, code: 'BILLING_UNAVAILABLE' });
});
test('contract-based posting uses approved amount and records outstanding deferral before authorization', async () => {
  const app = fixture();
  const choose = request => selectExtraHoursAuthorization({ requests: [request], courseId: 'course', courseCreditHours: 1,
    selectedHours: 25, standardAllowedHours: 24 });
  assert.equal(choose(app.state().request), null);
  const result = await app.service.confirm({ ...input, amountPiasters: 1 });
  assert.equal(result.amountPiasters, 60025); assert.equal(result.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
  const state = app.state(); assert.equal(state.postings.length, 1); assert.equal(state.postings[0].amountPiasters, 60025);
  assert.equal(state.records[0].amount, 600.25); assert.equal(state.records[0].recordType, 'DEFERRED_CHARGE');
  assert.equal(state.records[0].currency, 'EGP');
  assert.equal(state.records[0].status, 'SUCCEEDED'); assert.equal(state.records[0].walletId, undefined);
  await new ExtraHoursFinancialRecord(state.records[0]).validate();
  assert.equal(choose(state.request).requestId, requestId);
});
for (const options of [{ missing: true }, { overrides: { studentId: '5'.repeat(24) } },
  { overrides: { paymentReviewRequired: true } },
  { overrides: { coordinatorDecision: 'PENDING' } }, { overrides: { paymentChoice: 'PAY_NOW' } },
  { overrides: { paymentChoiceConfirmedAt: null } }, { overrides: { approvedTotalCost: 600.125 } },
  { overrides: { settlementOption: 'WALLET' } }, { overrides: { settlementStatus: 'PAID' } },
  { invalid: { studentId: '5'.repeat(24) } }, { invalid: { currency: 'USD' } }, { invalid: { acceptsExtraHours: false } },
  { postingOverride: { amountPiasters: 1 } }, { postingOverride: { installmentReference: 'wrong' } },
  { postingOverride: { outstanding: false } }, { failure: 'posting' }, { failure: 'ledger' }]) {
  test(`invalid or failed deferral rolls back ${JSON.stringify(options)}`, async () => {
    const app = fixture(options), before = app.state();
    await assert.rejects(app.service.confirm(input)); assert.deepEqual(app.state(), before);
  });
}
test('incorrect actor cannot open a transaction', async () => {
  const service = createExtraHoursDeferralService({ runTransaction() { assert.fail('Unexpected transaction'); } });
  await assert.rejects(service.confirm({ requestId, actor: { ...actor, studentType: 'NORMAL' } }), { status: 403 });
});
test('repeat and concurrent submissions cannot post twice in serialized fixture', async () => {
  const app = fixture();
  const results = await Promise.allSettled([app.service.confirm(input), app.service.confirm(input)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  await assert.rejects(app.service.confirm(input), { code: 'SETTLEMENT_CONFLICT' });
  assert.equal(app.state().postings.length, 1); assert.equal(app.state().records.length, 1);
});
test('pending immediate financial operation prevents installment posting', async () => {
  const app = fixture(); app.conflict(); const before = app.state();
  await assert.rejects(app.service.confirm(input), { code: 'SETTLEMENT_CONFLICT' }); assert.deepEqual(app.state(), before);
});
test('store claims request with owner, version and payment guards on the same session', async () => {
  const session = {}, updates = [];
  const models = { async updateOne(filter, update, options) { assert.equal(options.session, session); updates.push({ filter, update }); return { modifiedCount: 1 }; },
    async create(records, options) { assert.equal(options.session, session); assert.equal(records[0].recordType, 'DEFERRED_CHARGE'); } };
  const store = deferralStore(session, { notifyStudent: async event => assert.equal(event.session, session), requests: models, records: models });
  await store.claim(fixture().state().request, actor.id, at); await store.record({ recordType: 'DEFERRED_CHARGE' });
  assert.equal(updates[0].filter.studentId, studentId); assert.equal(updates[0].filter.settlementOption, null);
  assert.equal(updates[0].filter.settlementStatus, 'PAYMENT_PENDING'); assert.equal(updates[0].filter.paymentChoice, 'PAY_LATER');
  assert.deepEqual(updates[0].filter.paymentReviewRequired, { $ne: true });
  assert.equal(updates[0].update.$set.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
});
test('deferral service has no wallet/gateway dependency', async () => {
  // Mounted-route activation/default-disabled behavior is exercised through the
  // real normal entry point in req92NormalAppReplicaSet.integration.test.js.
  const source = await readFile(new URL('../src/services/extraHoursDeferralService.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /StudentWallet|walletService|gateway|fetch\(|axios/);
});

test('confirmation router enforces session, actor, CSRF and strict empty command', async t => {
  let signedIn = false, normal = false, calls = 0;
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: actor.id, role: 'STUDENT', accountStatus: 'ACTIVE' }) }) }));
  mock.method(Student, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: studentId, studentType: normal ? 'NORMAL' : 'ADVISING' }) }) }));
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = signedIn ? { userId: actor.id, csrfToken: 'token' } : {}; next(); });
  app.use('/test', createExtraHoursDeferralConfirmationRouter({ service: { async confirm(args) {
    calls++; assert.equal(args.actor.studentId, studentId); assert.equal(args.requestId, requestId); return {};
  } } }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const send = (body = {}, csrf = true) => fetch(`http://127.0.0.1:${server.address().port}/test/${requestId}/deferral`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(csrf ? { Origin: 'http://localhost:5173', 'X-CSRF-Token': 'token' } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal((await send()).status, 401); signedIn = true; normal = true;
  assert.equal((await send()).status, 403); normal = false;
  assert.equal((await send({}, false)).status, 403);
  for (const body of [{ amount: 1 }, { studentId }, { installmentReference: 'fake' }, { status: 'SUCCEEDED' }]) assert.equal((await send(body)).status, 400);
  assert.equal(calls, 0); assert.equal((await send()).status, 200); assert.equal(calls, 1);
});
