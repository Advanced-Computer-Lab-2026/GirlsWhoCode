import test from 'node:test';
import assert from 'node:assert/strict';
import { req92SharedWalletConfig, activateReq92SharedWallet, createSharedWalletRuntime } from '../src/services/req92SharedWalletRuntime.js';
import { sharedWalletPaymentDispatch } from '../src/services/sharedWalletPaymentDispatch.js';

const walletId = '1'.repeat(24), stripeId = '2'.repeat(24);
const env = { NODE_ENV: 'test', REQ92_SHARED_WALLET: 'enabled', MONGO_URI: 'mongodb+srv://fixture:fictional@fixture.mongodb.net/fixture_eval',
  REQ92_SHARED_WALLET_EXPECTED_HOST: 'fixture.mongodb.net', REQ92_SHARED_WALLET_EXPECTED_DATABASE: 'fixture_eval',
  REQ92_SHARED_WALLET_APPROVAL_REFERENCE: 'FICTIONAL-WALLET-APPROVAL', REQ91_SHARED_APPROVAL_REFERENCE: 'FICTIONAL-STRIPE-APPROVAL',
  REQ92_SHARED_APPROVAL_REFERENCE: 'FICTIONAL-DEFERRED-APPROVAL', REQ92_SHARED_WALLET_REQUEST_IDS: JSON.stringify([walletId]) };
test('shared wallet execution defaults disabled and requires independent scope when enabled', async () => {
  assert.equal(req92SharedWalletConfig({}), null);
  assert.equal(req92SharedWalletConfig({ REQ92_SHARED_WALLET: 'disabled' }), null);
  assert.deepEqual(req92SharedWalletConfig(env, [stripeId]).requestIds, [walletId]);
  await assert.rejects((await activateReq92SharedWallet(null)).pay({}), { status: 503, code: 'WALLET_DISABLED' });
});
for (const [name, change] of Object.entries({
  invalidFlag: { REQ92_SHARED_WALLET: 'yes' }, production: { NODE_ENV: 'production' },
  localNow: { REQ91_LOCAL_PAY_NOW: 'enabled' }, localLater: { REQ92_LOCAL_PAY_LATER: 'enabled' },
  missingApproval: { REQ92_SHARED_WALLET_APPROVAL_REFERENCE: '' },
  stripeApproval: { REQ92_SHARED_WALLET_APPROVAL_REFERENCE: env.REQ91_SHARED_APPROVAL_REFERENCE },
  deferredApproval: { REQ92_SHARED_WALLET_APPROVAL_REFERENCE: env.REQ92_SHARED_APPROVAL_REFERENCE },
  knownDeferredApproval: { REQ92_SHARED_WALLET_APPROVAL_REFERENCE: 'ACL-REQ92-20261110-APPROVAL' },
  wrongHost: { REQ92_SHARED_WALLET_EXPECTED_HOST: 'other.mongodb.net' },
  wrongDatabase: { REQ92_SHARED_WALLET_EXPECTED_DATABASE: 'other' },
  localUri: { MONGO_URI: 'mongodb://127.0.0.1/fixture_eval' },
  noTls: { MONGO_URI: env.MONGO_URI + '?tls=false' },
  insecure: { MONGO_URI: env.MONGO_URI + '?tlsAllowInvalidCertificates=true' },
  direct: { MONGO_URI: env.MONGO_URI + '?directConnection=true' },
  emptyIds: { REQ92_SHARED_WALLET_REQUEST_IDS: '[]' },
  duplicateIds: { REQ92_SHARED_WALLET_REQUEST_IDS: JSON.stringify([walletId, walletId]) },
  invalidId: { REQ92_SHARED_WALLET_REQUEST_IDS: '["invalid"]' },
  invalidJson: { REQ92_SHARED_WALLET_REQUEST_IDS: 'invalid' },
})) test(`shared wallet refuses ${name}`, () => assert.throws(() => req92SharedWalletConfig({ ...env, ...change }, [stripeId])));
test('shared wallet refuses overlap with the approved Stripe request scope', () => {
  assert.throws(() => req92SharedWalletConfig(env, [walletId]));
});
test('all-eligible activation is explicit, independent, and excludes the existing Stripe scope', () => {
  const all = req92SharedWalletConfig({ ...env, REQ92_SHARED_WALLET_SCOPE: 'all-eligible', REQ92_SHARED_WALLET_REQUEST_IDS: undefined }, [stripeId]);
  assert.equal(all.scope, 'all-eligible'); assert.deepEqual(all.requestIds, []);
  assert.deepEqual(all.stripeRequestIds, [stripeId]);
  assert.equal(req92SharedWalletConfig({}), null);
  assert.equal(req92SharedWalletConfig({ REQ92_SHARED_WALLET_SCOPE: 'all-eligible' }), null);
  assert.equal(req92SharedWalletConfig({ REQ92_SHARED_WALLET: 'disabled', REQ92_SHARED_WALLET_SCOPE: 'all-eligible' }), null);
});
test('all-eligible mode refuses ambiguous allowlists and unknown scope names', () => {
  assert.throws(() => req92SharedWalletConfig({ ...env, REQ92_SHARED_WALLET_SCOPE: 'all-eligible' }));
  assert.throws(() => req92SharedWalletConfig({ ...env, REQ92_SHARED_WALLET_SCOPE: 'everyone' }));
});
test('all-eligible wallet runtime itself excludes Stripe requests before any transaction', async () => {
  const all = req92SharedWalletConfig({ ...env, REQ92_SHARED_WALLET_SCOPE: 'all-eligible', REQ92_SHARED_WALLET_REQUEST_IDS: undefined }, [stripeId]);
  await assert.rejects(createSharedWalletRuntime(all).pay({ requestId: stripeId }), { code: 'REQUEST_NOT_FOUND' });
});
test('shared wallet refuses wrong connection identity before any schema inspection', async () => {
  await assert.rejects(activateReq92SharedWallet(req92SharedWalletConfig(env), {
    name: 'wrong', getClient: () => ({ options: { srvHost: 'fixture.mongodb.net' } }),
  }), /identity mismatch/);
});
test('wallet execution rejects an unapproved request before reading or debiting', async () => {
  await assert.rejects(createSharedWalletRuntime(req92SharedWalletConfig(env)).pay({ requestId: stripeId }), { code: 'REQUEST_NOT_FOUND' });
});
test('dispatch preserves Stripe methods, binding and allowlist behavior while extending wallet readiness only', async () => {
  const calls = [], args = { requestId: walletId };
  const stripe = Object.fromEntries(['get', 'pay', 'initiate', 'reconcile'].map(method => [method, function(input) {
    assert.equal(this, stripe); calls.push(`stripe.${method}`); assert.equal(input, args); return method;
  }]));
  const wallet = { get: input => { assert.equal(input, args); calls.push('wallet.get'); return 'wallet'; },
    pay: input => { assert.equal(input, args); calls.push('wallet.pay'); return 'wallet'; } };
  const dispatch = sharedWalletPaymentDispatch({ wallet, stripe, stripeRequestIds: [stripeId], hasGatewayAttempt: async () => false });
  assert.equal(await dispatch.get(args), 'wallet'); assert.equal(dispatch.pay(args), 'wallet');
  assert.equal(dispatch.initiate(args), 'initiate'); assert.equal(dispatch.reconcile(args), 'reconcile');
  args.requestId = stripeId;
  assert.equal(await dispatch.get(args), 'get'); assert.equal(dispatch.pay(args), 'pay');
  assert.deepEqual(calls, ['wallet.get', 'wallet.pay', 'stripe.initiate', 'stripe.reconcile', 'stripe.get', 'stripe.pay']);
});
test('an existing gateway attempt keeps readiness on the existing Stripe runtime even outside wallet scope', async () => {
  const dispatch = sharedWalletPaymentDispatch({ wallet: { get: () => assert.fail('Must not intercept gateway readiness') },
    stripe: { get: async () => { throw Object.assign(Error('original scope denial'), { code: 'REQUEST_NOT_FOUND' }); } },
    hasGatewayAttempt: async () => true });
  await assert.rejects(dispatch.get({ requestId: walletId }), { code: 'REQUEST_NOT_FOUND' });
});
test('wallet-only readiness does not enable absent Stripe initiation or reconciliation', () => {
  const dispatch = sharedWalletPaymentDispatch({ wallet: {} });
  for (const method of ['initiate', 'reconcile']) assert.throws(() => dispatch[method]({}), { status: 503, code: 'PAYMENT_DISABLED' });
});

