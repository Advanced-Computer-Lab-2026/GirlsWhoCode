import { useCallback, useEffect, useRef, useState } from 'react';
import './extra-hours-payment-polish.css';
import { ArrowLeft, CreditCard, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PaymentChoiceForm } from '../../pages/ExtraHoursPaymentChoicePage.jsx';
import { ImmediatePaymentReview } from '../../pages/ExtraHoursImmediatePaymentPage.jsx';
import { DeferredPaymentReview } from '../../pages/ExtraHoursDeferredPaymentPage.jsx';
import { getExtraHours, getExtraHoursHistory } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { ExtraHoursHistorySkeleton } from './ExtraHoursReadSkeletons.jsx';
import { ExtraHoursConfirmationDownload } from './ExtraHoursConfirmationDownload.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { ExtraHoursPaymentSkeleton } from './ExtraHoursPaymentSkeleton.jsx';
import { cairoDate, displayStatus, money } from './presentation.js';
import {
  studentConfirmationAvailable, studentCoordinatorNote,
  studentRequestMessage, studentTerm,
} from './studentPresentation.js';

/** Readable charge breakdown for the same narrow drawer used by My Schedule. */
function CompactCourseCharges({ courses, total }) {
  return <div className="eh-drawer-charges">
    {courses.length ? courses.map((item, index) => <div className="eh-drawer-charge" key={`${item.courseId ?? 'course'}-${index}`}>
      <div className="eh-drawer-charge-head">
        <div className="eh-drawer-course-name">
          <strong>{item.courseCode ?? 'Course unavailable'}</strong>
          {item.name && <span>{item.name}</span>}
          <span className="eh-drawer-charge-calculation">
            {displayStatus(item.courseCategory)} · {item.requestedHours ?? '—'} hours × {money(item.pricePerHourPiasters)} / hour
          </span>
          {item.creditHours != null && <span className="eh-drawer-charge-credits">{item.creditHours} course credits</span>}
        </div>
        <strong className="eh-drawer-amount">{money(item.amountPiasters)}</strong>
      </div>
    </div>) : <p className="eh-drawer-muted">Course breakdown unavailable.</p>}
    <div className="eh-drawer-total"><span>Total approved cost</span><strong>{money(total)}</strong></div>
  </div>;
}

function RequestTabs({ tab, onTabChange }) {
  return <nav className="eh-drawer-tabs" aria-label="Request detail views">
    <button type="button" aria-current={tab === 'overview' ? 'page' : undefined}
      className={tab === 'overview' ? 'is-active' : ''} onClick={() => onTabChange('overview')}>Overview</button>
    <button type="button" aria-current={tab === 'history' ? 'page' : undefined}
      className={tab === 'history' ? 'is-active' : ''} onClick={() => onTabChange('history')}>History</button>
  </nav>;
}

