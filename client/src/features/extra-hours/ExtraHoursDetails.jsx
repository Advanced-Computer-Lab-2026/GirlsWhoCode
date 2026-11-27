import { ExtraHoursReadSkeleton } from './ExtraHoursReadSkeletons.jsx';
import { DecisionForm } from './DecisionForm.jsx';
import { CoordinatorExtraHoursReview } from './CoordinatorExtraHoursReview.jsx';
import { usePendingWorkReturn } from '../student-management/usePendingWorkReturn.js';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { ExtraHoursWithdrawal } from './ExtraHoursWithdrawal.jsx';
import { StudentExtraHoursDetails } from './StudentExtraHoursDetails.jsx';
import { PaymentStatus } from './PaymentStatus.jsx';
import { CoordinatorResponse, DecisionConfirmation } from './DecisionFeedback.jsx';
import { EligibilitySnapshot } from './EligibilitySnapshot.jsx';
import { RequestHeader, RequestBadge } from './ExtraHoursUI.jsx';
import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Breadcrumbs } from '../../components/Breadcrumbs.jsx';
import { getExtraHours } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { ExtraHoursItems } from './ExtraHoursItems.jsx';
import { displayStatus, cairoDate, money } from './presentation.js';


export function ExtraHoursDetails({ role }) {
  const { requestId } = useParams();
  const pendingOrigin = usePendingWorkReturn();
  const pendingReturn = role === 'coordinator' ? pendingOrigin : null;
  const loader = useCallback(signal => getExtraHours(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  const [saved, setSaved] = useState(null);
  const request = resource.data?.data;
  const canDecide = role === 'coordinator' && request?.coordinatorDecision === 'pending' && request?.requestStatus === 'submitted' && request?.settlementStatus === 'not_started';
  if (role === 'student') return <StudentExtraHoursDetails resource={resource} />;
  return <>
    <Breadcrumbs className="mb-4" items={[
      { label: pendingReturn ? 'Pending work' : 'Extra-hours requests', to: pendingReturn ?? `/${role}/extra-hours` },
      { label: 'Request details' },
    ]} />
    <section className="extra-hours eh-request-details space-y-4 ceh-coordinator">
      {saved && saved.requestId === requestId && <DecisionConfirmation decision={saved.decision} />}
      {resource.loading ? (
        <ExtraHoursReadSkeleton />
      ) : resource.error ? (
        <div role="alert" className="text-destructive">
          <p>{resource.error}</p>
          <Button variant="outline" onClick={resource.retry}>Try again</Button>
        </div>
      ) : (
        <CoordinatorExtraHoursReview key={requestId} request={request} canDecide={canDecide} role={role}>
          {canDecide && <DecisionForm key={request.updatedAt} request={request} onSaved={decision => { setSaved({ requestId, decision }); resource.retry(); }} />}
          {role === 'advisor' && <ExtraHoursWithdrawal key={request.updatedAt} request={request} onSaved={resource.retry} />}
        </CoordinatorExtraHoursReview>
      )}
    </section>
  </>;
}
