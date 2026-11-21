/*
 * UI presentation of the recorded workflow data. No action is invented from a
 * null blocker. Actor-specific labels are based on the stored blockingStep.
 * Unknown codes stay visible instead of being silently marked as completed.
 */
const statusCopy = Object.freeze({
  not_started: ['Not started', 'not-started'],
  draft: ['Draft', 'draft'],
  ready_for_student_review: ['Student review', 'student-review'],
  change_request_pending: ['Changes pending', 'changes-pending'],
  pending_approval: ['Awaiting approval', 'awaiting-approval'],
  awaiting_payment_choice: ['Payment choice', 'payment-choice'],
  deferred_to_next_installment: ['Payment deferred', 'payment-deferred'],
  ready_to_process: ['Ready to process', 'progress'],
  processed: ['Processed', 'complete'],
  reopened: ['Reopened', 'reopened'],
});



const stepCopy = Object.freeze({
  ADVISOR_DRAFT_REQUIRED: { text: 'Create draft', owner: 'Advisor', tone: 'action' },
  ADVISOR_REVIEW_REQUIRED: { text: 'Review draft', owner: 'Advisor', tone: 'action' },
  ADVISOR_CHANGE_REVIEW_REQUIRED: { text: 'Review changes', owner: 'Advisor', tone: 'action' },
  STUDENT_REVIEW_REQUIRED: { text: 'Awaiting Student Review', owner: 'Student', tone: 'waiting' },
  COORDINATOR_APPROVAL_REQUIRED: { text: 'Approve request', owner: 'Coordinator', tone: 'waiting' },
  PAYMENT_CHOICE_REQUIRED: { text: 'Choose payment', owner: 'Student', tone: 'waiting' },
  PROCESSING_REQUIRED: { text: 'Process schedule', owner: 'System', tone: 'progress' },
});

const fallbackCopy = Object.freeze({
  processed: { text: 'No action needed', owner: '', tone: 'complete' },
  ready_for_student_review: { text: 'Awaiting Student Review', owner: 'Student', tone: 'waiting' },
  pending_approval: { text: 'Await approval', owner: 'Coordinator', tone: 'waiting' },
  awaiting_payment_choice: { text: 'Choose payment', owner: 'Student', tone: 'waiting' },
  ready_to_process: { text: 'Await processing', owner: 'System', tone: 'progress' },
  deferred_to_next_installment: { text: 'Payment deferred', owner: '', tone: 'neutral' },
});

const readableCode = (code) => String(code).replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

export function workflowStatusView(status) {
  const normalized = String(status ?? '').trim().toLowerCase().replace(/[-\s]+/g, '_');
  const [label, tone] = statusCopy[normalized] ?? [normalized ? readableCode(normalized) : 'Unknown', 'neutral'];
  return { label, tone };
}

export function workflowNextStep(student, loggedInAdvisorId) {
  const code = String(student?.blockingStep ?? '').trim();
  const status = String(student?.workflowStatus ?? '').trim().toLowerCase();
  if (code && code.toLowerCase() !== 'none' && code.toLowerCase() !== 'null') {
    const action = stepCopy[code];
    if (action) {
      const mine = action.owner === 'Advisor' &&
        loggedInAdvisorId && student?.assignedAdvisorId === loggedInAdvisorId;
      return { ...action, owner: mine ? 'You' : action.owner, confirmed: true };
    }
    return { text: readableCode(code), owner: '', tone: 'neutral', confirmed: true };
  }
  const fallback = fallbackCopy[status];
  if (fallback) return { ...fallback, confirmed: false };
  return { text: 'No step recorded', owner: '', tone: 'muted', confirmed: false };
}

export function needsAdvisorAction(student, loggedInAdvisorId) {
  return Boolean(
    student?.blockingStep && stepCopy[student.blockingStep]?.owner === 'Advisor' &&
    (!loggedInAdvisorId || student.assignedAdvisorId === loggedInAdvisorId)
  );
}
