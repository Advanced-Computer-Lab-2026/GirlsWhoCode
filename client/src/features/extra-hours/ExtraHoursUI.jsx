import { eligibilityEvidence } from './eligibilityPresentation.js';
import { ArrowLeft, FileClock, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '../../components/ui/button-variants.js';
import { displayStatus } from './presentation.js';

export function RequestLink({ to, children, primary = false, className = '', ...props }) {
  return <Link to={to} className={`${buttonVariants({ variant: primary ? 'default' : 'outline', size: 'sm' })} ${className}`} {...props}>{children}</Link>;
}

export function RequestHeader({ title, subtitle, back, action, backButton = false, backLabel, eyebrow = 'Academic scheduling / Extra hours' }) {
  return <header className="eh-header">
    {back && <Link className={backButton ? `${buttonVariants({ variant: 'outline', size: 'sm' })} eh-back-button` : 'eh-back'} to={back}>
      <ArrowLeft size={14} aria-hidden="true" />
      <span>{backLabel ?? (backButton ? 'Back to Extra-Hours Requests' : 'Extra-hours requests')}</span>
    </Link>}
    <div className="eh-header-row"><div><p className="eh-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="eh-subtitle">{subtitle}</p></div>{action}</div>
  </header>;
}

export function RequestBadge({ value }) {
  const tone = ['approved', 'paid', 'succeeded'].includes(value) ? 'success' : ['rejected', 'failed'].includes(value) ? 'danger' : ['pending', 'submitted', 'awaiting_payment_choice', 'payment_pending'].includes(value) ? 'pending' : 'neutral';
  return <span data-request-status={String(value ?? "").toUpperCase()} className={`eh-badge eh-badge--${tone}`}>{displayStatus(value)}</span>;
}

export function RequestEmpty({ title, children }) {
  return <div className="eh-empty"><FileClock size={28} aria-hidden="true" /><h2>{title}</h2><div>{children}</div></div>;
}

export function NewRequestLink() {
  return (
    <RequestLink to="/advisor/students" primary className="eh-new-request">
      <Plus aria-hidden="true" />
      New request
    </RequestLink>
  );
}

export function EligibilityChecks({ checks, eligible }) {
  const { fields } = eligibilityEvidence(checks);
  return <><p className="text-xs text-muted-foreground">Current eligibility preview · Submission checks the selected courses again.</p><p className="eh-check-result">{eligible === true ? 'Eligibility checks passed' : eligible === false ? 'Eligibility checks need attention' : 'Eligibility will be verified on submission'}</p><dl className="eh-check-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>;
}

export function RequestHistoryNotice({ request }) {
  if (request.coordinatorDecision !== 'approved' || (request.requestStatus === 'submitted' && !['cancelled', 'refunded'].includes(request.settlementStatus))) return null;
  return <p className="rounded-md bg-muted p-3 text-sm">Historical approved request · Request: {displayStatus(request.requestStatus)}. Settlement: {displayStatus(request.settlementStatus)}. Retained for your records; this approval does not grant usable extra hours.</p>;
}

export function RequestLifecycle({ request }) {
  return <dl className="eh-lifecycle"><div><dt>Coordinator decision</dt><dd><RequestBadge value={request.coordinatorDecision} /></dd></div><div><dt>Request status</dt><dd><RequestBadge value={request.requestStatus} /></dd></div></dl>;
}
