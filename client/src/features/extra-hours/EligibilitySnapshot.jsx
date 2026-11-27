import { eligibilityEvidence } from './eligibilityPresentation.js';

export function EligibilitySnapshot({ eligibility, pending, headingIcon, showPolicyNote = true }) {
  const checks = eligibility?.checks ?? (eligibility && typeof eligibility === 'object' && !('checks' in eligibility) ? eligibility : {});
  const { fields, complete, policyNote } = eligibilityEvidence(checks);
  return <section className="eh-eligibility space-y-2" aria-labelledby="eligibility-snapshot-heading">
    <h2 id="eligibility-snapshot-heading" className={`eh-section-title${headingIcon ? ' ceh-title-with-icon' : ''}`}>{headingIcon}Eligibility snapshot</h2>
    {!complete && <p className="text-sm text-muted-foreground">{fields.length > 0
      ? 'Only partial eligibility evidence was recorded for this request. The available academic information is shown below; a complete eligibility snapshot is not available.'
      : 'Detailed eligibility information was not recorded for this request.'}</p>}
    <p className="text-xs text-muted-foreground">Stored eligibility evidence from submission or the latest approval check. This is not a current eligibility assessment.</p>
    {typeof eligibility?.eligible === 'boolean' && <p className="eh-check-result">Recorded eligibility result: {eligibility.eligible ? 'Eligible' : 'Not eligible'}</p>}
    {fields.length > 0 && <dl className="eh-check-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>}
    {showPolicyNote && policyNote && <p className="text-xs text-muted-foreground mt-2 italic">{policyNote}</p>}
    {pending && <p className="text-xs text-muted-foreground">Eligibility and costs are checked again when you approve.</p>}
  </section>;
}
