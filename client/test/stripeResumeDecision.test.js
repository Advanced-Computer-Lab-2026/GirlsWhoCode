import test from 'node:test';
import assert from 'node:assert/strict';
import { stripeResumeDecision } from '../src/features/extra-hours-payment/stripeResumeDecision.js';

const url = 'https://checkout.stripe.com/c/pay/cs_test_safe';

test('verified settlement goes to receipt, even if a saved checkout is still present', () => {
  assert.equal(stripeResumeDecision({ paymentVerified: true, attempt: { status: 'PENDING', checkoutUrl: url } }), 'receipt');
});
test('only an unreconciled pending attempt may continue to hosted checkout', () => {
  assert.equal(stripeResumeDecision({ attempt: { status: 'PENDING', checkoutUrl: url } }), 'checkout');
  assert.equal(stripeResumeDecision({ attempt: { status: 'PENDING', checkoutUrl: url, reconciliationRequired: true } }), 'blocked');
});
test('expired, cancelled, failed and successful attempts cannot reopen a consumed URL', () => {
  for (const status of ['EXPIRED', 'CANCELLED', 'FAILED', 'SUCCEEDED', 'UNKNOWN']) {
    assert.equal(stripeResumeDecision({ attempt: { status, checkoutUrl: url } }), 'blocked');
  }
});
test('rejects untrusted or missing Checkout URLs', () => {
  for (const checkoutUrl of [null, '', 'http://checkout.stripe.com/', 'https://checkout.stripe.com.evil.test/', 'https://evil.test/', 'https://user@checkout.stripe.com/']) {
    assert.equal(stripeResumeDecision({ attempt: { status: 'PENDING', checkoutUrl } }), 'blocked');
  }
});
