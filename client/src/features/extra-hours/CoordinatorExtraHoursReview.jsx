import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/ui/button.jsx';
import DirectoryTabs from '../../components/advising/DirectoryTabs.jsx';
import { BookOpen, ShieldCheck, ClipboardCheck, CreditCard, AlertCircle } from 'lucide-react';
import { EligibilitySnapshot } from './EligibilitySnapshot.jsx';
import { CoordinatorResponse } from './DecisionFeedback.jsx';
import { PaymentStatus } from './PaymentStatus.jsx';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { displayStatus, money } from './presentation.js';
import './coordinator-extra-hours.css';

export function CoordinatorExtraHoursReview({ request, children, canDecide, noticeContainer }) {
  const [activeTab, setActiveTab] = useState(0);
  const visiblePanel = activeTab;
  const decisionPanelRef = useRef(null);
  function openDecision() {
    setActiveTab(2);
    requestAnimationFrame(() => decisionPanelRef.current?.focus());
  }
  const views = [
    { id: 0, label: 'Request details', icon: BookOpen },
    { id: 1, label: 'Eligibility', icon: ShieldCheck },
    { id: 2, label: canDecide ? 'Record decision' : 'Decision & response', icon: ClipboardCheck },
    { id: 3, label: 'Payment & activity', icon: CreditCard },
  ];
  const decisionNotice = canDecide && <section className="ceh-decision-required" aria-label="Decision required" role="status" aria-live="polite">
      <AlertCircle size={34} aria-hidden="true" />
      <div><h2>This request needs your decision</h2><p>Approve or reject this extra-hours request and add a response note to let the Advisor and student know why.</p></div>
      <Button type="button" onClick={openDecision}>Record decision</Button>
    </section>;
  return <div className="ceh-review ceh-review-organized ceh-tabbed-review">
    {noticeContainer === null ? null : noticeContainer ? createPortal(decisionNotice, noticeContainer) : decisionNotice}
    <section className="ceh-summary" aria-labelledby="ceh-student">
      <div><p className="ceh-label">Extra-hours request · Student</p><h2 id="ceh-student">{request.studentName ?? 'Student'}</h2><p className="ceh-secondary">{request.studentNumber ?? 'ID unavailable'} · {request.termLabel ?? 'Term unavailable'}</p>
      </div>
      <dl className="ceh-summary-numbers"><div><dt>Requested hours</dt><dd>{request.requestedHours}<span> extra {request.requestedHours === 1 ? 'hour' : 'hours'}</span></dd></div><div><dt>Requested total</dt><dd>{money(request.totalAmountPiasters)}</dd></div></dl>
    </section>
    {request.paymentReviewRequired && <p className="ceh-payment-review-notice" role="alert">Payment requires review. Extra-hours authorization is paused while the payment is being reviewed.</p>}
    <section className="ceh-review-workflow" aria-label={canDecide ? "Review request and record decision" : "Read-only request details"}>
      <div className="ceh-readonly-navigation">
        <DirectoryTabs views={views} selectedId={activeTab} onSelect={setActiveTab} label="Request information sections" variant="workspace" />
        <p className="ceh-help">{canDecide ? 'Open any section. Use Record decision to approve or reject this request.' : 'Read-only request record. The coordinator decision cannot be changed here.'}</p>
      </div>
      {/* Keep panels mounted so navigation preserves the response note and any in-flight decision. */}
      <div hidden={visiblePanel !== 0} className="ceh-step-panel" role="region" aria-label="Review request">
        <section className="ceh-card" aria-labelledby="ceh-courses">
          <div className="ceh-card-heading"><div><p className="ceh-label"><BookOpen size={16} aria-hidden="true" /> Request details</p><h2 id="ceh-courses">Courses & cost breakdown</h2><p className="ceh-section-description">Requested hours, the recorded rate, and the charge for each course.</p></div><span className="ceh-course-count">{request.requestedCourses.length} {request.requestedCourses.length === 1 ? 'course' : 'courses'}</span></div>
          <ul className="ceh-courses ceh-itemized-courses">{request.requestedCourses.map(course => <li key={course.courseId}>
            <div className="ceh-course-title"><span className="ceh-course-code">{course.courseCode ?? 'Course unavailable'}</span><h3>{course.name}</h3></div>
            <dl className="ceh-course-facts">
              <div><dt>Course credits</dt><dd>{course.creditHours ?? '—'}</dd></div>
              <div><dt>Category</dt><dd>{displayStatus(course.courseCategory)}</dd></div>
              <div><dt>Requested hours</dt><dd>{course.requestedHours}</dd></div>
              <div><dt>Price / hour</dt><dd>{money(course.pricePerHourPiasters)}</dd></div>
              <div className="ceh-course-subtotal"><dt>Subtotal</dt><dd>{money(course.amountPiasters)}</dd></div>
            </dl>
          </li>)}</ul>
          <div className="ceh-total"><span>Total requested</span><strong>{money(request.totalAmountPiasters)}</strong></div>
        </section>


      </div>
      <div ref={decisionPanelRef} tabIndex={-1} hidden={visiblePanel !== 2} className="ceh-step-panel" role="region" aria-label="Decision and response">
        <section className="ceh-card ceh-decision-card" data-decision-required={canDecide || undefined} aria-label="Decision">
          <div className="ceh-action-heading">{canDecide ? <AlertCircle size={24} aria-hidden="true" /> : <ClipboardCheck size={22} aria-hidden="true" />}<div><p>{canDecide ? 'Coordinator decision' : 'Recorded decision'}</p><h2>{canDecide ? 'Decision required' : 'Decision & response'}</h2></div></div>
          {canDecide ? children : (request.responseNote || ['approved', 'rejected'].includes(request.coordinatorDecision)) ? <CoordinatorResponse request={request} hideDecisionSummary /> : <><h2>No decision available</h2><p className="ceh-help">This request cannot be approved or rejected in its current state.</p></>}
        </section>
      </div>
      <div hidden={visiblePanel !== 1} className="ceh-step-panel" role="region" aria-label="Check eligibility">
        <section className="ceh-card ceh-evidence" aria-label="Academic eligibility review">
          <p className="ceh-label"><ShieldCheck size={16} aria-hidden="true" /> Eligibility evidence</p>
          <EligibilitySnapshot eligibility={request.eligibility} pending={canDecide} />
        </section>
      </div>
    <section hidden={activeTab !== 3} className="ceh-supporting ceh-payment-activity" aria-label="Payment and activity">
        <section className="ceh-card ceh-settlement-details" aria-labelledby="ceh-settlement-heading">
          <div className="ceh-settlement-heading"><h2 id="ceh-settlement-heading"><CreditCard size={18} aria-hidden="true" /> Payment & settlement</h2></div>
          <dl className="ceh-facts"><div><dt>Payment option</dt><dd>{displayStatus(request.settlementOption)}</dd></div><div><dt>Approved amount</dt><dd>{money(request.approvedAmountPiasters)}</dd></div></dl>
          {request.coordinatorDecision === 'approved' ? <PaymentStatus request={request} compact /> : <p className="ceh-help">Approval and settlement are separate steps. Approved hours become usable only after settlement is confirmed.</p>}
        </section>

      <section className="ceh-card ceh-history"><ExtraHoursHistory request={request} hideStatusSummary /></section>
    </section>
    </section>
  </div>;
}
