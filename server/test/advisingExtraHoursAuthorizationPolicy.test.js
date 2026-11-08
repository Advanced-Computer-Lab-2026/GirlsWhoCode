import test from 'node:test';
import assert from 'node:assert/strict';
import { selectExtraHoursAuthorization as select } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';;
const base = { _id: 'request1', requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'PAID', requestedHours: 4, requestedCourses: [{ courseId: 'course1', requestedHours: 4 }] };
const args = { requests: [base], courseId: 'course1', courseCreditHours: 4, selectedHours: 23, standardAllowedHours: 21 };
test('accepts settled course-specific request with sufficient hours', () => assert.equal(select(args)?.requestId, 'request1'));
test('rejects cancelled requests', () => assert.equal(select({ ...args, requests: [{ ...base, requestStatus: 'CANCELLED' }] }), null));
test('rejects pending payment', () => assert.equal(select({ ...args, requests: [{ ...base, settlementStatus: 'PAYMENT_PENDING' }] }), null));
test('rejects unrelated course', () => assert.equal(select({ ...args, courseId: 'course2' }), null));
test('rejects insufficient approved hours', () => assert.equal(select({ ...args, selectedHours: 26 }), null));
test('rejects a consumed request', () => assert.equal(select({ ...args, alreadyUsedRequestIds: ['request1'] }), null));
test('accepts deferred settlement', () => assert.equal(select({ ...args, requests: [{ ...base, settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT' }] })?.requestId, 'request1'));

for (const settlementStatus of ['NOT_STARTED', 'AWAITING_PAYMENT_CHOICE', 'PAYMENT_PENDING', 'FAILED', 'CANCELLED', 'REFUNDED']) {
  test(`confirmed Pay Now without verified settlement ${settlementStatus} grants no course/hour authorization`, () => {
    assert.equal(select({ ...args, requests: [{ ...base, settlementStatus,
      paymentChoice: 'PAY_NOW', paymentChoiceConfirmedAt: new Date() }] }), null);
  });
}
