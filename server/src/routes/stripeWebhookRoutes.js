import { Router, raw } from 'express';
// Mount before JSON/session/CSRF middleware. No student identity can authorize it.
export function createStripeWebhookRouter({ runtime }) {
  const router = Router();
  router.post('/stripe/webhook', (req, res, next) => {
    raw({ type: 'application/json', limit: '64kb' })(req, res, error => error
      ? res.status(400).json({ error: { code: 'INVALID_CALLBACK' } }) : next());
  }, async (req, res) => {
    try {
      const payments = runtime();
      if (!payments) return res.status(503).json({ error: { code: 'PAYMENT_DISABLED' } });
      if (Object.keys(req.query).length) return res.sendStatus(400);
      await payments.webhook({ body: req.body, signature: req.get('Stripe-Signature') });
      res.json({ received: true });
    } catch (error) {
      res.status(error.status || 503).json({ error: { code: error.status ? error.code : 'PAYMENT_VERIFICATION_UNAVAILABLE', message: 'Payment callback could not be verified.' } });
    }
  });
  return router;
}
