import test from 'node:test';
import assert from 'node:assert/strict';
import { createExtraHoursHostedPaymentService } from '../src/services/extraHoursHostedPaymentService.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';
import { stripeProviderFixture } from './fixtures/stripeProviderFixture.js';
const id = n => String(n).repeat(24);
async function setup(t) {
  const fixture = stripeProviderFixture(), now = new Date();
  let state = {
    request: { _id: id(2), studentId: id(3), academicTermId: id(4), requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
      paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: now, approvedTotalCost: 800, settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY', updatedAt: now, statusHistory: [] },
    attempt: { _id: id(1), requestId: id(2), studentId: id(3), academicTermId: id(4), recordId: id(5), initiatedBy: id(6),
      provider: 'STRIPE', merchantId: 'acct_FICTIONAL', amountPiasters: 80000, currency: 'EGP', status: 'PENDING', creationKey: 'gwc-checkout-test', createdAt: now,
      expiresAt: new Date(now.getTime() + 3600000), processedEventIds: [] },
    ledger: { _id: id(5), studentId: id(3), extraHoursRequestId: id(2), status: 'PENDING', recordType: 'PAYMENT_ATTEMPT', settlementOption: 'PAYMENT_GATEWAY', amount: 800, currency: 'EGP' }, evidence: [],
  };
  Object.assign(state.attempt, await fixture.provider.create(state.attempt));
  const query = get => ({ select() { return this; }, sort() { return this; }, session() { return this; }, lean: async () => structuredClone(get()), then(resolve, reject) { return Promise.resolve(structuredClone(get())).then(resolve, reject); } });
  const matches = (object, filter) => Object.entries(filter).every(([key, value]) => value === undefined || String(object[key]) === String(value));
  function update(object, filter, changes) {
    if (!matches(object, filter)) return { modifiedCount: 0 };
    Object.assign(object, changes.$set || {});
    for (const [key, value] of Object.entries(changes.$push || {})) (object[key] ||= []).push(value);
    for (const [key, value] of Object.entries(changes.$addToSet || {})) { const list = object[key] ||= []; if (!list.includes(value)) list.push(value); }
    return { modifiedCount: 1 };
  }
  t.mock.method(ExtraHoursGatewayAttempt, 'findById', () => query(() => state.attempt));
  t.mock.method(ExtraHoursGatewayAttempt, 'findOne', () => query(() => state.attempt));
  t.mock.method(ExtraHoursGatewayAttempt, 'updateOne', async (filter, changes) => update(state.attempt, filter, changes));
  t.mock.method(ExtraHoursRequest, 'findOne', () => query(() => state.request));
  t.mock.method(ExtraHoursRequest, 'updateOne', async (filter, changes) => update(state.request, filter, changes));
  t.mock.method(ExtraHoursFinancialRecord, 'findOne', () => query(() => state.ledger.status === 'PENDING' ? state.ledger : null));
  t.mock.method(ExtraHoursFinancialRecord, 'countDocuments', () => query(() => 0));
  t.mock.method(ExtraHoursFinancialRecord, 'updateOne', async (filter, changes) => update(state.ledger, filter, changes));
  t.mock.method(ExtraHoursPaymentEvidence, 'create', async proofs => { assert.equal(state.evidence.length, 0); state.evidence.push(...proofs); return proofs; });
  t.mock.method(ExtraHoursPaymentEvidence, 'updateOne', async (filter, changes) => { state.evidence.forEach(proof => update(proof, filter, changes)); });
  // Serialize transactions and restore the snapshot on failure, modeling conflict retry/rollback.
  let tail = Promise.resolve();
  const runTransaction = work => { const result = tail.then(async () => { const snapshot = structuredClone(state); try { return await work({}); } catch (error) { state = snapshot; throw error; } }); tail = result.catch(() => {}); return result; };
  // Keep this focused Stripe settlement fixture independent of the separate
  // Bachelor Project activation and notification repositories. Production keeps
  // the real implementations through the service's default dependencies.
  const gateway = createExtraHoursHostedPaymentService({ provider: fixture.provider, runTransaction,
    activateCourses: async () => {}, notifyPayment: async () => {} });
  const actor = { id: id(6), studentId: id(3), actor: 'advising_student', studentType: 'ADVISING' };
  return { ...fixture, gateway, actor, get state() { return state; } };
}
test('concurrent signed completion and reconciliation create one Stripe proof, ledger settlement and PAID history; duplicate event is durable', async t => {
  const f = await setup(t); const signed = f.event(f.complete(f.state.attempt));
  await Promise.all([f.gateway.webhook(signed), f.gateway.reconcile({ requestId: id(2), actor: f.actor }), f.gateway.webhook(signed)]);
  assert.equal(f.state.request.settlementStatus, 'PAID'); assert.equal(f.state.request.statusHistory.length, 1);
  assert.equal(f.state.evidence.length, 1); assert.equal(f.state.evidence[0].provider, 'STRIPE');
  assert.match(f.state.evidence[0].transactionKey, /^stripe:acct_FICTIONAL:pi_/);
  assert.equal(f.state.attempt.processedEventIds.length, 1);
});
test('refund/dispute commits review and blocks paid evidence; duplicate delivery does not undo review', async t => {
  const f = await setup(t); const session = f.complete(f.state.attempt); await f.gateway.webhook(f.event(session));
  const signed = f.event({ livemode: false, payment_intent: session.payment_intent.id }, 'charge.dispute.created');
  await assert.rejects(f.gateway.webhook(signed), { code: 'PAYMENT_REVIEW_REQUIRED' });
  assert.equal(f.state.request.paymentReviewRequired, true); assert.equal(f.state.evidence[0].blocked, true);
  assert.equal(f.state.attempt.reconciliationRequired, true); await f.gateway.webhook(signed);
  assert.equal(f.state.request.statusHistory.length, 1);
});
test('pending and expired Sessions release only verified unpaid ledger reservations, never create paid evidence', async t => {
  const f = await setup(t); await f.gateway.reconcile({ requestId: id(2), actor: f.actor });
  assert.equal(f.state.attempt.status, 'PENDING'); assert.equal(f.state.evidence.length, 0);
  assert.ok(f.gateway.publicAttempt(f.state.attempt).checkoutUrl);
  f.complete(f.state.attempt, 'EXPIRED'); await f.gateway.webhook(f.event(f.sessions.get(f.state.attempt.providerOrderId), 'checkout.session.expired'));
  assert.equal(f.state.attempt.status, 'EXPIRED'); assert.equal(f.state.request.settlementOption, 'PAYMENT_GATEWAY');
  assert.equal(f.state.ledger.status, 'CANCELLED');
  assert.equal(f.state.request.settlementStatus, 'PAYMENT_PENDING'); assert.equal(f.state.evidence.length, 0);
  assert.equal(f.gateway.publicAttempt(f.state.attempt).checkoutUrl, null);
});
test('revoked request receiving successful capture commits review instead of activation', async t => {
  const f = await setup(t); f.state.request.coordinatorDecision = 'REJECTED';
  await assert.rejects(f.gateway.webhook(f.event(f.complete(f.state.attempt))), { code: 'PAYMENT_REVIEW_REQUIRED' });
  assert.equal(f.state.request.settlementStatus, 'PAYMENT_PENDING'); assert.equal(f.state.evidence.length, 0);
  assert.equal(f.state.request.paymentReviewRequired, true);
});
test('UNKNOWN creation recovery reuses durable key and existing remote Session without another ledger', async t => {
  const f = await setup(t), sessionId = f.state.attempt.providerOrderId;
  f.state.attempt.status = 'UNKNOWN'; delete f.state.attempt.providerOrderId;
  await f.gateway.reconcile({ requestId: id(2), actor: f.actor });
  assert.equal(f.state.attempt.providerOrderId, sessionId); assert.equal(f.state.attempt.status, 'PENDING');
  assert.equal(f.sessions.size, 1); assert.equal(f.state.evidence.length, 0);
  assert.equal(f.calls[0].options.idempotencyKey, f.calls[1].options.idempotencyKey);
});

test('UNKNOWN after rejected creation recovers the same reservation using Dashboard methods and the original key', async t => {
  const f = await setup(t), originalKey = f.state.attempt.creationKey;
  f.sessions.clear(); f.calls.length = 0; // Model validation rejection: no remote Session was created.
  f.state.attempt.status = 'UNKNOWN'; delete f.state.attempt.providerOrderId; delete f.state.attempt.checkoutUrl;
  t.mock.method(ExtraHoursGatewayAttempt, 'create', () => assert.fail('Must reuse the existing attempt'));
  t.mock.method(ExtraHoursFinancialRecord, 'create', () => assert.fail('Must reuse the existing ledger'));
  await f.gateway.reconcile({ requestId: id(2), actor: f.actor });
  assert.equal(f.state.attempt.status, 'PENDING'); assert.equal(f.sessions.size, 1);
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].options.idempotencyKey, originalKey);
  assert.equal(Object.hasOwn(f.calls[0].params, 'payment_method_types'), false);
  assert.equal(f.calls[0].params.line_items[0].price_data.unit_amount, 80000);
  assert.equal(f.state.ledger.status, 'PENDING'); assert.equal(f.state.evidence.length, 0);
  assert.equal(f.state.request.settlementStatus, 'PAYMENT_PENDING');
});

