import test from 'node:test';
import assert from 'node:assert/strict';
import { planRejectedCheckoutRecovery, applyRejectedCheckoutRecovery } from '../src/services/req91RejectedCheckoutRecovery.js';

function fixture() {
  const scope = { requestId: '2'.repeat(24), attemptId: '1'.repeat(24), recordId: '5'.repeat(24),
    studentId: '3'.repeat(24), termId: '4'.repeat(24), accountId: 'acct_FICTIONAL', amountPiasters: 80000 };
  const at = new Date('2026-11-12T12:45:00Z');
  const state = {
    request: { _id: scope.requestId, studentId: scope.studentId, academicTermId: scope.termId,
      requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: at,
      approvedTotalCost: 800, settlementStatus: 'PAYMENT_PENDING', settlementOption: 'PAYMENT_GATEWAY' },
    attempts: [{ _id: scope.attemptId, requestId: scope.requestId, studentId: scope.studentId, academicTermId: scope.termId,
      recordId: scope.recordId, provider: 'STRIPE', merchantId: scope.accountId, status: 'UNKNOWN', amountPiasters: 80000,
      currency: 'EGP', creationKey: `gwc-checkout-${scope.attemptId}`, createdAt: new Date(at - 3600000), updatedAt: new Date(at - 3000000), processedEventIds: [] }],
    records: [{ _id: scope.recordId, extraHoursRequestId: scope.requestId, studentId: scope.studentId,
      recordType: 'PAYMENT_ATTEMPT', status: 'PENDING', settlementOption: 'PAYMENT_GATEWAY', amount: 800, currency: 'EGP' }], evidenceCount: 0,
  };
  const remote = { accountId: scope.accountId, sessionCount: 0, paymentIntentCount: 0, chargeCount: 0, linkedEventCount: 0 };
  return { scope, state, remote, preparedAt: at };
}

test('rejected Checkout plan preserves attempt, ledger and UNKNOWN and proposes only key, expiry and timestamp', () => {
  const f = fixture(), before = structuredClone(f.state), plan = planRejectedCheckoutRecovery(f);
  assert.deepEqual(f.state, before);
  assert.deepEqual(Object.keys(plan.update).sort(), ['creationKey', 'expiresAt', 'updatedAt']);
  assert.equal(plan.update.creationKey, `gwc-checkout-${f.scope.attemptId}-dashboard-methods-v1`);
  assert.equal(plan.update.expiresAt, '2026-11-12T13:45:00.000Z');
});

const unsafe = {
  payableSession: f => { f.remote.sessionCount = 1; },
  paymentIntent: f => { f.remote.paymentIntentCount = 1; },
  charge: f => { f.remote.chargeCount = 1; },
  linkedEvent: f => { f.remote.linkedEventCount = 1; },
  wrongStripeAccount: f => { f.remote.accountId = 'acct_OTHER'; },
  duplicateAttempt: f => { f.state.attempts.push(structuredClone(f.state.attempts[0])); },
  extraLedger: f => { f.state.records.push(structuredClone(f.state.records[0])); },
  paymentEvidence: f => { f.state.evidenceCount = 1; },
  paidRequest: f => { f.state.request.settlementStatus = 'PAID'; },
  payLaterRequest: f => { f.state.request.paymentChoice = 'PAY_LATER'; },
  changedAmount: f => { f.state.request.approvedTotalCost = 801; },
  changedOwner: f => { f.state.request.studentId = '9'.repeat(24); },
  changedTerm: f => { f.state.attempts[0].academicTermId = '9'.repeat(24); },
  linkedSession: f => { f.state.attempts[0].providerOrderId = 'cs_test_EXISTING'; },
  checkoutUrl: f => { f.state.attempts[0].checkoutUrl = 'https://checkout.stripe.com/c/pay/EXISTING'; },
  processedWebhook: f => { f.state.attempts[0].processedEventIds = ['evt_EXISTING']; },
  reviewedAttempt: f => { f.state.attempts[0].reconciliationRequired = true; },
  verifiedAttempt: f => { f.state.attempts[0].verifiedAt = f.preparedAt; },
  settledLedger: f => { f.state.records[0].status = 'SUCCEEDED'; },
  rotatedKey: f => { f.state.attempts[0].creationKey += '-already-rotated'; },
  outsideSafetyWindow: f => { f.preparedAt = new Date(f.preparedAt.getTime() + 24 * 3600000); },
};
for (const [name, change] of Object.entries(unsafe)) test(`operator recovery refuses ${name}`, () => {
  const f = fixture(); change(f); assert.throws(() => planRejectedCheckoutRecovery(f), /RECOVERY_PREFLIGHT_REFUSED/);
});

test('apply is compare-and-set, changes only the proposed fields and refuses concurrent or repeated application', async () => {
  const f = fixture(), approvedPlan = planRejectedCheckoutRecovery(f), updates = [];
  const collection = { async updateOne(filter, update) {
    if (f.state.attempts[0].creationKey !== filter.creationKey) return { modifiedCount: 0 };
    updates.push({ filter, update }); Object.assign(f.state.attempts[0], update.$set); return { modifiedCount: 1 };
  } };
  const args = { approvedPlan, scope: f.scope, readState: async () => structuredClone(f.state), readRemote: async () => f.remote,
    collection, session: {}, now: new Date(f.preparedAt.getTime() + 1000) };
  const results = await Promise.allSettled([applyRejectedCheckoutRecovery(args), applyRejectedCheckoutRecovery(args)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(updates.length, 1);
  assert.equal(f.state.attempts[0].status, 'UNKNOWN'); assert.equal(f.state.records[0].status, 'PENDING');
  await assert.rejects(applyRejectedCheckoutRecovery(args), /RECOVERY_PREFLIGHT_REFUSED/);
});

for (const name of ['stalePlan', 'changedSnapshot', 'tamperedPlan', 'stripeReadFailure']) test(`apply refuses ${name} before writing`, async () => {
  const f = fixture(), approvedPlan = planRejectedCheckoutRecovery(f);
  const args = { approvedPlan, scope: f.scope, readState: async () => f.state, readRemote: async () => f.remote,
    collection: { updateOne() { assert.fail('No mutation permitted'); } }, session: {}, now: f.preparedAt };
  if (name === 'stalePlan') args.now = new Date(f.preparedAt.getTime() + 11 * 60000);
  if (name === 'changedSnapshot') f.state.request.updatedAt = new Date();
  if (name === 'tamperedPlan') approvedPlan.update.creationKey = 'unapproved';
  if (name === 'stripeReadFailure') args.readRemote = async () => { throw Error('read failed'); };
  await assert.rejects(applyRejectedCheckoutRecovery(args));
});
