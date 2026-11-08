import test from 'node:test';
import assert from 'node:assert/strict';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

// Pure consumer-policy tests. These do not simulate or prove installment posting.
const request = { _id: 'request', requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED',
  paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), requestedHours: 2,
  requestedCourses: [{ courseId: 'course', requestedHours: 2 }] };
const select = overrides => selectExtraHoursAuthorization({ requests: [{ ...request, ...overrides }],
  courseId: 'course', courseCreditHours: 2, selectedHours: 26, standardAllowedHours: 24 });
for (const settlementStatus of ['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAYMENT_PENDING', 'FAILED', 'CANCELLED', 'REFUNDED']) {
  test(`Pay Later alone with ${settlementStatus} grants no authorization`, () => assert.equal(select({ settlementStatus }), null));
}
test('existing authorization consumes a recorded deferred status with matching course and hours', () => {
  assert.equal(select({ settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT' }).requestId, 'request');
  for (const overrides of [{ requestStatus: 'CANCELLED' }, { coordinatorDecision: 'REJECTED' },
    { requestedHours: 1 }, { requestedCourses: [{ courseId: 'other', requestedHours: 2 }] }]) {
    assert.equal(select({ settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT', ...overrides }), null);
  }
});
