// Explicit test-only Paymob transport. Never imported by production code. No
// external network, real credentials, card inputs or financial obligation.
import { createPaymobSandboxProvider, paymobCallbackDigest } from '../../src/services/paymobSandboxProvider.js';
export const fictionalPaymobConfig = { secretKey: 'sk_test_FICTIONAL', publicKey: 'pk_test_FICTIONAL', apiKey: 'FICTIONAL-API-KEY',
  hmacSecret: 'FICTIONAL-HMAC-SECRET', merchantId: '101', ownerId: '202', integrationId: '303',
  notificationUrl: 'https://fictional.invalid/paymob/webhook', returnOrigin: 'https://fictional.invalid' };
// Provider identifiers are global across transport instances, like real Paymob
// identifiers. Tests explicitly override IDs when exercising evidence reuse.
let sequence = 1000;
export function req91ProviderFixture(origin = 'http://127.0.0.1:1') {
  const orders = new Map(), transactions = new Map(), calls = [];
  let scenario = null;
  const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const transport = async (url, options) => {
    if (!url.startsWith('https://accept.paymob.com/')) throw new Error('External network forbidden');
    calls.push({ path: new URL(url).pathname, method: options.method });
    const body = options.body ? JSON.parse(options.body) : null;
    if (url.endsWith('/v1/intention/')) {
      if (scenario === 'timeout') throw new Error('Fictional unknown provider outcome');
      const order = { id: ++sequence, merchant_order_id: body.special_reference, merchant: { id: 101 } };
      orders.set(String(order.id), { order, amount: body.amount, attemptId: body.special_reference.slice(4) });
      if (scenario === 'timeout-after-create') throw new Error('Fictional response lost after provider order creation');
      return response({ id: `pi_test_${order.id}`, client_secret: `egy_csk_test_${order.id}`, intention_order_id: order.id,
        intention_detail: { amount: body.amount, currency: body.currency },
        payment_methods: [{ integration_id: 303, live: false }], special_reference: body.special_reference });
    }
    if (url.endsWith('/api/auth/tokens')) return response({ token: 'FICTIONAL-API-TOKEN' });
    if (url.includes('/api/acceptance/transactions/')) return response(transactions.get(new URL(url).pathname.split('/').pop()) || {}, transactions.has(new URL(url).pathname.split('/').pop()) ? 200 : 404);
    if (url.endsWith('/api/ecommerce/orders/transaction_inquiry')) {
      const order = [...orders.values()].find(item => String(item.order.id) === body.order_id || item.order.merchant_order_id === body.merchant_order_id);
      const transaction = [...transactions.values()].reverse().find(item => item.order.id === order?.order.id);
      return response(transaction || {}, transaction ? 200 : 404);
    }
    throw new Error('Unexpected mocked provider path');
  };
  const actual = createPaymobSandboxProvider(fictionalPaymobConfig, { transport });
  const provider = { ...actual,
    async create(attempt, billing) {
      const created = await actual.create(attempt, billing);
      return { ...created, checkoutUrl: `${origin}/test-provider/checkout/${attempt._id}` };
    },
    isCheckoutUrl(value) { try { const url = new URL(value); return url.origin === origin && /^\/test-provider\/checkout\/[a-f\d]{24}$/.test(url.pathname); } catch { return false; } },
  };
  function callback(attempt, status = 'SUCCEEDED', overrides = {}) {
    const found = [...orders.values()].find(item => item.attemptId === String(attempt._id));
    if (!found) throw new Error('Mock checkout not created');
    const transaction = { id: ++sequence, amount_cents: found.amount, created_at: '2026-11-09T12:00:00Z', currency: 'EGP', error_occured: false,
      has_parent_transaction: false, integration_id: 303, is_3d_secure: true, is_auth: false, is_capture: false,
      is_refunded: false, is_standalone_payment: true, is_voided: status === 'CANCELLED', order: found.order, owner: 202,
      pending: status === 'PENDING', success: status === 'SUCCEEDED', is_live: false,
      source_data: { pan: '0000', sub_type: 'FICTIONAL', type: 'card' }, ...overrides };
    transactions.set(String(transaction.id), transaction);
    return { body: { type: 'TRANSACTION', obj: transaction }, hmac: paymobCallbackDigest(transaction, fictionalPaymobConfig.hmacSecret) };
  }
  return { provider, callback, calls, orders, transactions, setScenario: value => { scenario = value; } };
}
