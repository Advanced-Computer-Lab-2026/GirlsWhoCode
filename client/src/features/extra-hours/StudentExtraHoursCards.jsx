import { ArrowRight, CreditCard } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { Card } from '../../components/ui/card.jsx';
import { ExtraHoursConfirmationDownload } from './ExtraHoursConfirmationDownload.jsx';
import { RequestBadge, RequestEmpty, RequestLink } from './ExtraHoursUI.jsx';
import { cairoDate } from './presentation.js';
import { studentStatus, studentCost, studentTerm, paymentTiming, studentPaymentLinks, studentRequestMessage, studentConfirmationAvailable } from './studentPresentation.js';

export function StudentExtraHoursCards({ items }) {
  if (!items.length) return <RequestEmpty title="No extra-hours requests yet"><p>No extra-hours requests were found for your account. Your Advisor can help you request additional hours.</p></RequestEmpty>;
  return <ul className="eh-student-requests">{items.map(item => {
    const links = studentPaymentLinks(item);
    const path = `/student/extra-hours/${encodeURIComponent(item.requestId)}`;
    return <li key={item.requestId}><Card className="eh-student-card">
      <div className="eh-student-card-heading"><div><p className="eh-student-kicker">Academic term</p><h2>Extra-Hours Request — {studentTerm(item.term)}</h2></div><RequestBadge value={studentStatus(item.requestStatus)} /></div>
      <dl className="eh-student-card-summary">
        <div><dt>Requested extra hours</dt><dd className="eh-student-hours">{item.requestedHours} <span>{item.requestedHours === 1 ? 'hour' : 'hours'}</span></dd></div>
        <div><dt>Approved total cost</dt><dd className="eh-student-price">{studentCost(item.approvedAmount)}</dd></div>
        <div><dt>Coordinator decision</dt><dd><RequestBadge value={studentStatus(item.coordinatorDecision)} /></dd></div>
        <div><dt>Settlement status</dt><dd><RequestBadge value={studentStatus(item.settlementStatus)} /></dd></div>
        <div><dt>Payment timing</dt><dd>{paymentTiming(item.paymentChoice)}</dd></div>
        {item.submittedAt && <div><dt>Submitted · Cairo time</dt><dd>{cairoDate(item.submittedAt)}</dd></div>}
      </dl>
      <p className="eh-student-request-message">{studentRequestMessage(item)}</p>
      <div className="eh-student-card-actions">
        <RequestLink to={`${path}/history`}>View status and decision history</RequestLink>
        {studentConfirmationAvailable(item.requestStatus, item.coordinatorDecision, item.settlementStatus, item.paymentReviewRequired) && <ExtraHoursConfirmationDownload requestId={item.requestId} paid={item.settlementStatus === 'PAID'} />}
        {item.coordinatorDecision === 'APPROVED' ? <RequestLink to={path}>View Request Details <ArrowRight size={14} aria-hidden="true" /></RequestLink> : <Button variant="outline" disabled>View Request Details</Button>}
        {links.choice && <RequestLink primary to={`${path}/payment-choice`}><CreditCard size={14} aria-hidden="true" />{item.choiceConfirmed ? 'View payment timing' : 'Choose Pay Now / Pay Later'}</RequestLink>}
        {links.deferral && <RequestLink to={`${path}/deferred-payment`}>Review Pay Later installment <ArrowRight size={14} aria-hidden="true" /></RequestLink>}
        {item.requestStatus === 'SUBMITTED' && item.coordinatorDecision === 'APPROVED' && item.paymentChoice === 'PAY_NOW'
          && ['PAYMENT_PENDING', 'PAID'].includes(item.settlementStatus) && <RequestLink to={`${path}/pay-now`}>Review Pay Now payment</RequestLink>}
      </div>
    </Card></li>;
  })}</ul>;
}
