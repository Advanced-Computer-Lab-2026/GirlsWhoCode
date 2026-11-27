import test from 'node:test';
import assert from 'node:assert/strict';
import { workflowNextStep, workflowStatusView, needsAdvisorAction } from './workflowGuidance.js';
const mine = 'a'.repeat(24), other = 'b'.repeat(24);
test('actionable backend blocker codes use short, specific wording', () => {
  for (const [code, expected] of [
    ['ADVISOR_DRAFT_REQUIRED','Create draft'],
    ['ADVISOR_REVIEW_REQUIRED','Review draft'],
    ['ADVISOR_CHANGE_REVIEW_REQUIRED','Review changes'],
    ['STUDENT_REVIEW_REQUIRED','Awaiting Student Review'],
    ['COORDINATOR_APPROVAL_REQUIRED','Approve request'],
    ['PAYMENT_CHOICE_REQUIRED','Choose payment'],
    ['PROCESSING_REQUIRED','Process schedule'],
  ]) assert.equal(workflowNextStep({ blockingStep: code }).text,expected);
});
test('the current advisor receives ownership only for their own students', () => {
  assert.equal(workflowNextStep({ blockingStep:'ADVISOR_REVIEW_REQUIRED', assignedAdvisorId: mine },mine).owner,'You');
  assert.equal(workflowNextStep({ blockingStep:'ADVISOR_REVIEW_REQUIRED', assignedAdvisorId: other },mine).owner,'Advisor');
  assert.equal(needsAdvisorAction({ blockingStep:'ADVISOR_REVIEW_REQUIRED', assignedAdvisorId: other },mine),false);
  assert.equal(needsAdvisorAction({ blockingStep:'ADVISOR_REVIEW_REQUIRED', assignedAdvisorId: mine },mine),true);
});
test('null blockers never become imaginary urgent advisor work', () => {
  assert.deepEqual(workflowNextStep({ workflowStatus:'not_started', blockingStep:null }),{ text:'No step recorded', owner:'',tone:'muted',confirmed:false });
  assert.equal(workflowNextStep({ workflowStatus:'processed',blockingStep:null }).text,'No action needed');
  assert.equal(workflowNextStep({ workflowStatus:'ready_for_student_review', blockingStep:null }).text,'Awaiting Student Review');
  assert.equal(workflowNextStep({ workflowStatus:'draft',blockingStep:null }).owner,'');
});
test('new or unrecognized codes remain legible rather than invented', () => {
  assert.equal(workflowNextStep({ blockingStep:'schedule_validation' }).text,'Schedule Validation');
  assert.equal(workflowNextStep({ blockingStep:'schedule_validation' }).owner,'');
  assert.equal(workflowStatusView('ready_for_student_review').label,'Student review');
  assert.equal(workflowStatusView('processed').tone,'complete');
});