test('expired UNKNOWN reservation cannot create a replacement through reconciliation', async t => {
  const f = await setup(t); f.calls.length = 0;
  f.state.attempt.status = 'UNKNOWN'; delete f.state.attempt.providerOrderId;
  f.state.attempt.expiresAt = new Date(0);
  await assert.rejects(f.gateway.reconcile({ requestId: id(2), actor: f.actor }), { code: 'PAYMENT_REVIEW_REQUIRED' });
  assert.equal(f.calls.length, 0); assert.equal(f.state.attempt.status, 'UNKNOWN');
  assert.equal(f.state.ledger.status, 'PENDING'); assert.equal(f.state.evidence.length, 0);
});

test('idempotency-conflicted reconciliation reports 409 without silently returning UNKNOWN or changing reservation', async t => {
  const f = await setup(t); f.state.attempt.status = 'UNKNOWN'; delete f.state.attempt.providerOrderId;
  f.client.checkout.sessions.create = async () => { throw Object.assign(new Error('private error'), {
    type: 'StripeIdempotencyError', statusCode: 400, requestId: 'req_conflict' }); };
  const before = structuredClone(f.state);
  await assert.rejects(f.gateway.reconcile({ requestId: id(2), actor: f.actor }), { status: 409, code: 'STRIPE_RECOVERY_BLOCKED' });
  assert.deepEqual(f.state, before);
});
test('webhook arriving before create response binds its Session without duplicate settlement', async t => {
  const f = await setup(t), session = f.complete(f.state.attempt);
  delete f.state.attempt.providerOrderId; f.state.attempt.status = 'CREATING';
  await f.gateway.webhook(f.event(session));
  assert.equal(f.state.attempt.providerOrderId, session.id); assert.equal(f.state.request.settlementStatus, 'PAID');
  assert.equal(f.state.evidence.length, 1);
});

