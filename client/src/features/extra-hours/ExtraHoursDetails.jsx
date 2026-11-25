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
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AdvisorPageHeader from '../../components/advising/AdvisorPageHeader.jsx';
import { buttonVariants } from '../../components/ui/button-variants.js';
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
  const [noticeContainer, setNoticeContainer] = useState(null);
  const request = resource.data?.data;
  const canDecide = role === 'coordinator' && request?.coordinatorDecision === 'pending' && request?.requestStatus === 'submitted' && request?.settlementStatus === 'not_started';
  if (role === 'student') return <StudentExtraHoursDetails resource={resource} />;
  return <>
    {role === 'coordinator' && <div className="mb-6">
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Extra-hours request"
        description="Review the student, course charges and Coordinator response."
        action={<Link to={pendingReturn ?? '/coordinator/extra-hours'} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <ArrowLeft aria-hidden="true" />
          {pendingReturn ? 'Back to Pending Work' : 'Back to Extra-Hours Requests'}
        </Link>}
      />
    </div>}
    {role === 'coordinator' && <div ref={setNoticeContainer} className="ceh-coordinator ceh-decision-notice-slot" />}
    <section className={`extra-hours eh-request-details space-y-4 ${role === 'coordinator' ? 'ceh-coordinator' : ''}`}>
    {role !== 'coordinator' && <RequestHeader title="Extra-hours request" subtitle="Review the student, course charges and Coordinator response." backButton back={pendingReturn ?? `/${role}/extra-hours`} backLabel={pendingReturn ? 'Back to Pending Work' : undefined} />}
    {saved && saved.requestId === requestId && <DecisionConfirmation decision={saved.decision} />}
    {resource.loading ? <p role="status">Loading request...</p> : resource.error ? <div role="alert" className="text-destructive"><p>{resource.error}</p><Button variant="outline" onClick={resource.retry}>Try again</Button></div> : role === 'coordinator' ? <CoordinatorExtraHoursReview key={requestId} request={request} canDecide={canDecide} noticeContainer={noticeContainer}>
      {canDecide && <DecisionForm key={request.updatedAt} request={request} onSaved={decision => { setSaved({ requestId, decision }); resource.retry(); }} />}
    </CoordinatorExtraHoursReview> : <>
      <dl className="eh-metadata">
        {[
          ['Student', `${request.studentName ?? 'Student'} · ${request.studentNumber ?? 'Unavailable'}`], ['Requesting Advisor', request.requestingAdvisor.name ?? 'Unavailable'], ['Term', request.termLabel ?? 'Unavailable'],
          ['Submitted', cairoDate(request.submittedAt)], ['Request status', <RequestBadge key="requestStatus" value={request.requestStatus} />], ['Coordinator decision', <RequestBadge key="coordinatorDecision" value={request.coordinatorDecision} />], ['Settlement status', <RequestBadge key="settlementStatus" value={request.settlementStatus} />],
          ['Settlement option', displayStatus(request.settlementOption)], ['Requested hours', request.requestedHours], ['Approved total', money(request.approvedAmountPiasters)],
        ].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
      </dl>
      <h2 className="eh-section-title">Course charges</h2><ExtraHoursItems courses={request.requestedCourses} total={request.totalAmountPiasters} />
      {role !== 'student' && <EligibilitySnapshot eligibility={request.eligibility} pending={request.coordinatorDecision === 'pending' && request.requestStatus === 'submitted'} />}
      {canDecide && <DecisionForm key={request.updatedAt} request={request} onSaved={decision => { setSaved({ requestId, decision }); resource.retry(); }} />}
      {(request.responseNote || ['approved', 'rejected'].includes(request.coordinatorDecision)) && <CoordinatorResponse request={request} />}
      <PaymentStatus request={request} />
      <ExtraHoursHistory request={request} />
      {role === 'advisor' && <ExtraHoursWithdrawal key={request.updatedAt} request={request} onSaved={resource.retry} />}
    </>}
  </section>
  </>;
}
