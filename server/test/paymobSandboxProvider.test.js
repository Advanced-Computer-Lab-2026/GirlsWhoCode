import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createPaymobSandboxProvider, paymobCallbackDigest, paymobSandboxConfig } from '../src/services/paymobSandboxProvider.js';
import { req91LocalConfig } from '../src/services/req91PaymentRuntime.js';
import { req91ProviderFixture, fictionalPaymobConfig } from './fixtures/req91ProviderFixture.js';

const attempt = { _id: 'a'.repeat(24), requestId: 'b'.repeat(24), amountPiasters: 80000 };
const billing = { first_name: 'Fictional', last_name: 'Student', email: 'fictional@student.guc.edu.eg', phone_number: '+201000000000' };
test('documented canonical field ordering and SHA512 are independent of JSON key ordering', () => {
  const transaction = { amount_cents: 100, created_at: '2020-03-25T18:39:44.719228', currency: 'EGP', error_occured: false,
    has_parent_transaction: false, id: 2556706, integration_id: 6741, is_3d_secure: true, is_auth: false, is_capture: false,
    is_refunded: false, is_standalone_payment: true, is_voided: false, order: { id: 4778239 }, owner: 4705,
    pending: false, source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: true };
  const canonical = '1002020-03-25T18:39:44.719228EGPfalsefalse25567066741truefalsefalsefalsetruefalse47782394705false2346MasterCardcardtrue';
  assert.equal(paymobCallbackDigest(transaction, 'fictional'), createHmac('sha512', 'fictional').update(canonical).digest('hex'));
  assert.throws(() => paymobCallbackDigest({ ...transaction, owner: null }, 'fictional'), { code: 'INVALID_CALLBACK' });
});

test('create contract sends only server amount/currency, hosted checkout billing and attempt correlation', async () => {
  let calls = 0;
  const provider = createPaymobSandboxProvider(fictionalPaymobConfig, { transport: async (url, options) => {
    calls++; assert.equal(url, 'https://accept.paymob.com/v1/intention/'); assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Token sk_test_FICTIONAL');
    const body = JSON.parse(options.body);
    assert.equal(body.amount, 80000); assert.equal(body.currency, 'EGP'); assert.equal(body.special_reference, `gwc-${attempt._id}`);
    assert.deepEqual(body.payment_methods, [303]); assert.equal(body.billing_data.phone_number, billing.phone_number);
    for (const field of ['apartment', 'floor', 'street', 'building', 'shipping_method', 'postal_code', 'city', 'state', 'country']) assert.equal(body.billing_data[field], 'NA');
    assert.doesNotMatch(options.body, /card_number|cvv|password/);
    return new Response(JSON.stringify({ id: 'pi_test_FICTIONAL', client_secret: 'egy_csk_test_FICTIONAL', intention_order_id: 1000,
      intention_detail: { amount: 80000, currency: 'EGP' },
      payment_methods: [{ integration_id: 303, live: false }], special_reference: `gwc-${attempt._id}` }), { status: 201 });
  } });
  const started = await provider.create(attempt, billing);
  assert.equal(started.providerOrderId, '1000'); assert.equal(provider.isCheckoutUrl(started.checkoutUrl), true);
  assert.equal(provider.isCheckoutUrl('https://attacker.invalid/checkout'), false);
  assert.equal(calls, 1);
});

for (const [description, change] of [
  ['wrong merchant', { order: { id: 1001, merchant: { id: 999 }, merchant_order_id: `gwc-${attempt._id}` } }],
  ['live payment', { is_live: true }], ['wrong currency', { currency: 'USD' }], ['wrong integration', { integration_id: 999 }],
  ['wrong owner', { owner: 999 }], ['invalid amount', { amount_cents: 1.1 }],
]) test(`provider inquiry rejects ${description} even with a valid callback HMAC`, async () => {
  const mock = req91ProviderFixture(); await mock.provider.create(attempt, billing);
  await assert.rejects(mock.provider.webhook(mock.callback(attempt, 'SUCCEEDED', change)), { code: 'PROVIDER_EVIDENCE_INVALID' });
});