test('all-eligible dispatch offers both methods only for the same unreserved quote', async () => {
  const quote = { requestId: walletId, amountPiasters: 80000, currency: 'EGP', paymentChoice: 'PAY_NOW', settlementStatus: 'PAYMENT_PENDING' };
  let gateway = { ...quote, gatewayEnabled: true, gatewayConfigured: true, walletEnabled: false, attempt: null };
  let balance = { ...quote, walletEnabled: true, walletBalancePiasters: 90000 };
  let reserved = false, reads = 0;
  const stripe = { get: async () => gateway, initiate: () => 'original initiation', reconcile: () => 'original reconciliation' };
  const dispatch = sharedWalletPaymentDispatch({ stripe, stripeScope: 'all-eligible',
    wallet: { get: async () => { reads++; return balance; }, pay: () => 'wallet transaction' }, hasGatewayAttempt: async () => reserved });
  const args = { requestId: walletId };
  assert.equal((await dispatch.get(args)).gatewayEnabled, true);
  assert.equal((await dispatch.get(args)).walletEnabled, true);
  balance = { ...balance, amountPiasters: 90000 };
  assert.equal((await dispatch.get(args)).walletEnabled, false);
  reserved = true;
  assert.equal(await dispatch.get(args), gateway);
  reserved = false; gateway = { ...gateway, attempt: { state: 'UNKNOWN' } };
  assert.equal(await dispatch.get(args), gateway);
  gateway = { ...gateway, attempt: null, settlementStatus: 'PAID' };
  const before = reads;
  assert.equal(await dispatch.get(args), gateway); assert.equal(reads, before);
  assert.equal(dispatch.pay(args), 'wallet transaction');
  assert.equal(dispatch.initiate(args), 'original initiation');
  assert.equal(dispatch.reconcile(args), 'original reconciliation');
});
