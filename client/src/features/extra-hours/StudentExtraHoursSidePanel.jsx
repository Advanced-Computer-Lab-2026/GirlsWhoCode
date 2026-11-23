import { useCallback, useEffect, useRef, useState } from 'react';
import { SkeletonRows } from '../../components/shared/ApprovedSkeletons.jsx';
import { ArrowUpRight, CreditCard, X } from 'lucide-react';
import { getExtraHours } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { RequestLink } from './ExtraHoursUI.jsx';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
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

function RequestContent({ requestId }) {
  const [tab, setTab] = useState('overview');
  const loader = useCallback(signal => getExtraHours(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  const request = resource.data?.data;

  if (resource.loading) return <SkeletonRows count={3} label="Loading request details" />;
  if (resource.error) return <div className="eh-sidepanel-feedback" role="alert">
    <p>{resource.error}</p>
    <Button variant="outline" type="button" onClick={resource.retry}>Try again</Button>
  </div>;
  if (!request) return <div className="eh-sidepanel-feedback" role="status">Request is unavailable.</div>;

  const eligible = request.requestStatus === 'submitted' && request.coordinatorDecision === 'approved';
  const canChoose = eligible && request.settlementStatus === 'awaiting_payment_choice' && !request.paymentReviewRequired;
  const showPayNow = eligible && request.paymentChoice === 'pay_now'
    && ['payment_pending', 'paid'].includes(request.settlementStatus);
  const showDeferral = eligible && request.paymentChoice === 'pay_later'
    && ['payment_pending', 'deferred_to_next_installment'].includes(request.settlementStatus);
  const confirmationAvailable = studentConfirmationAvailable(
    request.requestStatus, request.coordinatorDecision,
    request.settlementStatus, request.paymentReviewRequired,
  );
  const path = `/student/extra-hours/${encodeURIComponent(request.id)}`;
  const coordinatorNote = studentCoordinatorNote(request.responseNote)?.trim();
  const message = studentRequestMessage({
    requestStatus: request.requestStatus?.toUpperCase(),
    coordinatorDecision: request.coordinatorDecision?.toUpperCase(),
    settlementStatus: request.settlementStatus?.toUpperCase(),
    paymentReviewRequired: request.paymentReviewRequired,
  });
  const hasAction = canChoose || showPayNow || showDeferral || confirmationAvailable;

  const courseCodes = (request.requestedCourses ?? []).map(course => course.courseCode).filter(Boolean);
  const requestTitle = courseCodes.length === 1 ? courseCodes[0]
    : courseCodes.length > 1 ? `${courseCodes[0]} + ${courseCodes.length - 1} more`
    : 'Extra Hours request';
  const currentSettlement = displayStatus(request.settlementStatus);

  return <>
    <div className="eh-drawer-identity">
      <h2 id="eh-sidepanel-title">{requestTitle}</h2>
      <p>{studentTerm(request.termLabel)} · Submitted {cairoDate(request.submittedAt)} (Cairo)</p>
    </div>
    <nav className="eh-drawer-tabs" aria-label="Request detail views">
      <button type="button" aria-current={tab === 'overview' ? 'page' : undefined}
        className={tab === 'overview' ? 'is-active' : ''} onClick={() => setTab('overview')}>Overview</button>
      <button type="button" aria-current={tab === 'history' ? 'page' : undefined}
        className={tab === 'history' ? 'is-active' : ''} onClick={() => setTab('history')}>History</button>
    </nav>
    <div className="eh-sidepanel-body" key={tab}>
      {tab === 'overview' ? <>
        <section className="eh-sidepanel-state" aria-label="Current request outcome">
          <div className="eh-sidepanel-state-heading">
            <strong>{displayStatus(request.requestStatus)} <span aria-hidden="true">·</span> {currentSettlement}</strong>
          </div>
          <p>{message}</p>
        </section>
        <section className="eh-sidepanel-section eh-drawer-charge-section" aria-label="Course charges">
          <div className="eh-drawer-section-heading">
            <h3>Course charges</h3>
            <span>{request.requestedHours} {request.requestedHours === 1 ? 'hour' : 'hours'} requested</span>
          </div>
          <CompactCourseCharges courses={request.requestedCourses ?? []} total={request.totalAmountPiasters} />
        </section>
      </> : <section className="eh-drawer-history-view" aria-label="Decision and payment history">
        <h3>Decision &amp; payment history</h3>
        <dl className="eh-drawer-history-facts">
          <div><dt>Requesting advisor</dt><dd>{request.requestingAdvisor?.name ?? 'Unavailable'}</dd></div>
          <div><dt>Coordinator decision</dt><dd>{displayStatus(request.coordinatorDecision)}</dd></div>
          <div><dt>Settlement method</dt><dd>{displayStatus(request.settlementOption)}</dd></div>
          <div><dt>Current settlement</dt><dd>{currentSettlement}</dd></div>
        </dl>
        <ExtraHoursHistory request={request} />
        {coordinatorNote && <section className="eh-drawer-coordinator-note" aria-label="Coordinator note">
          <h4>Coordinator note</h4>
          <p>{coordinatorNote}</p>
        </section>}
      </section>}
    </div>
    {hasAction && <footer className="eh-drawer-actions" aria-label="Available payment and document actions">
      {canChoose && <>
        <p>Approved request · Select how you want to settle the cost.</p>
        <RequestLink primary to={`${path}/payment-choice`}><CreditCard size={15} aria-hidden="true" /> Choose Pay Now or Pay Later</RequestLink>
      </>}
      {showPayNow && <RequestLink to={`${path}/pay-now`}>Review Pay Now payment</RequestLink>}
      {showDeferral && <RequestLink to={`${path}/deferred-payment`}>Review installment deferral</RequestLink>}
      {confirmationAvailable && <RequestLink to={`${path}/confirmation`}>View or download confirmation <ArrowUpRight size={15} aria-hidden="true" /></RequestLink>}
    </footer>}
  </>;
}

/** Native right-anchored Schedule drawer; no new modal framework or shared-component edits. */
export function StudentExtraHoursSidePanel({ requestId, onClose }) {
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
      <p className="eh-sidepanel-eyebrow">EXTRA HOURS / REQUEST DETAILS</p>
      <button type="button" onClick={close} aria-label="Close request details"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-[#536a80] hover:bg-[#f1f5f9] focus-visible:outline-2 focus-visible:outline-[#ee8330]">
        <X className="size-5" aria-hidden="true" />
      </button>
    </header>
    {requestId && <RequestContent key={requestId} requestId={requestId} />}
  </dialog>;
}
