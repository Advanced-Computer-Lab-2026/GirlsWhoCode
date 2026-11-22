import { displayBlockingStep } from '@/features/advising-directory/presentation.js';
import { workflowNextStep, workflowStatusView } from '@/features/advising-directory/workflowGuidance.js';

// Combined Progress + Next Action badge
export default function WorkflowBadge({ student, scope }) {
  const view = workflowStatusView(student.workflowStatus);
  const action = workflowNextStep(student);

  const owner =
    action.owner === 'Advisor' && scope === 'mine'
      ? 'You'
      : action.owner;

  const nextAction =
    action.text === 'No action needed'
      ? 'No action'
      : action.text === 'No step recorded'
        ? 'No step recorded'
        : action.text;

  const hasBlockingStep = Boolean(student.blockingStep) && nextAction !== 'No step recorded';

  return (
    <span
      className={`acl-workflow-badge acl-workflow-state--${view.tone}`}
      data-workflow-label={view.label}
      title={hasBlockingStep
        ? `Scheduling status: ${view.label}. Recorded blocking step: ${displayBlockingStep(student.blockingStep)}${action.confirmed ? '' : '. Next step inferred from workflow status or no step recorded.'}${owner ? ` Next action owner: ${owner}.` : ''}`
        : `Scheduling status: ${view.label}.`}
    >
      <span className="acl-workflow-badge-title">
        {view.label}
      </span>

      {hasBlockingStep && (
        <span className="acl-workflow-badge-subtitle">
          {nextAction}
        </span>
      )}
    </span>
  );
}
