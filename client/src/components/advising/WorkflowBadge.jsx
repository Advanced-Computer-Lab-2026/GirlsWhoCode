import { displayBlockingStep } from '@/features/advising-directory/presentation.js';
import {
  workflowNextStep,
  workflowStatusView,
} from '@/features/advising-directory/workflowGuidance.js';
import './WorkflowBadge.css';

// Presentation-only labels.
// These do not modify the actual blocking-step values.
const blockingStepLabels = Object.freeze({
  ADVISOR_DRAFT_REQUIRED: 'Schedule creation',
  ADVISOR_REVIEW_REQUIRED: 'Draft review',
  ADVISOR_CHANGE_REVIEW_REQUIRED: 'Review changes',
  STUDENT_REVIEW_REQUIRED: 'Student confirmation',
  COORDINATOR_APPROVAL_REQUIRED: 'Coordinator decision',
  PAYMENT_CHOICE_REQUIRED: 'Settlement choice',
  PROCESSING_REQUIRED: 'Schedule finalization',
  SWAP_MATCH_REQUIRED: 'Swap matching',
});

const displayStatus = value =>
  value
    ? String(value)
        .replaceAll('_', ' ')
        .replace(/^./, c => c.toUpperCase())
    : '';

// Combined Progress + Blocking Step badge
export default function WorkflowBadge({ student, request, scope }) {
  const target = request ?? student;
  const isRequest = Boolean(
    request ||
    (target && !target.workflowStatus && (target.coordinatorDecision || target.requestStatus))
  );

  if (isRequest) {
    const requestStatus = String(target?.requestStatus ?? '').trim().toLowerCase();
    const decision = String(target?.coordinatorDecision ?? '').trim().toLowerCase();
    const settlement = String(target?.settlementStatus ?? '').trim().toLowerCase();

    let title = 'Unknown';
    let subtitle = 'No blocker';
    let tone = 'neutral';

    if (requestStatus && requestStatus !== 'submitted') {
      if (requestStatus === 'cancelled') {
        title = 'Cancelled';
        tone = 'reopened';
        subtitle = decision
          ? `Coordinator decision: ${displayStatus(decision)}`
          : 'Cancelled';
      } else if (requestStatus === 'withdrawn') {
        title = 'Withdrawn';
        tone = 'neutral';
        subtitle = decision
          ? `Coordinator decision: ${displayStatus(decision)}`
          : 'Withdrawn';
      } else {
        title = displayStatus(requestStatus);
        tone = 'neutral';
        subtitle = decision
          ? `Coordinator decision: ${displayStatus(decision)}`
          : 'No blocker';
      }
    } else {
      if (decision === 'approved') {
        title = 'Approved';
        tone = 'complete';
        if (settlement === 'awaiting_payment_choice') {
          subtitle = 'Settlement choice';
        } else if (
          settlement === 'deferred_to_next_installment' ||
          target?.settlementOption === 'deferred'
        ) {
          subtitle = 'Payment deferred';
        } else if (settlement === 'refunded') {
          subtitle = 'Refunded';
          tone = 'reopened';
        } else {
          subtitle = 'No blocker';
        }
      } else if (decision === 'rejected') {
        title = 'Rejected';
        tone = 'neutral';
        subtitle = 'No blocker';
      } else if (decision === 'pending' || !decision) {
        title = 'Pending';
        tone = 'awaiting-approval';
        subtitle = 'Coordinator decision';
      } else {
        title = displayStatus(decision);
        tone = 'neutral';
        subtitle = 'No blocker';
      }
    }

    if (target?.blockingStep) {
      const normalizedStep = String(target.blockingStep).trim().toUpperCase();
      subtitle = blockingStepLabels[normalizedStep] ?? displayBlockingStep(target.blockingStep);
    }

    return (
      <span
        className={`acl-workflow-badge acl-workflow-state--${tone}`}
        data-workflow-label={title}
        title={`Request status: ${title}. ${subtitle ? `Next step: ${subtitle}.` : ''}`}
      >
        <span className="acl-workflow-badge-title">
          {title}
        </span>
        <span className="acl-workflow-badge-subtitle">
          {subtitle}
        </span>
      </span>
    );
  }

  // Standard student directory workflow badge
  const view = workflowStatusView(student?.workflowStatus);
  const action = workflowNextStep(student);

  const owner =
    action.owner === 'Advisor' && scope === 'mine'
      ? 'You'
      : action.owner;

  // Read the actual recorded blocking step.
  const recordedBlockingStep = student?.blockingStep;

  const normalizedBlockingStep = String(
    recordedBlockingStep ?? ''
  )
    .trim()
    .toUpperCase();

  // Presentation only: never infer a blocker from the status.
  const blockingStepLabel =
    recordedBlockingStep === null
      ? 'No blocker'
      : !normalizedBlockingStep
        ? 'None recorded'
        : blockingStepLabels[normalizedBlockingStep] ??
          displayBlockingStep(recordedBlockingStep);

  return (
    <span
      className={`acl-workflow-badge acl-workflow-state--${view.tone}`}
      data-workflow-label={view.label}
      title={`Scheduling status: ${view.label}. Recorded blocking step: ${displayBlockingStep(student?.blockingStep)}${action.confirmed ? '' : '. Next step inferred from workflow status or no step recorded.'}${owner ? ` Next action owner: ${owner}.` : ''}`}
    >
      <span className="acl-workflow-badge-title">
        {view.label}
      </span>

      <span className="acl-workflow-badge-subtitle">
        {blockingStepLabel}
      </span>
    </span>
  );
}
