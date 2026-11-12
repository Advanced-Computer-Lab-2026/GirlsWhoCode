import test from 'node:test';
import assert from 'node:assert/strict';
import { req91SharedStripeConfig } from '../src/services/req91SharedStripeRuntime.js';

const env = { NODE_ENV: 'test', REQ91_SHARED_STRIPE: 'enabled', REQ91_SHARED_PROJECT: 'acl-fictional-project',
  REQ91_SHARED_APPROVAL_REFERENCE: 'FICTIONAL-ALL-STRIPE-APPROVAL', REQ91_SHARED_EXPECTED_HOST: 'fixture.mongodb.net',
  REQ91_SHARED_EXPECTED_DATABASE: 'fixture_eval', MONGO_URI: 'mongodb+srv://fixture.mongodb.net/fixture_eval',
  REQ91_SHARED_STRIPE_SCOPE: 'all-eligible', REQ91_STRIPE_MODE: 'test', STRIPE_SECRET_KEY: 'rk_test_FICTIONAL',
  STRIPE_WEBHOOK_SECRET: 'whsec_FICTIONAL', STRIPE_ACCOUNT_ID: 'acct_FICTIONAL', STRIPE_RETURN_ORIGIN: 'http://localhost:5173' };

test('all-eligible Stripe is explicit and independently approved; default remains disabled', () => {
  const config = req91SharedStripeConfig(env);
  assert.equal(config.scope, 'all-eligible'); assert.deepEqual(config.requestIds, []);
  assert.equal(req91SharedStripeConfig({ REQ91_SHARED_STRIPE_SCOPE: 'all-eligible' }), null);
});
for (const [name, change] of Object.entries({
  ambiguous: { REQ91_SHARED_REQUEST_IDS: '[]' }, invalidScope: { REQ91_SHARED_STRIPE_SCOPE: 'everyone' },
  noApproval: { REQ91_SHARED_APPROVAL_REFERENCE: '' },
  walletApproval: { REQ92_SHARED_WALLET_APPROVAL_REFERENCE: env.REQ91_SHARED_APPROVAL_REFERENCE },
  live: { STRIPE_SECRET_KEY: 'sk_live_FORBIDDEN' }, production: { NODE_ENV: 'production' },
})) test(`all-eligible Stripe refuses ${name}`, () => assert.throws(() => req91SharedStripeConfig({ ...env, ...change })));