test('Requirement 93: verified expired checkout creates a distinct session and ledger while retaining history', async t => {
  const f = await setup(t);
  const firstSessionId = f.state.attempt.providerOrderId;
  const firstAttemptId = String(f.state.attempt._id);
  const firstLedgerId = String(f.state.ledger._id);
  f.complete(f.state.attempt, 'EXPIRED');
  await f.gateway.reconcile({ requestId: id(2), actor: f.actor });
  assert.equal(f.state.ledger.status, 'CANCELLED');
  assert.equal(f.state.attempt.status, 'EXPIRED');
  t.mock.method(ExtraHoursFinancialRecord, 'exists', () => ({ session: async () => null }));
  t.mock.method(ExtraHoursFinancialRecord, 'create', async ([record]) => {
    f.state.ledger = { ...record };
    return [record];
  });
  t.mock.method(ExtraHoursGatewayAttempt, 'create', async ([attempt]) => {
    // BSON ObjectId loses its string conversion when structuredClone'd.
    // Model.toObject() must retain stable IDs for Stripe metadata binding.
    f.state.attempt = { ...attempt, _id: String(attempt._id), recordId: String(attempt.recordId), createdAt: new Date() };
    return [{ toObject: () => ({ ...f.state.attempt }) }];
  });
  const next = await f.gateway.initiate({ requestId: id(2), actor: f.actor });
  assert.equal(next.status, 'PENDING');
  assert.notEqual(String(next.attemptId), firstAttemptId);
  assert.notEqual(f.state.attempt.providerOrderId, firstSessionId);
  assert.notEqual(String(f.state.ledger._id), firstLedgerId);
  assert.equal(f.state.ledger.status, 'PENDING');
  assert.equal(f.state.request.settlementStatus, 'PAYMENT_PENDING');
  assert.equal(f.state.evidence.length, 0);
});
