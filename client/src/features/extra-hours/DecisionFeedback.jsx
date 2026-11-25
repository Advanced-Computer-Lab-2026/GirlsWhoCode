import { CircleCheck, CircleX } from 'lucide-react';
import { cairoDate } from './presentation.js';

export function DecisionConfirmation({ decision }) {
  const approved = decision === 'approved';
  const Icon = approved ? CircleCheck : CircleX;
  return <div role="status" className={`eh-decision-confirmation eh-decision-confirmation--${approved ? 'approved' : 'rejected'}`}><Icon size={17} aria-hidden="true" /><span>{approved ? 'Request approved successfully.' : 'Request rejected successfully.'}</span></div>;
}

export function CoordinatorResponse({ request, hideDecisionSummary = false }) {
  const approved = request.coordinatorDecision === 'approved';
  const rejected = request.coordinatorDecision === 'rejected';
  const Icon = rejected ? CircleX : CircleCheck;
  return <section className={`eh-response eh-response--${approved ? 'approved' : rejected ? 'rejected' : 'neutral'}`} aria-label="Coordinator response">
    <div className="eh-response-heading"><Icon size={19} aria-hidden="true" /><div><h2>{hideDecisionSummary ? 'Coordinator response' : approved ? 'Request approved' : rejected ? 'Request rejected' : 'Coordinator response'}</h2><p>Finalized decision · Read only</p></div></div>
    {request.responseNote && <p className="eh-response-note">{request.responseNote}</p>}
    <p className="eh-response-date">{request.respondedAt ? <time dateTime={request.respondedAt}>Decided {cairoDate(request.respondedAt)} · Cairo time</time> : 'Decision date not recorded'}</p>
  </section>;
}
