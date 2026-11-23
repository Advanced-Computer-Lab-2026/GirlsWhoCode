import Stripe from 'stripe';
const fail = (status = 409, code = 'PROVIDER_EVIDENCE_INVALID') => { throw Object.assign(new Error('Stripe sandbox operation could not be verified.'), { status, code }); };
const identifier = (value, prefix) => typeof value === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(value);
export function stripeCheckoutConfig(env = process.env) {
  if (!env.REQ91_STRIPE_MODE) return null;
  if (env.REQ91_STRIPE_MODE !== 'test' || env.NODE_ENV === 'production'
      || !/^(rkcs_test_|rk_test_|sk_test_)[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY || '')
      || !/^whsec_[A-Za-z0-9]+$/.test(env.STRIPE_WEBHOOK_SECRET || '')
      || !identifier(env.STRIPE_ACCOUNT_ID, 'acct')) throw new Error('Explicit Stripe sandbox credentials, signing secret and account identity are required.');
  let origin;
  try { origin = new URL(env.STRIPE_RETURN_ORIGIN); } catch { throw new Error('A safe Stripe return origin is required.'); }
  if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/'
      || !(origin.protocol === 'https:' || (origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname)))) throw new Error('A safe Stripe return origin is required.');
  return { secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, accountId: env.STRIPE_ACCOUNT_ID, returnOrigin: origin.origin };
}
export function createStripeCheckoutProvider(config, { client = new Stripe(config.secretKey, { maxNetworkRetries: 2, timeout: 15000 }), now = () => new Date(), reportFailure = details => console.error('Stripe sandbox API failure:', details) } = {}) {
  const metadata = a => ({ attemptId: String(a._id), requestId: String(a.requestId), studentId: String(a.studentId), academicTermId: String(a.academicTermId) });
  async function call(work, operation = 'stripe.read') {
    try { return await work(); } catch (error) {
      if (error.code === 'PROVIDER_EVIDENCE_INVALID') throw error;
      // The initiation service preserves UNKNOWN after a remote failure. Keep a
      // safe correlation to Workbench logs without logging SDK payloads,
      // messages, headers, credentials, URLs or request bodies.
      const details = { operation,
        type: ['StripeInvalidRequestError', 'StripeAuthenticationError', 'StripePermissionError',
          'StripeAPIError', 'StripeConnectionError', 'StripeRateLimitError', 'StripeIdempotencyError'].includes(error.type) ? error.type : 'StripeError',
        status: Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode <= 599 ? error.statusCode : null,
        requestId: /^req_[A-Za-z0-9]{1,100}$/.test(error.requestId || '') ? error.requestId : null,
        code: ['parameter_unknown', 'parameter_missing', 'parameter_invalid_empty', 'parameter_invalid_integer',
          'parameter_invalid_string_blank', 'currency_not_supported', 'idempotency_key_in_use', 'resource_missing'].includes(error.code) ? error.code : null,
        parameter: ['payment_method_types', 'currency', 'mode', 'expires_at', 'line_items', 'payment_intent_data',
          'adaptive_pricing', 'automatic_tax', 'success_url', 'cancel_url'].includes(error.param) ? error.param : null };
      try { reportFailure(details); } catch { /* Diagnostics must not change payment safety. */ }
      if (error.type === 'StripeIdempotencyError') fail(409, 'STRIPE_RECOVERY_BLOCKED');
      fail(503, 'PROVIDER_UNAVAILABLE');
    }
  }
  async function account() {
    const found = await call(() => client.accounts.retrieve(), 'account.retrieve');
    if (found.id !== config.accountId) fail();
  }
  function binding(object, attempt) {
    return Object.entries(metadata(attempt)).every(([key, value]) => object.metadata?.[key] === value);
  }
  async function inquireOrder(attempt, sessionId = attempt.providerOrderId, reversed = false) {
    await account();
    if (!identifier(sessionId, 'cs_test')) fail();
    const session = await call(() => client.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge'] }));
    if (session.id !== sessionId || session.livemode !== false || session.mode !== 'payment' || session.currency !== 'egp'
        || session.amount_total !== attempt.amountPiasters || session.client_reference_id !== `gwc-${attempt._id}` || !binding(session, attempt)) fail();
    const pi = session.payment_intent;
    let status = session.status === 'expired' ? 'EXPIRED' : 'PENDING';
    if (pi) {
      if (!identifier(pi.id, 'pi') || pi.livemode !== false || pi.currency !== 'egp' || pi.amount !== attempt.amountPiasters || !binding(pi, attempt)) fail();
      const charge = pi.latest_charge;
      if (session.status === 'expired' && (pi.status === 'succeeded' || charge?.paid || charge?.captured)) fail();
      reversed ||= !!charge && (charge.refunded === true || charge.amount_refunded > 0 || charge.disputed === true);
      if (session.status === 'complete' && session.payment_status === 'paid' && pi.status === 'succeeded'
          && pi.amount_received === attempt.amountPiasters && charge?.paid === true && charge.captured === true
          && charge.livemode === false && charge.currency === 'egp' && charge.amount === attempt.amountPiasters
          && charge.payment_intent === pi.id) status = 'SUCCEEDED';
      else if (session.payment_status === 'paid') fail();
    } else if (session.payment_status === 'paid') fail();
    return { status, provider: 'STRIPE', merchantId: config.accountId, providerOrderId: session.id,
      transactionReference: pi?.id || session.id, specialReference: `gwc-${attempt._id}`,
      amountPiasters: session.amount_total, currency: 'EGP', reversed, requestId: String(attempt.requestId),
      studentId: String(attempt.studentId), academicTermId: String(attempt.academicTermId) };
  }
  return {
    sandbox: true, provider: 'STRIPE', merchantId: config.accountId,
    isCheckoutUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com' && !url.username && !url.password && !url.port; } catch { return false; } },
    async create(attempt) {
      await account();
      if (!attempt.creationKey || !Number.isSafeInteger(attempt.amountPiasters) || attempt.amountPiasters <= 0 || attempt.currency !== 'EGP'
          || !(attempt.createdAt instanceof Date) || !Number.isFinite(attempt.createdAt.getTime())
          || !(attempt.expiresAt instanceof Date) || !Number.isFinite(attempt.expiresAt.getTime())
          || attempt.expiresAt <= now() || now() - attempt.createdAt >= 23 * 3600000) fail();
      const returnUrl = `${config.returnOrigin}/student/extra-hours?paymentReturn=${encodeURIComponent(String(attempt.requestId))}`;
      // Payment methods are configured in this sandbox's Stripe Dashboard.
      const session = await call(() => client.checkout.sessions.create({ mode: 'payment',
        currency: 'egp', client_reference_id: `gwc-${attempt._id}`, metadata: metadata(attempt),
        payment_intent_data: { capture_method: 'automatic', metadata: metadata(attempt) },
        line_items: [{ quantity: 1, price_data: { currency: 'egp', unit_amount: attempt.amountPiasters, product_data: { name: 'Approved university extra hours' } } }],
        allow_promotion_codes: false, automatic_tax: { enabled: false }, adaptive_pricing: { enabled: false },
        expires_at: Math.floor(attempt.expiresAt.getTime() / 1000), success_url: returnUrl, cancel_url: returnUrl,
      }, { idempotencyKey: attempt.creationKey }), 'checkout.sessions.create');
      if (!identifier(session.id, 'cs_test') || session.livemode !== false || !this.isCheckoutUrl(session.url)) fail();
      return { providerOrderId: session.id, checkoutUrl: session.url };
    },
    inquireOrder,
    async expireCheckout(attempt) {
      // Explicitly terminate only an open, unpaid Checkout Session. A completed
      // Session, including asynchronous payment, is never eligible for retry.
      await account();
      if (!identifier(attempt.providerOrderId, 'cs_test')) fail();
      const session = await call(() => client.checkout.sessions.retrieve(attempt.providerOrderId));
      if (session.id !== attempt.providerOrderId || session.livemode !== false || session.mode !== 'payment'
          || session.status !== 'open' || session.payment_status !== 'unpaid' || session.payment_intent
          || session.amount_total !== attempt.amountPiasters || session.currency !== 'egp'
          || session.client_reference_id !== `gwc-${attempt._id}` || !binding(session, attempt)) {
        fail(409, 'PAYMENT_RECONCILIATION_REQUIRED');
      }
      await call(() => client.checkout.sessions.expire(session.id), 'checkout.sessions.expire');
      const proof = await inquireOrder(attempt);
      if (proof.status !== 'EXPIRED') fail(409, 'PAYMENT_RECONCILIATION_REQUIRED');
      return proof;
    },
    async webhook({ body, signature, findAttempt }) {
      let event;
      try { if (!Buffer.isBuffer(body) || typeof signature !== 'string') fail(); event = client.webhooks.constructEvent(body, signature, config.webhookSecret); }
      catch { fail(400, 'INVALID_CALLBACK'); }
      if (event.livemode !== false || (event.account && event.account !== config.accountId) || !identifier(event.id, 'evt')) fail(400, 'INVALID_CALLBACK');
      const sessionEvents = ['checkout.session.completed', 'checkout.session.expired', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'];
      const reversalEvents = ['charge.refunded', 'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed', 'refund.created', 'refund.updated'];
      if (!sessionEvents.includes(event.type) && !reversalEvents.includes(event.type)) return null;
      const object = event.data.object;
      if (object.livemode !== false) fail();
      let attempt, paymentIntentId;
      if (sessionEvents.includes(event.type)) attempt = await findAttempt({ providerOrderId: object.id, attemptId: object.metadata?.attemptId });
      else {
        let piId = object.payment_intent;
        if (!piId && object.charge) { const charge = await call(() => client.charges.retrieve(object.charge)); if (charge.livemode !== false) fail(); piId = charge.payment_intent; }
        if (!identifier(piId, 'pi')) fail();
        paymentIntentId = piId;
        const pi = await call(() => client.paymentIntents.retrieve(piId));
        if (pi.livemode !== false) fail();
        attempt = await findAttempt({ attemptId: pi.metadata?.attemptId, transactionReference: piId });
      }
      if (!attempt) return null; // Unrelated sandbox payment, never a settlement source.
      const sessionId = sessionEvents.includes(event.type) ? object.id : attempt.providerOrderId;
      const proof = await inquireOrder(attempt, sessionId, reversalEvents.includes(event.type));
      if (paymentIntentId && proof.transactionReference !== paymentIntentId) fail();
      return { ...proof, eventId: event.id };
    },
  };
}
