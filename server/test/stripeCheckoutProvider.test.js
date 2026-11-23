import test from 'node:test';
import assert from 'node:assert/strict';
import { stripeCheckoutConfig, createStripeCheckoutProvider } from '../src/services/stripeCheckoutProvider.js';
import { stripeProviderFixture, fictionalStripeConfig } from './fixtures/stripeProviderFixture.js';
const attempt = () => ({ _id: '1'.repeat(24), requestId: '2'.repeat(24), studentId: '3'.repeat(24), academicTermId: '4'.repeat(24),
  provider: 'STRIPE', amountPiasters: 80000, currency: 'EGP', creationKey: 'gwc-checkout-fixture', createdAt: new Date(), expiresAt: new Date(Date.now() + 3600000) });
async function setup() { const fixture = stripeProviderFixture(), a = attempt(); Object.assign(a, await fixture.provider.create(a)); return { ...fixture, a }; }
test('Stripe config is optional but rejects live/incomplete/unsafe configuration', () => {
  assert.equal(stripeCheckoutConfig({}), null);
  const env = { NODE_ENV: 'test', REQ91_STRIPE_MODE: 'test', STRIPE_SECRET_KEY: fictionalStripeConfig.secretKey, STRIPE_WEBHOOK_SECRET: fictionalStripeConfig.webhookSecret,
    STRIPE_ACCOUNT_ID: fictionalStripeConfig.accountId, STRIPE_RETURN_ORIGIN: 'http://localhost:5173' };
  assert.equal(stripeCheckoutConfig(env).accountId, 'acct_FICTIONAL');
  for (const change of [{ NODE_ENV: 'production' }, { REQ91_STRIPE_MODE: 'live' }, { STRIPE_SECRET_KEY: 'rk_live_FORBIDDEN' }, { STRIPE_WEBHOOK_SECRET: '' }, { STRIPE_ACCOUNT_ID: '' }, { STRIPE_RETURN_ORIGIN: 'http://remote.invalid' }, { STRIPE_RETURN_ORIGIN: 'https://user:password@example.com' }]) assert.throws(() => stripeCheckoutConfig({ ...env, ...change }));
});
test('create sends exact server amount, EGP, binding, fixed return route and persisted idempotency key', async () => {
  const f = await setup(); const { params, options } = f.calls[0];
  assert.equal(params.mode, 'payment'); assert.equal(Object.hasOwn(params, 'payment_method_types'), false);
  assert.equal(params.line_items[0].price_data.unit_amount, 80000); assert.equal(params.currency, 'egp');
  assert.equal(params.metadata.requestId, f.a.requestId); assert.equal(params.client_reference_id, `gwc-${f.a._id}`);
  assert.deepEqual(params.payment_intent_data.metadata, params.metadata); assert.equal(options.idempotencyKey, f.a.creationKey);
  assert.equal(params.allow_promotion_codes, false); assert.equal(params.adaptive_pricing.enabled, false);
  const returnUrl = `${fictionalStripeConfig.returnOrigin}/student/extra-hours?paymentReturn=${f.a.requestId}`;
  assert.equal(params.success_url, returnUrl); assert.equal(params.cancel_url, returnUrl);
  assert.equal((await f.provider.create(f.a)).providerOrderId, f.a.providerOrderId); assert.equal(f.sessions.size, 1);
});
test('ambiguous creation recovers same Session with same persisted parameters/key', async () => {
  const f = stripeProviderFixture(), original = f.client.checkout.sessions.create; let lose = true;
  f.client.checkout.sessions.create = async (...args) => { const s = await original(...args); if (lose) { lose = false; throw new Error('response lost'); } return s; };
  const a = attempt(); await assert.rejects(f.provider.create(a), { code: 'PROVIDER_UNAVAILABLE' });
  const recovered = await f.provider.create(a); assert.equal(f.sessions.size, 1); assert.ok(recovered.providerOrderId);
});
test('recovery after expiry or idempotency safety window never calls creation', async () => {
  const f = stripeProviderFixture(); for (const change of [{ expiresAt: new Date(0) }, { createdAt: new Date(Date.now() - 24 * 3600000) }]) await assert.rejects(f.provider.create({ ...attempt(), ...change }));
  assert.equal(f.calls.length, 0);
});
for (const [name, change] of [['currency', { currency: 'usd' }], ['amount', { amount_total: 1 }], ['live', { livemode: true }], ['metadata', { metadata: {} }], ['client reference', { client_reference_id: 'forged' }]]) test(`inquiry rejects mismatched ${name}`, async () => {
  const f = await setup(); f.complete(f.a, 'SUCCEEDED', change); await assert.rejects(f.provider.inquireOrder(f.a), { code: 'PROVIDER_EVIDENCE_INVALID' });
});
test('inquiry verifies PaymentIntent and captured charge, pending/expired never become paid', async () => {
  const f = await setup(); assert.equal((await f.provider.inquireOrder(f.a)).status, 'PENDING');
  f.complete(f.a, 'EXPIRED'); assert.equal((await f.provider.inquireOrder(f.a)).status, 'EXPIRED');
  const s = f.complete(f.a); assert.equal((await f.provider.inquireOrder(f.a)).status, 'SUCCEEDED');
  s.payment_intent.latest_charge.captured = false; await assert.rejects(f.provider.inquireOrder(f.a));
});
test('wrong account and wrong PaymentIntent binding fail closed', async () => {
  const f = await setup(); const s = f.complete(f.a); s.payment_intent.metadata = {};
  await assert.rejects(f.provider.inquireOrder(f.a));
  f.client.accounts.retrieve = async () => ({ id: 'acct_OTHER' }); await assert.rejects(f.provider.inquireOrder(f.a));
});
test('missing, invalid, stale and parsed-body signatures never reach attempt lookup', async () => {
  const f = await setup(); const signed = f.event(f.complete(f.a)); const findAttempt = () => assert.fail('No lookup');
  for (const args of [{ body: signed.body }, { body: signed.body, signature: 'invalid' }, { body: JSON.parse(signed.body), signature: signed.signature }, { body: Buffer.from('{}'), signature: signed.signature }]) await assert.rejects(f.provider.webhook({ ...args, findAttempt }), { code: 'INVALID_CALLBACK' });
});
test('signed Session event retrieves bound server evidence and preserves event identity', async () => {
  const f = await setup(); const result = await f.provider.webhook({ ...f.event(f.complete(f.a), undefined, 'evt_duplicate'), findAttempt: async () => f.a });
  assert.equal(result.eventId, 'evt_duplicate'); assert.equal(result.transactionReference, f.sessions.get(f.a.providerOrderId).payment_intent.id);
});
for (const type of ['charge.refunded', 'charge.dispute.created', 'charge.dispute.closed', 'refund.updated']) test(`${type} forces review evidence`, async () => {
  const f = await setup(); const session = f.complete(f.a), pi = session.payment_intent;
  const result = await f.provider.webhook({ ...f.event({ id: 'ch_fictional', livemode: false, payment_intent: pi.id }, type), findAttempt: async () => f.a });
  assert.equal(result.reversed, true);
});
test('Checkout URL allowlist and sanitized SDK errors', async () => {
  const f = await setup(); assert.equal(f.provider.isCheckoutUrl('https://checkout.stripe.com.attacker.invalid/pay'), false);
  assert.equal(f.provider.isCheckoutUrl('https://user:password@checkout.stripe.com/pay'), false);
  const provider = createStripeCheckoutProvider(fictionalStripeConfig, { client: { accounts: { retrieve: async () => { throw new Error('sensitive provider payload'); } } } });
  await assert.rejects(provider.create(attempt()), error => error.code === 'PROVIDER_UNAVAILABLE' && !error.message.includes('sensitive'));
});

