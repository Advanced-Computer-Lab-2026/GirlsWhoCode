import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createStripeWebhookRouter } from '../src/routes/stripeWebhookRoutes.js';
import { stripeProviderFixture } from './fixtures/stripeProviderFixture.js';
test('Stripe HTTP callback validates raw signatures before JSON/CSRF, bounds body and sanitizes errors', async t => {
  const fixture = stripeProviderFixture();
  const app = express(); let enabled = true;
  app.use('/api/extra-hours-payments', createStripeWebhookRouter({ runtime: () => enabled ? { webhook: args => fixture.provider.webhook({ ...args, findAttempt: async () => null }) } : null }));
  app.use(express.json()); app.use((req, res) => res.sendStatus(403));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/extra-hours-payments/stripe/webhook`;
  const signed = fixture.event({ livemode: false }, 'unhandled.event');
  async function post(body, signature, suffix = '') { return fetch(url + suffix, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(signature ? { 'Stripe-Signature': signature } : {}) }, body }); }
  assert.equal((await post(signed.body, signed.signature)).status, 200);
  assert.equal((await post(signed.body)).status, 400);
  assert.equal((await post(signed.body, 'invalid')).status, 400);
  assert.equal((await post('{}', signed.signature)).status, 400);
  assert.equal((await post('x'.repeat(66000), signed.signature)).status, 400);
  assert.equal((await post(signed.body, signed.signature, '?hmac=forged')).status, 400);
  enabled = false; assert.equal((await post(signed.body, signed.signature)).status, 503);
});
