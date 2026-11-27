import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import DirectoryTabs from '../../components/advising/DirectoryTabs.jsx';
import { BookOpen, ShieldCheck, ClipboardCheck, CreditCard, AlertCircle, X } from 'lucide-react';
import { EligibilitySnapshot } from './EligibilitySnapshot.jsx';
import { CoordinatorResponse } from './DecisionFeedback.jsx';
import { PaymentStatus } from './PaymentStatus.jsx';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { RequestBadge } from './ExtraHoursUI.jsx';
import { displayStatus, money, cairoDate } from './presentation.js';
import { playNotificationSound } from '../notifications/notificationSound.js';
import './coordinator-extra-hours.css';

export function CoordinatorExtraHoursReview({ request, children, canDecide, role = 'coordinator' }) {
  const [activeTab, setActiveTab] = useState(0);
  const [decisionHintDismissed, setDecisionHintDismissed] = useState(false);
  const visiblePanel = activeTab;
  const decisionPanelRef = useRef(null);

  useEffect(() => {
    if (canDecide) {
      playNotificationSound();
      toast('Decision required: This extra-hours request needs your attention.', {
        description: 'Select Record decision to respond.',
        action: {
          label: 'Review',
          onClick: () => {
            setActiveTab(2);
            setDecisionHintDismissed(true);
          },
        },
      });
    }
  }, [canDecide, request?.id]);
  const views = [
    { id: 0, label: 'Request details', icon: BookOpen },
    { id: 1, label: 'Eligibility', icon: ShieldCheck },
    { id: 2, label: canDecide ? 'Record decision' : 'Decision & response', icon: ClipboardCheck },
    { id: 3, label: 'Payment & activity', icon: CreditCard },
  ];
  return <div className="ceh-review ceh-review-organized ceh-tabbed-review">
    <section className="ceh-summary" aria-labelledby="ceh-student">
      <div className="ceh-summary-main">
        <p className="ceh-label">Extra-hours request · Student</p>
        <div className="ceh-summary-title-row">
          <h2 id="ceh-student">{request.studentName ?? 'Student'}</h2>
          <div className="ceh-summary-badges">
            <span className="ceh-badge-group">
              <span className="ceh-badge-caption">Request</span>
              <RequestBadge value={request.requestStatus} />
            </span>
            <span className="ceh-badge-group">
              <span className="ceh-badge-caption">Coordinator</span>
              <RequestBadge value={request.coordinatorDecision} />
            </span>
          </div>
        </div>
        <p className="ceh-secondary">
          <span>{request.studentNumber ?? 'ID unavailable'}</span>
          <span className="ceh-dot" aria-hidden="true">·</span>
          <span>{request.termLabel ?? 'Term unavailable'}</span>
          {request.requestingAdvisor?.name && (
            <>
              <span className="ceh-dot" aria-hidden="true">·</span>
              <span>Advisor: <strong>{request.requestingAdvisor.name}</strong></span>
            </>
          )}
          {request.submittedAt && (
            <>
              <span className="ceh-dot" aria-hidden="true">·</span>
              <span>Submitted {cairoDate(request.submittedAt)}</span>
            </>
          )}
        </p>
      </div>
      <dl className="ceh-summary-numbers"><div><dt>Requested hours</dt><dd>{request.requestedHours}<span> extra {request.requestedHours === 1 ? 'hour' : 'hours'}</span></dd></div><div><dt>Requested total</dt><dd>{money(request.totalAmountPiasters)}</dd></div></dl>
    </section>
    {request.paymentReviewRequired && <p className="ceh-payment-review-notice" role="alert">Payment requires review. Extra-hours authorization is paused while the payment is being reviewed.</p>}
    <section className="ceh-review-workflow" aria-label={canDecide ? "Review request and record decision" : "Read-only request details"}>
      <div className="ceh-readonly-navigation">
        <DirectoryTabs views={views} selectedId={activeTab} onSelect={id => { setActiveTab(id); if (id === 2) setDecisionHintDismissed(true); }} label="Request information sections" variant="workspace"
          renderSuffix={id => id === 2 && canDecide ? <DecisionTabReminder open={!decisionHintDismissed} onToggle={() => setDecisionHintDismissed(value => !value)} onDismiss={() => setDecisionHintDismissed(true)} /> : null} />
        <p className="ceh-help">{canDecide ? 'Open any section. Use Record decision to approve or reject this request.' : role === 'advisor' ? 'Review request details, eligibility snapshot, and coordinator decision.' : 'Read-only request record. The coordinator decision cannot be changed here.'}</p>
      </div>
      {/* Keep panels mounted so navigation preserves the response note and any in-flight decision. */}
      <div hidden={visiblePanel !== 0} className="ceh-step-panel" role="region" aria-label="Review request">
        <section className="ceh-card" aria-labelledby="ceh-courses">
          <div className="ceh-card-heading"><div><h2 id="ceh-courses" className="ceh-title-with-icon"><BookOpen size={18} aria-hidden="true" /> Courses & cost breakdown</h2></div><span className="ceh-course-count">{request.requestedCourses.length} {request.requestedCourses.length === 1 ? 'course' : 'courses'}</span></div>
          <ul className="ceh-courses ceh-itemized-courses" aria-label="Itemized course charges">{request.requestedCourses.map(course => <li key={course.courseId}>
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
          <div className="ceh-action-heading">{canDecide ? <AlertCircle size={24} aria-hidden="true" /> : <ClipboardCheck size={22} aria-hidden="true" />}<h2>{canDecide ? 'Decision required' : 'Decision and response'}</h2></div>
          {canDecide ? children : <>
            {(request.responseNote || ['approved', 'rejected'].includes(request.coordinatorDecision)) ? <CoordinatorResponse request={request} hideDecisionSummary /> : <div className="ceh-no-decision p-6"><h2>No decision available</h2><p className="ceh-help">This request cannot be approved or rejected in its current state.</p></div>}
            {role === 'advisor' && children && <div className="ceh-withdraw-section p-6">{children}</div>}
          </>}
        </section>
      </div>
      <div hidden={visiblePanel !== 1} className="ceh-step-panel" role="region" aria-label="Check eligibility">
        <section className="ceh-card ceh-evidence" aria-label="Academic eligibility review">
          <EligibilitySnapshot eligibility={request.eligibility} pending={canDecide} headingIcon={<ShieldCheck size={18} aria-hidden="true" />} showPolicyNote={false} />
        </section>
      </div>
    <section hidden={activeTab !== 3} className="ceh-supporting ceh-payment-activity" aria-label="Payment and activity">
        <section className="ceh-card ceh-settlement-details" aria-labelledby="ceh-settlement-heading">
          <div className="ceh-settlement-heading"><h2 id="ceh-settlement-heading"><CreditCard size={18} aria-hidden="true" /> Payment & settlement</h2></div>
          <dl className="ceh-facts"><div><dt>Settlement status</dt><dd><RequestBadge value={request.settlementStatus} /></dd></div><div><dt>Payment option</dt><dd>{displayStatus(request.settlementOption)}</dd></div><div><dt>Approved amount</dt><dd>{money(request.approvedAmountPiasters)}</dd></div></dl>
          {request.coordinatorDecision === 'approved' ? <PaymentStatus request={request} compact /> : <p className="ceh-help">Approval and settlement are separate steps. Approved hours become usable only after settlement is confirmed.</p>}
        </section>

      <section className="ceh-card ceh-history"><ExtraHoursHistory request={request} hideStatusSummary /></section>
    </section>
    </section>
  </div>;
}

function DecisionTabReminder({ open, onToggle, onDismiss }) {
  const anchor = useRef(null);
  const [position, setPosition] = useState(null);
  useLayoutEffect(() => {
    if (!open) return;
    function update() {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(240, window.innerWidth - 32);
      setPosition({ left: Math.max(16, Math.min(rect.right + 20, window.innerWidth - width - 16)), top: Math.max(16, rect.top - 24), width });
    }
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    function escape(event) { if (event.key === 'Escape') onDismiss(); }
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('keydown', escape);
    };
  }, [open, onDismiss]);
  return <span ref={anchor} className="ceh-decision-hint-anchor">
    <button type="button" className="ceh-reminder-toggle" aria-label="Toggle decision reminder" aria-expanded={open} onClick={onToggle}><AlertCircle size={18} aria-hidden="true" /></button>
    {open && position && createPortal(<div className="ceh-floating-decision-reminder" style={position}>
      <div role="status"><strong>Decision required</strong><p>This request needs your attention. Select Record decision to respond.</p></div>
      <button type="button" aria-label="Dismiss decision reminder" onClick={event => { event.stopPropagation(); onDismiss(); }}><X size={16} aria-hidden="true" /></button>
    </div>, document.body)}
  </span>;
}