test('creation failure diagnostics retain only safe Stripe log correlation and never change the public error', async () => {
  const reports = [];
  const client = { accounts: { retrieve: async () => ({ id: fictionalStripeConfig.accountId }) },
    checkout: { sessions: { create: async () => { throw Object.assign(new Error('sensitive provider payload'), {
      type: 'StripeInvalidRequestError', statusCode: 400, requestId: 'req_fixture123', code: 'parameter_unknown', param: 'payment_method_types',
      headers: { authorization: 'sensitive credential' }, raw: { message: 'private data' } }); } } } };
  const provider = createStripeCheckoutProvider(fictionalStripeConfig, { client, reportFailure: details => reports.push(details) });
  await assert.rejects(provider.create(attempt()), error => error.code === 'PROVIDER_UNAVAILABLE' && !error.message.includes('sensitive'));
  assert.deepEqual(reports, [{ operation: 'checkout.sessions.create', type: 'StripeInvalidRequestError', status: 400, requestId: 'req_fixture123', code: 'parameter_unknown', parameter: 'payment_method_types' }]);
  const brokenReporter = createStripeCheckoutProvider(fictionalStripeConfig, { client, reportFailure: () => { throw new Error('logger failed'); } });
  await assert.rejects(brokenReporter.create(attempt()), { code: 'PROVIDER_UNAVAILABLE' });
});

