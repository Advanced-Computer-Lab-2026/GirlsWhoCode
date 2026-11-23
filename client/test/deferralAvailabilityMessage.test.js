import test from 'node:test';
import assert from 'node:assert/strict';
import { deferralAvailabilityMessage } from '../src/features/extra-hours-payment/deferralAvailabilityMessage.js';
test('distinguishes disabled execution from missing installment', () => {
  assert.match(deferralAvailabilityMessage({ installmentAvailable: true, confirmationEnabled: false }), /was found/);
  assert.match(deferralAvailabilityMessage({ installmentAvailable: false }), /no eligible upcoming installment/i);
});
test('displays real request blocker', () => {
  assert.equal(deferralAvailabilityMessage({ installmentAvailable: true, confirmationEnabled: true, blockingReasons: [{ code: 'PAYMENT_REVIEW_REQUIRED', message: 'Payment requires reconciliation.' }] }), 'Payment requires reconciliation.');
});