function HistoryContent({ requestId, request }) {
  const loader = useCallback(signal => getExtraHoursHistory(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  const history = resource.data?.data;

  if (resource.loading) return <ExtraHoursHistorySkeleton drawer hasRequest={Boolean(request)} />;
  if (resource.error) return <div className="eh-sidepanel-feedback" role="alert">
    <p>{resource.error}</p>
    <Button variant="outline" type="button" onClick={resource.retry}>Try again</Button>
  </div>;
  if (!history) return <p className="eh-sidepanel-feedback" role="status">History is unavailable.</p>;

  const coordinatorNote = studentCoordinatorNote(request?.responseNote)?.trim();
  return <section className="eh-drawer-history-view min-w-0 [overflow-wrap:anywhere]" aria-label="Decision and payment history">
    <h3>Decision &amp; payment history</h3>
    <dl className="eh-drawer-history-facts">
      {request && <div><dt>Requesting advisor</dt><dd>{request.requestingAdvisor?.name ?? 'Unavailable'}</dd></div>}
      <div><dt>Request status</dt><dd>{displayStatus(history.requestStatus)}</dd></div>
      <div><dt>Coordinator decision</dt><dd>{displayStatus(history.coordinatorDecision)}</dd></div>
      {request && <div><dt>Settlement method</dt><dd>{displayStatus(request.settlementOption)}</dd></div>}
      <div><dt>Settlement status</dt><dd>{displayStatus(history.settlementStatus)}</dd></div>
    </dl>
    <ExtraHoursHistory request={history} hideStatusSummary />
    {coordinatorNote && <section className="eh-drawer-coordinator-note" aria-label="Coordinator note">
      <h4>Coordinator note</h4>
      <p>{coordinatorNote}</p>
    </section>}
  </section>;
}

// Request details while loading: the loaded identity block, the real tab row and the
// overview sections, so nothing moves when the request arrives. No action footer is
// reserved: it only exists for actionable requests and is pinned, so content above
// it never moves, and a placeholder must not imply a payment state.
const skeletonCell = (width) => <span className="acl-skeleton-line acl-matched-cell" style={{ width }} />;
function RequestDetailsSkeleton({ tab, onTabChange }) {
  return <div className="contents" role="status" aria-busy="true" aria-label="Loading request details">
    <span className="sr-only">Loading request details…</span>
    <div className="eh-drawer-identity" aria-hidden="true">
      <h2>{skeletonCell('7ch')}</h2>
      <p>{skeletonCell('24ch')}</p>
    </div>
    <RequestTabs tab={tab} onTabChange={onTabChange} />
    <div className="eh-sidepanel-body">
      {tab === 'history' ? <ExtraHoursHistorySkeleton drawer /> : <div className="contents" aria-hidden="true">
      <section className="eh-sidepanel-state">
        <div className="eh-sidepanel-state-heading"><strong>{skeletonCell('16ch')}</strong></div>
        <p>{skeletonCell('34ch')}<br />{skeletonCell('24ch')}</p>
      </section>
      <section className="eh-sidepanel-section eh-drawer-charge-section">
        <div className="eh-drawer-section-heading"><h3>Course charges</h3><span>{skeletonCell('9ch')}</span></div>
        <div className="eh-drawer-charges">
          <div className="eh-drawer-charge">
            <div className="eh-drawer-charge-head">
              <div className="eh-drawer-course-name">
                <strong>{skeletonCell('7ch')}</strong>
                <span>{skeletonCell('18ch')}</span>
                <span className="eh-drawer-charge-calculation">{skeletonCell('26ch')}</span>
                <span className="eh-drawer-charge-credits">{skeletonCell('12ch')}</span>
              </div>
              <strong className="eh-drawer-amount">{skeletonCell('9ch')}</strong>
            </div>
          </div>
          <div className="eh-drawer-total"><span>Total approved cost</span><strong>{skeletonCell('9ch')}</strong></div>
        </div>
      </section>
      </div>}
    </div>
  </div>;
}

function RequestContent({ requestId, onRequestUpdated, initialPaymentStep = 'details', initialTab = 'overview' }) {
  const [tab, setTab] = useState(initialTab);
  const [paymentStep, setPaymentStep] = useState(initialPaymentStep);
  const loader = useCallback(signal => getExtraHours(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader, { keepPreviousData: true });
  const request = resource.data?.data;
  const paymentActive = paymentStep !== 'details';

  if (resource.loading) {
    const loadingVariant = initialPaymentStep === 'receipt' ? 'receipt' : initialPaymentStep === 'wallet' ? 'method' : initialPaymentStep === 'choice' ? 'timing' : initialPaymentStep === 'deferral' ? 'deferral' : 'request';
    return loadingVariant === 'request'
      ? <RequestDetailsSkeleton tab={tab} onTabChange={setTab} />
      : <ExtraHoursPaymentSkeleton embedded={false} variant={loadingVariant} />;
  }
  if (resource.error) {
    const detailError = <div className="eh-sidepanel-feedback" role="alert">
      <p>{resource.error}</p>
      <Button variant="outline" type="button" onClick={resource.retry}>Try again</Button>
    </div>;
    // Details require approval. The history endpoint separately checks ownership.
    if (paymentActive || resource.errorCode !== 'REQUEST_NOT_FOUND' || resource.error !== 'Approved request not found.') return detailError;

    return <>
      <div className="eh-drawer-identity"><h2 id="eh-sidepanel-title">Extra Hours request</h2></div>
      <RequestTabs tab={tab} onTabChange={setTab} />
      <div className="eh-sidepanel-body" key={tab}>
        {tab === 'overview' ? detailError : <HistoryContent requestId={requestId} />}
      </div>
    </>;
  }
  if (!request) return <div className="eh-sidepanel-feedback" role="status">Request is unavailable.</div>;

  const eligible = request.requestStatus === 'submitted' && request.coordinatorDecision === 'approved';
  const canChoose = eligible && ['awaiting_payment_choice', 'payment_pending', 'failed', 'cancelled'].includes(request.settlementStatus) && !request.paymentReviewRequired;
  const showPayNow = eligible && request.paymentChoice === 'pay_now'
    && request.settlementStatus === 'payment_pending';
  const showDeferral = eligible && request.paymentChoice === 'pay_later'
    && request.settlementStatus === 'payment_pending';
  const confirmationAvailable = studentConfirmationAvailable(
    request.requestStatus, request.coordinatorDecision,
    request.settlementStatus, request.paymentReviewRequired,
  );
  const message = studentRequestMessage({
    requestStatus: request.requestStatus?.toUpperCase(),
    coordinatorDecision: request.coordinatorDecision?.toUpperCase(),
    settlementStatus: request.settlementStatus?.toUpperCase(),
    paymentReviewRequired: request.paymentReviewRequired,
  });
  const hasAction = canChoose || showPayNow || showDeferral;

  const courseCodes = (request.requestedCourses ?? []).map(course => course.courseCode).filter(Boolean);
  const requestTitle = courseCodes.length === 1 ? courseCodes[0]
    : courseCodes.length > 1 ? `${courseCodes[0]} + ${courseCodes.length - 1} more`
    : 'Extra Hours request';
  const currentSettlement = displayStatus(request.settlementStatus);
  const returnToDetails = () => { setPaymentStep('details'); resource.retry(); };
  const afterPaymentUpdate = record => {
    if (record?.settlementStatus !== 'PAID') return;
    onRequestUpdated?.({ requestId, settlementStatus: 'PAID' });
    setPaymentStep('receipt');
    resource.retry();
  };
  const afterDeferralUpdate = record => { onRequestUpdated?.({ requestId, settlementStatus: record?.settlementStatus }); returnToDetails(); };
  const stepLabels = paymentStep === 'choice' ? ['Choose timing', 'Continue', 'Confirmation']
    : (paymentStep === 'wallet' || paymentStep === 'receipt') ? ['Choose timing', 'Pay now', 'Receipt']
      : ['Choose timing', 'Add to installment', 'Confirmation'];

  if (paymentActive) return <>
    <div className="eh-payment-step-header">
      <nav className="eh-payment-step-navigation" aria-label="Payment navigation">
        <button type="button" className="eh-payment-step-back" onClick={returnToDetails}><ArrowLeft size={15} aria-hidden="true" /> Request details</button>
        {paymentStep !== 'choice' && canChoose && <button type="button" className="eh-payment-step-change" onClick={() => setPaymentStep('choice')}>Change payment timing</button>}
      </nav>
      <h2 id="eh-sidepanel-title">{paymentStep === 'choice' ? 'Choose payment timing' : paymentStep === 'receipt' ? 'Payment confirmation' : paymentStep === 'wallet' ? 'Pay approved extra hours' : 'Review installment deferral'}</h2>
      <p>{requestTitle} · {studentTerm(request.termLabel)}</p>
      <ol className="eh-payment-steps" aria-label="Payment steps">{stepLabels.map((label, index) => <li key={label} className={(index === 0 && paymentStep !== 'choice') || (index === 1 && paymentStep === 'receipt') ? 'is-complete' : index === (paymentStep === 'choice' ? 0 : paymentStep === 'receipt' ? 2 : 1) ? 'is-current' : ''}>{label}</li>)}</ol>
    </div>
    <div className="eh-sidepanel-body eh-payment-inline-body">
      {paymentStep === 'choice' && <PaymentChoiceForm requestId={requestId} embedded onConfirmed={data => { onRequestUpdated?.({ requestId }); if (data?.paymentChoice === 'PAY_NOW') setPaymentStep('wallet'); else if (data?.paymentChoice === 'PAY_LATER') setPaymentStep('deferral'); }} />}
      {(paymentStep === 'wallet' || paymentStep === 'receipt') && <ImmediatePaymentReview requestId={requestId} embedded loadingVariant={paymentStep === 'receipt' ? 'receipt' : 'method'} onUpdated={afterPaymentUpdate} />}
      {paymentStep === 'deferral' && <DeferredPaymentReview requestId={requestId} embedded onRecorded={afterDeferralUpdate} />}
    </div>
  </>;

  return <>
    <div className="eh-drawer-identity">
      <h2 id="eh-sidepanel-title">{requestTitle}</h2>
      <p>{studentTerm(request.termLabel)} · Submitted {cairoDate(request.submittedAt)} (Cairo)</p>
    </div>
    <RequestTabs tab={tab} onTabChange={setTab} />
    <div className="eh-sidepanel-body" key={tab}>
      {tab === 'overview' ? <>
        <section className="eh-sidepanel-state" aria-label="Current request outcome">
          <div className="eh-sidepanel-state-heading">
            <strong>{confirmationAvailable && request.settlementStatus === 'paid' ? 'Payment complete' : confirmationAvailable && request.settlementStatus === 'deferred_to_next_installment' ? 'Added to your installment' : <>{displayStatus(request.requestStatus)} <span aria-hidden="true">·</span> {currentSettlement}</>}</strong>
          </div>
          <p>{message}</p>
          {confirmationAvailable && <div className="eh-paid-receipt-action">
            <ExtraHoursConfirmationDownload requestId={request.id} paid={request.settlementStatus === 'paid'} />
          </div>}
        </section>
        <section className="eh-sidepanel-section eh-drawer-charge-section" aria-label="Course charges">
          <div className="eh-drawer-section-heading">
            <h3>Course charges</h3>
            <span>{request.requestedHours} {request.requestedHours === 1 ? 'hour' : 'hours'} requested</span>
          </div>
          <CompactCourseCharges courses={request.requestedCourses ?? []} total={request.totalAmountPiasters} />
        </section>
      </> : <HistoryContent requestId={requestId} request={request} />}
    </div>
    {hasAction && <footer className="eh-drawer-actions" aria-label="Available payment and document actions">
      {canChoose && <Button type="button" className="w-full eh-drawer-primary-cta" onClick={() => setPaymentStep('choice')}><CreditCard size={20} aria-hidden="true" /> Choose how to pay</Button>}
    </footer>}
  </>;
}

/** Native right-anchored Schedule drawer; no new modal framework or shared-component edits. */
export function StudentExtraHoursSidePanel({ requestId, onClose, onRequestUpdated, initialPaymentStep = 'details', initialTab = 'overview', returnTo = null }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (requestId && !dialog.open) dialog.showModal();
    else if (!requestId && dialog.open) dialog.close();
  }, [requestId]);

  function close() {
    if (dialogRef.current?.open) dialogRef.current.close();
    else onClose();
  }

  return <dialog
    ref={dialogRef}
    onClose={onClose}
    aria-label="Extra Hours request details"
    onClick={event => {
      if (event.target !== dialogRef.current) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    }}
    className="eh-schedule-request-drawer fixed inset-y-0 right-0 left-auto m-0 ml-auto h-dvh max-h-dvh w-full max-w-[460px] overflow-y-auto border-l border-[#dbe5ef] bg-white p-0 text-[#253e59] shadow-[-18px_0_50px_rgba(26,54,79,0.17)] backdrop:bg-[#152f4d]/35 print:hidden"
  >
    <header className="eh-drawer-header sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e4ebf2] bg-white px-5 py-5">
      <div className="grid min-w-0 gap-1.5">
        {returnTo && <Link className="eh-payment-step-back" to={returnTo}><ArrowLeft size={15} aria-hidden="true" /> Back to Wallet &amp; Payments</Link>}
        <p className="eh-sidepanel-eyebrow">EXTRA HOURS / REQUEST DETAILS</p>
      </div>
      <button type="button" onClick={close} aria-label="Close request details"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-[#536a80] hover:bg-[#f1f5f9] focus-visible:outline-2 focus-visible:outline-[#ee8330]">
        <X className="size-5" aria-hidden="true" />
      </button>
    </header>
    {requestId && <RequestContent key={requestId} requestId={requestId} onRequestUpdated={onRequestUpdated} initialPaymentStep={initialPaymentStep} initialTab={initialTab} />}
  </dialog>;
}
