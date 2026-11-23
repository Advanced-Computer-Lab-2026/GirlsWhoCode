/** Pure UI decision. Neither redirects nor saved URLs prove payment. */
export function stripeResumeDecision(payment) {
  if (payment?.paymentVerified === true) return 'receipt';
  const attempt = payment?.attempt;
  if (!attempt || attempt.reconciliationRequired || attempt.status !== 'PENDING') return 'blocked';
  try {
    const url = new URL(attempt.checkoutUrl);
    if (url.protocol === 'https:' && url.hostname === 'checkout.stripe.com'
        && !url.username && !url.password && !url.port) return 'checkout';
  } catch { /* Unusable URL. */ }
  return 'blocked';
}
