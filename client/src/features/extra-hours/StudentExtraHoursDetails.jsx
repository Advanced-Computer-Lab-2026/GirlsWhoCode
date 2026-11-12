import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { RequestHeader, RequestBadge, RequestLink } from './ExtraHoursUI.jsx';
import { ExtraHoursItems } from './ExtraHoursItems.jsx';
import { CoordinatorResponse } from './DecisionFeedback.jsx';
import { money, cairoDate, displayStatus } from './presentation.js';
import { studentCoordinatorNote, studentTerm, studentRequestMessage, studentConfirmationAvailable } from './studentPresentation.js';
import './student-extra-hours.css';

export function StudentExtraHoursDetails({ resource }) {
  const request = resource.data?.data;
  const canChoose = request?.requestStatus === 'submitted' && request?.coordinatorDecision === 'approved' && request?.settlementStatus === 'awaiting_payment_choice';
  const recorded = request && { ...request, responseNote: studentCoordinatorNote(request.responseNote) };
  return <section className="extra-hours eh-student eh-student-details space-y-4" aria-busy={resource.loading}>
    <RequestHeader eyebrow="Academic Scheduling / Extra Hours" title="Extra-Hours Request Details" subtitle={request ? studentTerm(request.termLabel) : 'Review your request, course charges and decision.'} backButton back="/student/extra-hours" backLabel="Back to My Extra-Hours Requests" action={<Button variant="outline" disabled={resource.loading} onClick={resource.retry}>{resource.loading ? 'Refreshing…' : 'Refresh Request'}</Button>} />
    {resource.loading ? <div className="eh-student-loading" role="status">Loading request details…</div> : resource.error ? <div role="alert" className="eh-student-error"><p>{resource.error}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={resource.retry}>Try again</Button><RequestLink to="/student/extra-hours"><ArrowLeft size={14} aria-hidden="true" /> My requests</RequestLink></div></div> : <>
      <section className="eh-student-overview" aria-label="Request overview">
        <div className="eh-student-overview-heading"><div><p className="eh-student-kicker">Request overview</p><h2>{request.requestedHours} extra {request.requestedHours === 1 ? 'hour' : 'hours'} requested</h2></div><div><span>Approved total</span><strong>{money(request.approvedAmountPiasters)}</strong></div></div>
        <dl className="eh-student-overview-grid">{[
          ['Student', <>{request.studentName ?? 'Student'}<span className="eh-student-secondary">{request.studentNumber}</span></>],
          ['Requesting Advisor', request.requestingAdvisor?.name ?? 'Unavailable'], ['Academic term', studentTerm(request.termLabel)],
          ['Submitted · Cairo time', cairoDate(request.submittedAt)], ['Request status', <RequestBadge value={request.requestStatus} />],
          ['Coordinator decision', <RequestBadge value={request.coordinatorDecision} />], ['Settlement status', <RequestBadge value={request.settlementStatus} />],
          ['Settlement option', displayStatus(request.settlementOption)],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>
      <section className="eh-student-charges"><div className="eh-student-section-heading"><h2>Course charges</h2><span>All amounts in EGP</span></div><ExtraHoursItems courses={request.requestedCourses} total={request.totalAmountPiasters} /></section>
      <div className="eh-student-decision-grid">
        {(request.responseNote || ['approved', 'rejected'].includes(request.coordinatorDecision)) && <CoordinatorResponse request={recorded} />}
        <section className="eh-student-payment" aria-label="Payment status">
          {studentConfirmationAvailable(request.requestStatus, request.coordinatorDecision, request.settlementStatus, request.paymentReviewRequired) && <RequestLink to={`/student/extra-hours/${request.id}/confirmation`}>View or download confirmation <ArrowRight size={14} aria-hidden="true" /></RequestLink>}<div className="eh-payment-heading"><h2>Payment status</h2><RequestBadge value={request.settlementStatus} /></div>
          <p>{studentRequestMessage({ requestStatus: request.requestStatus.toUpperCase(), coordinatorDecision: request.coordinatorDecision.toUpperCase(), settlementStatus: request.settlementStatus?.toUpperCase(), paymentReviewRequired: request.paymentReviewRequired })}</p>
          {canChoose && <RequestLink primary to={`/student/extra-hours/${request.id}/payment-choice`}>Choose payment option</RequestLink>}
          {request.requestStatus === 'submitted' && request.coordinatorDecision === 'approved' && request.paymentChoice === 'pay_now'
            && ['payment_pending', 'paid'].includes(request.settlementStatus) && <RequestLink to={`/student/extra-hours/${request.id}/pay-now`}>Review Pay Now payment</RequestLink>}
          {canChoose && <p className="eh-student-secondary">Choose Pay Now or payment with your next university installment. Extra hours require confirmed settlement.</p>}
        </section>
      </div>
      <ExtraHoursHistory request={request} />
      <RequestLink to="/student/extra-hours">All my requests <ArrowRight size={14} aria-hidden="true" /></RequestLink>
    </>}
  </section>;
}
