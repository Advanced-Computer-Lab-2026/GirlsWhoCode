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

// Combined Progress + Blocking Step badge
export default function WorkflowBadge({ student, scope }) {
  const view = workflowStatusView(student.workflowStatus);
  const action = workflowNextStep(student);

  const owner =
    action.owner === 'Advisor' && scope === 'mine'
      ? 'You'
      : action.owner;

  // Read the actual recorded blocking step.
  const recordedBlockingStep = student.blockingStep;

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
      title={`Scheduling status: ${view.label}. Recorded blocking step: ${displayBlockingStep(student.blockingStep)}${action.confirmed ? '' : '. Next step inferred from workflow status or no step recorded.'}${owner ? ` Next action owner: ${owner}.` : ''}`}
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