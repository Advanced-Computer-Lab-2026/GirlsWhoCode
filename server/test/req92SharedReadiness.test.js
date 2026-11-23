import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedDeferralReadiness } from '../src/services/req92SharedReadiness.js';
const installment = { status: 'READY', installmentAvailable: true, blockingReasons: [], installmentReference: 'BILL-1' };
test('valid ready installment stays confirmable in activated runtime', () => {
  const value = sharedDeferralReadiness(installment, { payLater: true });
  assert.equal(value.status, 'READY'); assert.equal(value.readyForConfirmation, true);
  assert.equal(value.confirmationEnabled, true); assert.deepEqual(value.blockingReasons, []);
});
test('known valid installment is not represented as missing when execution is disabled', () => {
  const value = sharedDeferralReadiness(installment, { payLater: false });
  assert.equal(value.installmentAvailable, true); assert.equal(value.status, 'BLOCKED');
  assert.equal(value.readyForConfirmation, false); assert.equal(value.confirmationEnabled, false);
  assert.equal(value.blockingReasons[0].code, 'DEFERRAL_EXECUTION_NOT_ENABLED');
});
test('business blockers prevent confirmation even with an installment', () => {
  const value = sharedDeferralReadiness({ ...installment, status: 'INELIGIBLE', blockingReasons: [{ code: 'PAYMENT_REVIEW_REQUIRED', message: 'Review required' }] }, { payLater: true });
  assert.equal(value.readyForConfirmation, false); assert.equal(value.status, 'INELIGIBLE');
});
test('missing installment never becomes ready', () => {
  const value = sharedDeferralReadiness({ status: 'BLOCKED', installmentAvailable: false, blockingReasons: [] }, { payLater: true });
  assert.equal(value.readyForConfirmation, false);
});
test('existing legacy BLOCKED with only execution guard becomes ready when enabled', () => {
  const value = sharedDeferralReadiness({ status: 'BLOCKED', installmentAvailable: true, blockingReasons: [{ code: 'DEFERRAL_EXECUTION_NOT_ENABLED', message: 'disabled' }] }, { payLater: true });
  assert.equal(value.status, 'READY'); assert.equal(value.readyForConfirmation, true);
});