test('Stripe idempotency conflict returns a safe explicit recovery block', async () => {
  const f = stripeProviderFixture();
  f.client.checkout.sessions.create = async () => { throw Object.assign(new Error('private Stripe message'), {
    type: 'StripeIdempotencyError', statusCode: 400, requestId: 'req_conflict' }); };
  await assert.rejects(f.provider.create(attempt()), error => error.status === 409
    && error.code === 'STRIPE_RECOVERY_BLOCKED' && !error.message.includes('private'));
  assert.equal(f.sessions.size, 0);
});
test('failed or authorization-only PaymentIntent cannot settle even after a signed Session event', async () => {
  for (const status of ['requires_payment_method', 'requires_capture', 'processing', 'canceled']) {
    const f = await setup(); const session = f.complete(f.a); session.payment_status = 'unpaid'; session.status = 'open';
    session.payment_intent.status = status; session.payment_intent.amount_received = 0;
    assert.equal((await f.provider.inquireOrder(f.a)).status, 'PENDING');
    session.payment_status = 'paid'; await assert.rejects(f.provider.inquireOrder(f.a));
  }
});
test('inquiry detects refunded/disputed captured charges', async () => {
  for (const change of [{ refunded: true }, { amount_refunded: 1 }, { disputed: true }]) {
    const f = await setup(); Object.assign(f.complete(f.a).payment_intent.latest_charge, change);
    assert.equal((await f.provider.inquireOrder(f.a)).reversed, true);
  }
});
test('stale signature is rejected and async failure remains unpaid', async () => {
  const f = await setup();
  const signed = f.event(f.sessions.get(f.a.providerOrderId), 'checkout.session.async_payment_failed');
  assert.equal((await f.provider.webhook({ ...signed, findAttempt: async () => f.a })).status, 'PENDING');
  const expiredHeader = f.client.webhooks.generateTestHeaderString({ payload: signed.body.toString(), secret: fictionalStripeConfig.webhookSecret, timestamp: Math.floor(Date.now() / 1000) - 600 });
  await assert.rejects(f.provider.webhook({ body: signed.body, signature: expiredHeader, findAttempt: () => assert.fail('No lookup') }), { code: 'INVALID_CALLBACK' });
});

test('retry closes only an open, unpaid, correctly bound Checkout Session', async () => {
  const f = await setup();
  f.client.checkout.sessions.expire = async id => {
    const session = f.sessions.get(id);
    assert.equal(session.status, 'open');
    assert.equal(session.payment_status, 'unpaid');
    session.status = 'expired';
    return session;
  };
  const result = await f.provider.expireCheckout(f.a);
  assert.equal(result.status, 'EXPIRED');
  assert.equal((await f.provider.inquireOrder(f.a)).status, 'EXPIRED');
});
test('retry never expires a Checkout Session that already received a captured test payment', async () => {
  const f = await setup();
  f.complete(f.a);
  f.client.checkout.sessions.expire = async () => assert.fail('Already-paid session must not be expired');
  await assert.rejects(f.provider.expireCheckout(f.a));
});
