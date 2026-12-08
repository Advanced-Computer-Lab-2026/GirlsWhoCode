import { ExtraHoursHistorySkeleton } from './ExtraHoursReadSkeletons.jsx';
import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { getExtraHoursHistory } from '../../api/extraHours.js';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { RequestBadge, RequestHeader } from './ExtraHoursUI.jsx';
import { Button } from '../../components/ui/button.jsx';
import { cairoDate, displayStatus } from './presentation.js';

export function ExtraHoursHistory({ request, hideStatusSummary = false }) {
  return <section className="space-y-4" aria-label="Status and decision history">
    <h2 className="eh-section-title">Status and decision history</h2>
    {!hideStatusSummary && <dl className="eh-metadata">{[['Request status', request.requestStatus], ['Coordinator decision', request.coordinatorDecision], ['Settlement status', request.settlementStatus]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd><RequestBadge value={value} /></dd></div>)}</dl>}
    {request.history?.length ? <ol className="space-y-4">{request.history.map((event, index) => <li key={index} className="rounded-lg border border-border p-4">
      <p className="font-medium">{displayStatus(event.eventType)} · {typeof event.value === 'string' ? displayStatus(event.value) : 'Recorded change'}</p>
      <p className="text-sm text-muted-foreground">{cairoDate(event.changedAt)} · Cairo time</p>
      <p className="text-sm whitespace-pre-wrap">{event.note}</p>
    </li>)}</ol> : <p>No recorded history is available.</p>}
  </section>;
}

export function StudentExtraHoursHistoryPage() {
  const { requestId } = useParams();
  const loader = useCallback(signal => getExtraHoursHistory(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  return <section className="extra-hours space-y-4">
    <RequestHeader title="Extra-hours request history" subtitle="Review the recorded decisions and payment status changes." backButton back="/student/extra-hours" backLabel="Back to Extra Hours" />
    {resource.loading ? <ExtraHoursHistorySkeleton /> : resource.error ? <div role="alert"><p>{resource.error}</p><Button variant="outline" onClick={resource.retry}>Try again</Button></div> : <ExtraHoursHistory request={resource.data.data} />}
  </section>;
}