test('missing/wrong signatures and client redirect query data never reach inquiry', async () => {
  const mock = req91ProviderFixture(); await mock.provider.create(attempt, billing);
  const callback = mock.callback(attempt), before = mock.calls.length;
  for (const hmac of [undefined, '', '0'.repeat(128), ['forged'], 'z'.repeat(128)]) await assert.rejects(mock.provider.webhook({ ...callback, hmac }), { code: 'INVALID_CALLBACK' });
  await assert.rejects(mock.provider.webhook({ body: { success: true }, hmac: callback.hmac }), { code: 'INVALID_CALLBACK' });
  assert.equal(mock.calls.length, before);
});

test('authenticated transaction inquiry rejects a response for a different transaction ID', async () => {
  const mock = req91ProviderFixture(); await mock.provider.create(attempt, billing);
  const signed = mock.callback(attempt), transactionId = signed.body.obj.id;
  mock.transactions.set(String(transactionId), { ...signed.body.obj, id: transactionId + 1 });
  await assert.rejects(mock.provider.inquire(transactionId), { code: 'PROVIDER_EVIDENCE_INVALID' });
});

for (const [description, change] of [['authorization only', { is_auth: true }], ['refunded', { is_refunded: true }],
  ['voided', { is_voided: true }], ['refund event', { is_refund: true }], ['void event', { is_void: true }],
  ['partial refund', { refunded_amount_cents: 1 }], ['provider error', { error_occured: true }]]) test(`${description} is never normalized as paid`, async () => {
  const mock = req91ProviderFixture(); await mock.provider.create(attempt, billing);
  assert.notEqual((await mock.provider.webhook(mock.callback(attempt, 'SUCCEEDED', change))).status, 'SUCCEEDED');
});

test('provider network errors are sanitized without leaking request credentials or raw errors', async () => {
  const provider = createPaymobSandboxProvider(fictionalPaymobConfig, { transport: async () => { throw new Error('sk_test_FICTIONAL secret response'); } });
  await assert.rejects(provider.create(attempt, billing), error => error.code === 'PROVIDER_UNAVAILABLE' && !/sk_test|secret response/.test(error.message));
});

test('sandbox configuration rejects live keys, incomplete identity and unsafe callback URLs', () => {
  const env = { REQ91_PAYMOB_MODE: 'sandbox', PAYMOB_SECRET_KEY: 'sk_test_FICTIONAL', PAYMOB_PUBLIC_KEY: 'pk_test_FICTIONAL',
    PAYMOB_API_KEY: 'FICTIONAL', PAYMOB_HMAC_SECRET: 'FICTIONAL', PAYMOB_INTEGRATION_ID: '303', PAYMOB_OWNER_ID: '202', PAYMOB_MERCHANT_ID: '101',
    PAYMOB_NOTIFICATION_URL: 'https://fictional.invalid/webhook', PAYMOB_RETURN_ORIGIN: 'https://fictional.invalid' };
  assert.equal(paymobSandboxConfig(env).integrationId, '303'); assert.equal(paymobSandboxConfig({}), null);
  for (const override of [{ PAYMOB_SECRET_KEY: 'sk_live_FORBIDDEN' }, { PAYMOB_PUBLIC_KEY: 'pk_live_FORBIDDEN' },
    { REQ91_PAYMOB_MODE: 'live' }, { PAYMOB_HMAC_SECRET: '' }, { PAYMOB_NOTIFICATION_URL: 'http://remote.invalid' },
    { PAYMOB_RETURN_ORIGIN: 'https://user:secret@remote.invalid' }, { PAYMOB_OWNER_ID: '0' },
    { PAYMOB_MERCHANT_ID: '0101' }, { PAYMOB_INTEGRATION_ID: '9007199254740992' }]) assert.throws(() => paymobSandboxConfig({ ...env, ...override }));
});

test('execution isolation configuration fails before any shared database connection', () => {
  assert.equal(req91LocalConfig({}), null);
  const env = { REQ91_LOCAL_PAY_NOW: 'enabled', NODE_ENV: 'test', REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: 'req92_demo_paynow',
    MONGO_URI: 'mongodb://127.0.0.1:27099/req92_demo_paynow?replicaSet=req92-isolated&directConnection=true' };
  assert.equal(req91LocalConfig(env).database, 'req92_demo_paynow');
  for (const override of [{ MONGO_URI: 'mongodb+srv://forbidden.invalid/shared' }, { NODE_ENV: 'production' }, { REQ92_DEMO_DATABASE: 'shared' },
    { MONGO_URI: 'mongodb://127.0.0.1:27017/shared' }]) assert.throws(() => req91LocalConfig({ ...env, ...override }));
});
