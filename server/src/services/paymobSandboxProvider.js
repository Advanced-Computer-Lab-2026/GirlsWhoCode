import { createHmac, timingSafeEqual } from 'node:crypto';

const fail = (status, code) => { throw Object.assign(new Error(code === 'INVALID_CALLBACK' ? 'Payment callback authentication failed.' : 'Sandbox payment provider could not verify this operation.'), { status, code }); };
const fields = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id',
  'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending',
  'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'];
export function paymobCallbackDigest(object, secret) {
  const values = fields.map(path => path.split('.').reduce((value, key) => value?.[key], object));
  if (values.some(value => !['string', 'number', 'boolean'].includes(typeof value))) fail(401, 'INVALID_CALLBACK');
  return createHmac('sha512', secret).update(values.map(String).join('')).digest('hex');
}

export function paymobSandboxConfig(env = process.env) {
  if (!env.REQ91_PAYMOB_MODE) return null;
  if (env.REQ91_PAYMOB_MODE !== 'sandbox' || !/^sk_test_\S+$/.test(env.PAYMOB_SECRET_KEY || '')
      || !/^(egy_)?pk_test_\S+$/.test(env.PAYMOB_PUBLIC_KEY || '') || !env.PAYMOB_API_KEY || !env.PAYMOB_HMAC_SECRET
      || !/^\d+$/.test(env.PAYMOB_INTEGRATION_ID || '') || !/^\d+$/.test(env.PAYMOB_MERCHANT_ID || '')
      || !/^\d+$/.test(env.PAYMOB_OWNER_ID || '')) throw new Error('Explicit Paymob sandbox credentials and merchant/integration identity are required.');
  for (const value of [env.PAYMOB_INTEGRATION_ID, env.PAYMOB_MERCHANT_ID, env.PAYMOB_OWNER_ID]) {
    if (!Number.isSafeInteger(Number(value)) || Number(value) <= 0 || String(Number(value)) !== value) throw new Error('Positive canonical sandbox identifiers are required.');
  }
  for (const value of [env.PAYMOB_NOTIFICATION_URL, env.PAYMOB_RETURN_ORIGIN]) {
    let url; try { url = new URL(value); } catch { throw new Error('Public HTTPS sandbox callback and return configuration is required.'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw new Error('HTTPS payment URLs without credentials or query parameters are required.');
  }
  return { secretKey: env.PAYMOB_SECRET_KEY, publicKey: env.PAYMOB_PUBLIC_KEY, apiKey: env.PAYMOB_API_KEY,
    hmacSecret: env.PAYMOB_HMAC_SECRET, integrationId: env.PAYMOB_INTEGRATION_ID, merchantId: env.PAYMOB_MERCHANT_ID,
    ownerId: env.PAYMOB_OWNER_ID, notificationUrl: env.PAYMOB_NOTIFICATION_URL, returnOrigin: new URL(env.PAYMOB_RETURN_ORIGIN).origin };
}

// No SDK or payment data collection. Only hosted checkout, authenticated inquiry,
// and allowlisted evidence leave this adapter; raw responses are never persisted.
export function createPaymobSandboxProvider(config, { transport = fetch } = {}) {
  const origin = 'https://accept.paymob.com';
  async function call(path, body, authorization) {
    try {
      const response = await transport(origin + path, { method: body ? 'POST' : 'GET', redirect: 'error',
        signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
      if (!response.ok) fail(503, 'PROVIDER_UNAVAILABLE');
      return await response.json();
    } catch { fail(503, 'PROVIDER_UNAVAILABLE'); }
  }
  function check(transaction) {
    if (transaction?.is_live !== false || String(transaction.owner) !== config.ownerId
        || String(transaction.integration_id) !== config.integrationId || String(transaction.order?.merchant?.id) !== config.merchantId
        || !Number.isSafeInteger(transaction.amount_cents) || transaction.amount_cents <= 0 || transaction.currency !== 'EGP'
        || !Number.isSafeInteger(transaction.id) || transaction.id <= 0 || !Number.isSafeInteger(transaction.order?.id)
        || transaction.order.id <= 0) fail(409, 'PROVIDER_EVIDENCE_INVALID');
    // Authorization, refunds, voids and indeterminate states cannot activate hours.
    const reversed = transaction.is_refunded === true || transaction.is_voided === true || transaction.is_refund === true
      || transaction.is_void === true || (Number.isFinite(transaction.refunded_amount_cents) && transaction.refunded_amount_cents > 0);
    const paid = !reversed && transaction.pending === false && transaction.success === true && transaction.error_occured === false
      && transaction.is_auth === false && transaction.is_refunded === false && transaction.is_voided === false
      && (transaction.is_standalone_payment === true || transaction.is_capture === true);
    const status = paid ? 'SUCCEEDED' : transaction.pending === false && transaction.success === false && transaction.is_voided === true ? 'CANCELLED' : transaction.pending === true ? 'PENDING'
      : transaction.success === false && transaction.pending === false ? 'FAILED' : 'UNKNOWN';
    return { status, amountPiasters: transaction.amount_cents, currency: transaction.currency,
      merchantId: config.merchantId, providerOrderId: String(transaction.order.id),
      transactionReference: String(transaction.id), specialReference: transaction.order.merchant_order_id, reversed };
  }
  async function inquire(transactionId) {
    const auth = await call('/api/auth/tokens', { api_key: config.apiKey });
    if (typeof auth.token !== 'string' || !auth.token) fail(503, 'PROVIDER_UNAVAILABLE');
    const proof = check(await call(`/api/acceptance/transactions/${transactionId}`, null, `Bearer ${auth.token}`));
    if (proof.transactionReference !== String(transactionId)) fail(409, 'PROVIDER_EVIDENCE_INVALID');
    return proof;
  }
  return {
    sandbox: true, provider: 'PAYMOB', merchantId: config.merchantId,
    isCheckoutUrl(value) { try { const url = new URL(value); return url.origin === origin && url.pathname === '/unifiedcheckout/' && !url.username && !url.password; } catch { return false; } },
    async create(attempt, billing) {
      if (!billing?.first_name || !billing.last_name || !billing.email || !billing.phone_number) fail(409, 'BILLING_PROFILE_REQUIRED');
      if (!Number.isSafeInteger(attempt.amountPiasters) || attempt.amountPiasters <= 0) fail(409, 'PROVIDER_EVIDENCE_INVALID');
      const data = await call('/v1/intention/', { amount: attempt.amountPiasters, currency: 'EGP', payment_methods: [Number(config.integrationId)],
        items: [{ name: 'Approved extra credit hours', amount: attempt.amountPiasters, quantity: 1 }],
        // Paymob requires these non-shipping fields. NA is the documented
        // provider placeholder, not fabricated student address data.
        billing_data: { first_name: billing.first_name, last_name: billing.last_name, email: billing.email, phone_number: billing.phone_number,
          apartment: 'NA', floor: 'NA', street: 'NA', building: 'NA', shipping_method: 'NA', postal_code: 'NA', city: 'NA', state: 'NA', country: 'NA' },
        special_reference: `gwc-${attempt._id}`, expiration: 3600, notification_url: config.notificationUrl,
        redirection_url: `${config.returnOrigin}/student/extra-hours/${attempt.requestId}/pay-now` }, `Token ${config.secretKey}`);
      if (!/^pi_test_/.test(data.id || '') || !/^(egy_)?csk_test_/.test(data.client_secret || '')
          || !Number.isSafeInteger(data.intention_order_id) || data.intention_order_id <= 0 || data.intention_detail?.amount !== attempt.amountPiasters || data.intention_detail?.currency !== 'EGP'
          || data.payment_methods?.length !== 1 || !data.payment_methods.every(method => String(method.integration_id) === config.integrationId && method.live === false)
          || data.special_reference !== `gwc-${attempt._id}`) fail(409, 'PROVIDER_EVIDENCE_INVALID');
      const url = new URL('/unifiedcheckout/', origin); url.searchParams.set('publicKey', config.publicKey); url.searchParams.set('clientSecret', data.client_secret);
      return { providerOrderId: String(data.intention_order_id), providerIntentionId: data.id, checkoutUrl: url.href };
    },
    async webhook({ body, hmac }) {
      if (body?.type !== 'TRANSACTION' || typeof hmac !== 'string' || !/^[a-f\d]{128}$/i.test(hmac)) fail(401, 'INVALID_CALLBACK');
      const expected = paymobCallbackDigest(body.obj, config.hmacSecret);
      if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(hmac, 'hex'))) fail(401, 'INVALID_CALLBACK');
      if (!/^\d+$/.test(String(body.obj.id))) fail(401, 'INVALID_CALLBACK');
      // is_live, merchant and correlation fields aren't all HMAC-covered. Read
      // them from authenticated inquiry, never from unsigned callback properties.
      const proof = await inquire(body.obj.id);
      if (proof.transactionReference !== String(body.obj.id) || proof.providerOrderId !== String(body.obj.order.id) || proof.amountPiasters !== body.obj.amount_cents
          || proof.currency !== body.obj.currency || String(body.obj.owner) !== config.ownerId
          || String(body.obj.integration_id) !== config.integrationId) fail(409, 'PROVIDER_EVIDENCE_INVALID');
      return proof;
    },
    inquire,
    async inquireOrder(attempt) {
      const auth = await call('/api/auth/tokens', { api_key: config.apiKey });
      if (typeof auth.token !== 'string' || !auth.token) fail(503, 'PROVIDER_UNAVAILABLE');
      return check(await call('/api/ecommerce/orders/transaction_inquiry', { auth_token: auth.token,
        ...(attempt.providerOrderId ? { order_id: attempt.providerOrderId } : { merchant_order_id: `gwc-${attempt._id}` }) }));
    },
  };
}
