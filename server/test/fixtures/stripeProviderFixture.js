// Mocked Stripe SDK boundary. No external network or real credential values.
import Stripe from 'stripe';
import { createStripeCheckoutProvider } from '../../src/services/stripeCheckoutProvider.js';
export const fictionalStripeConfig = { secretKey: 'rk_test_FICTIONAL', webhookSecret: 'whsec_FICTIONAL', accountId: 'acct_FICTIONAL', returnOrigin: 'http://127.0.0.1:1' };
let sequence = 1000;
export function stripeProviderFixture() {
  const sessions = new Map(), calls = [], intents = new Map();
  const sdk = new Stripe(fictionalStripeConfig.secretKey);
  const client = {
    accounts: { retrieve: async () => ({ id: fictionalStripeConfig.accountId }) },
    checkout: { sessions: {
      create: async (params, options) => {
        calls.push({ params, options });
        const prior = [...sessions.values()].find(s => s.key === options.idempotencyKey);
        if (prior) return prior;
        const id = `cs_test_${++sequence}`;
        const value = { id, key: options.idempotencyKey, livemode: false, mode: 'payment', currency: 'egp',
          amount_total: params.line_items[0].price_data.unit_amount, client_reference_id: params.client_reference_id,
          metadata: params.metadata, status: 'open', payment_status: 'unpaid', payment_intent: null,
          url: `https://checkout.stripe.com/c/pay/${id}` };
        sessions.set(id, value); return value;
      },
      retrieve: async id => { if (!sessions.has(id)) throw new Error('Missing fictional Session'); return sessions.get(id); },
    } },
    paymentIntents: { retrieve: async id => intents.get(id) },
    charges: { retrieve: async id => [...intents.values()].map(pi => pi.latest_charge).find(c => c.id === id) },
    webhooks: sdk.webhooks,
  };
  function complete(attempt, status = 'SUCCEEDED', overrides = {}) {
    const session = sessions.get(attempt.providerOrderId);
    if (!session) throw new Error('Missing fictional checkout');
    if (status === 'EXPIRED') session.status = 'expired';
    else if (status === 'SUCCEEDED') {
      session.status = 'complete'; session.payment_status = 'paid';
      const id = `pi_${++sequence}`, chargeId = `ch_${sequence}`;
      const pi = { id, livemode: false, currency: 'egp', amount: session.amount_total, amount_received: session.amount_total,
        metadata: session.metadata, status: 'succeeded', latest_charge: { id: chargeId, paid: true, captured: true, livemode: false,
          currency: 'egp', amount: session.amount_total, payment_intent: id, refunded: false, amount_refunded: 0, disputed: false } };
      intents.set(id, pi); session.payment_intent = pi;
    }
    Object.assign(session, overrides);
    return session;
  }
  function event(object, type = 'checkout.session.completed', id = `evt_${++sequence}`) {
    const body = Buffer.from(JSON.stringify({ id, type, livemode: false, data: { object } }));
    const signature = sdk.webhooks.generateTestHeaderString({ payload: body.toString(), secret: fictionalStripeConfig.webhookSecret });
    return { body, signature };
  }
  return { provider: createStripeCheckoutProvider(fictionalStripeConfig, { client }), client, sessions, intents, calls, complete, event };
}
