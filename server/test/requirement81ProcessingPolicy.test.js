import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAdvisingCanBeProcessed } from '../src/services/advisingProcessingPolicy.js';
const valid = { state: 'READY_FOR_STUDENT_REVIEW', valid: true, issueCount: 0, courseAssignmentCount: 1, issues: [] };
const check = (overrides = {}) => assertAdvisingCanBeProcessed({ validation: valid, pendingSlotChanges: 0,
  extraHoursRequests: [], ...overrides });
test('Req 81: valid ready schedule can process', () => assert.doesNotThrow(() => check()));
test('Req 81: draft and processed cannot process', () => {
  for (const state of ['DRAFT', 'PROCESSED']) assert.throws(() => check({ validation: { ...valid, state } }), { code: 'SCHEDULE_NOT_READY' });
});
test('Req 81: empty and invalid schedule blocked', () => {
  assert.throws(() => check({ validation: { ...valid, courseAssignmentCount: 0 } }), { code: 'SCHEDULE_INVALID' });
  assert.throws(() => check({ validation: { ...valid, valid: false, issueCount: 1, issues: [{ code: 'TIMETABLE_CLASH' }] } }), { code: 'SCHEDULE_INVALID' });
});
test('Req 81: any pending slot change blocks', () => {
  assert.throws(() => check({ pendingSlotChanges: 1 }), { code: 'PENDING_SLOT_CHANGE_REQUESTS' });
});
test('Req 81: active pending Coordinator decision blocks', () => {
  assert.throws(() => check({ extraHoursRequests: [{ requestStatus: 'SUBMITTED', coordinatorDecision: 'PENDING' }] }), { code: 'PENDING_EXTRA_HOURS_APPROVAL' });
});
test('Req 81: approved but unpaid or undecided blocks', () => {
  for (const settlementStatus of ['AWAITING_PAYMENT_CHOICE', 'PAYMENT_PENDING', 'FAILED']) {
    assert.throws(() => check({ extraHoursRequests: [{ requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus }] }), { code: 'UNRESOLVED_EXTRA_HOURS_PAYMENT' });
  }
});
test('Req 81: active payment-review hold blocks', () => {
  assert.throws(() => check({ extraHoursRequests: [{ requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'PAID', paymentReviewRequired: true }] }), { code: 'EXTRA_HOURS_PAYMENT_REVIEW' });
});
test('Req 81: paid/deferred/withdrawn/rejected do not block', () => {
  check({ extraHoursRequests: [
    { requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'PAID' },
    { requestStatus: 'SUBMITTED', coordinatorDecision: 'APPROVED', settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT' },
    { requestStatus: 'WITHDRAWN', coordinatorDecision: 'PENDING' },
    { requestStatus: 'SUBMITTED', coordinatorDecision: 'REJECTED' },
  ] });
});
