
import { Check } from 'lucide-react';

const DEFAULT_STEPS = [
  'Review Requirements',
  'Build Plan',
  'Validate Plan',
  'Review & Submit',
  'Coordinator Review',
];

export default function GraduationPlanStepper({
  steps = DEFAULT_STEPS,
  currentStep = 0,
  completedSteps = [],
  className = '',
}) {
  const allComplete =
    steps.length > 0 &&
    steps.every((_, index) => completedSteps.includes(index));

  return (
    <section
      className={`student-overview-card ${className}`}
      aria-label="Graduation planning progress"
    >
      <header className="student-overview-progress-header">
        <h2>Graduation Planning Progress</h2>
        <span className="student-overview-progress-term">
          {allComplete
            ? 'Complete'
            : `Step ${currentStep + 1} of ${steps.length}`}
        </span>
      </header>

      <ol className="student-overview-progress">
        {steps.map((label, index) => {
          const complete = completedSteps.includes(index);
          const current = !allComplete && index === currentStep;

          return (
            <li
              key={label}
              data-state={
                complete
                  ? 'complete'
                  : current
                    ? 'current'
                    : 'upcoming'
              }
              aria-current={current ? 'step' : undefined}
            >
              <span aria-hidden="true">
                {complete ? <Check size={16} /> : index + 1}
              </span>

              <strong>{label}</strong>

              <small>
                {complete
                  ? 'Complete'
                  : current
                    ? 'Current'
                    : 'Upcoming'}
              </small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
