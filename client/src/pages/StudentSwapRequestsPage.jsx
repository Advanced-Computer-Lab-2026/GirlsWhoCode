import { useEffect, useState } from 'react';
import { useRef } from 'react';
import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { ArrowLeft, ArrowLeftRight, RefreshCw, X } from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogPortal,
  AlertDialogDescription, AlertDialogTitle,
} from '../components/ui/alert-dialog.jsx';
import { AcademicTermSelector } from '../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleListSkeleton, WeeklyTimetableSkeleton } from '../components/scheduling/WeeklyTimetableSkeleton.jsx';
import { ScheduleHeader } from '../components/scheduling/ScheduleHeader.jsx';
import { NormalStudentTimetable } from '../features/normal-student-scheduling/NormalStudentTimetable.jsx';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import {
  completeSwapRequest, getEligibleSwapRequests, getMySwapRequests, withdrawSwapRequest,
} from '../api/studentFeatures.js';

const statusLabels = {
  OPEN: ['Open', 'border-primary/20 bg-primary/10 text-primary'],
  COMPLETED: ['Completed', 'border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-success-bg)] text-[color:var(--guc-schedule-success-text)]'],
  WITHDRAWN: ['Withdrawn', 'border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] text-[color:var(--guc-schedule-muted)]'],
  EXPIRED: ['Expired', 'border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] text-[color:var(--guc-schedule-muted)]'],
};

const dateFormatter = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
});

function statusBadge(status) {
  const [label, classes] = statusLabels[status] ?? [status, 'border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] text-[color:var(--guc-schedule-muted)]'];
  return <span data-request-status={status} className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold ${classes}`}>{label}</span>;
}

function groupLabel(group) {
  return group?.studyGroupNumber == null ? 'Unavailable group' : `Group ${group.studyGroupNumber}`;
}

function desiredGroups(request) {
  return request.desiredGroups?.map(groupLabel).join(', ') || '—';
}

function messageFrom(error, fallback) {
  return error.response?.data?.error?.message || error.message || fallback;
}

function useRequestList(load, termId, enabled, refreshKey) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const key = `${termId}:${revision}`;

  useEffect(() => {
    if (!enabled || !termId) return undefined;
    const controller = new AbortController();
    load(termId, { signal: controller.signal }).then(
      response => {
        if (!controller.signal.aborted) setResult({ key, refreshKey, requests: response.requests ?? [] });
      },
      error => {
        if (!controller.signal.aborted) {
          setResult({ key, refreshKey, error: messageFrom(error, 'Swap requests could not be loaded.') });
        }
      },
    );
    return () => controller.abort();
  }, [load, termId, enabled, key, refreshKey]);

  const current = result?.key === key && result.refreshKey === refreshKey ? result : null;
  return {
    loading: Boolean(enabled && termId && !current),
    requests: enabled && termId ? current?.requests : undefined,
    error: enabled && termId ? current?.error : undefined,
    refresh: () => setRevision(value => value + 1),
  };
}

const errorPanel = 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--guc-schedule-error-border)] bg-card p-4';

function RequestListState({ list, name, emptyTitle, children }) {
  if (list.loading) return <ScheduleListSkeleton count={1} label={`Loading ${name}…`} />;
  if (list.error) return (
    <div className={errorPanel}>
      <p role="alert" className="min-w-0 flex-1 text-sm text-[color:var(--guc-schedule-error-text)]">{list.error}</p>
      <Button variant="outline" onClick={list.refresh}><RefreshCw aria-hidden="true" /> Retry {name}</Button>
    </div>
  );
  if (!list.requests?.length && list.requests) return (
    <div className="rounded-xl border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] p-5">
      <h3 className="font-semibold">{emptyTitle}</h3>
      <p className="mt-1 text-sm text-[color:var(--guc-schedule-muted)]">{children}</p>
    </div>
  );
  return null;
}

const requestCard = 'min-w-0 space-y-4 rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card p-4 shadow-[var(--guc-schedule-shadow-panel)] sm:p-6';

function ConfirmSwapAction({ pending, withdrawing, onConfirm }) {
  const inFlight = useRef(false);

  async function confirm() {
    if (pending || inFlight.current) return;
    inFlight.current = true;
    try {
      await onConfirm();
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <AlertDialogAction type="button" disabled={pending} variant={withdrawing ? 'destructive' : 'default'} onClick={confirm}>
      {withdrawing ? 'Withdraw request' : 'Complete Swap'}
    </AlertDialogAction>
  );
}

function useSwapRequests({ selectedTermId, enabled, refreshKey }) {
  const [preview, setPreview] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const available = useRequestList(getEligibleSwapRequests, selectedTermId, enabled, refreshKey);
  const history = useRequestList(getMySwapRequests, selectedTermId, enabled, refreshKey);
  const [dialogContainer, setDialogContainer] = useState(null);
  const withdrawing = confirmation?.action === 'withdraw';

  function requestConfirmation(action, request, opener) {
    setConfirmation({ action, request, opener, open: true });
  }

  function closeConfirmation() {
    setConfirmation(current => current && { ...current, open: false });
  }

  function confirmationFocusTarget() {
    return confirmation.opener.isConnected && !confirmation.opener.disabled
      ? confirmation.opener
      : document.getElementById(withdrawing ? 'my-swap-requests' : 'available-swap-requests');
  }

  async function confirmAction() {
    if (pending || !confirmation?.open) return;
    setPending(true);
    setFeedback(null);
    try {
      await (withdrawing ? withdrawSwapRequest : completeSwapRequest)(confirmation.request.id);
      setFeedback({
        termId: selectedTermId,
        message: withdrawing ? 'Whole-schedule swap request withdrawn.' : 'Whole-schedule swap completed successfully.',
      });
      setPreview(null);
      available.refresh();
      history.refresh();
    } catch (error) {
      setFeedback({
        termId: selectedTermId,
        error: true,
        message: messageFrom(error, withdrawing ? 'The swap request could not be withdrawn.' : 'The whole-schedule swap could not be completed.'),
      });
      if ([403, 404, 409].includes(error.response?.status)) {
        setPreview(null);
        available.refresh();
        history.refresh();
      }
    } finally {
      setPending(false);
      closeConfirmation();
    }
  }

  const content = (
    <>
      <div className="@container space-y-5">
        {feedback && feedback.termId === selectedTermId && (
          <p role={feedback.error ? 'alert' : 'status'} className={`rounded-xl border bg-card p-4 text-sm ${feedback.error ? 'border-[color:var(--guc-schedule-error-border)] text-[color:var(--guc-schedule-error-text)]' : 'border-[color:var(--guc-schedule-line)] text-[color:var(--guc-schedule-success-text)]'}`}>{feedback.message}</p>
        )}
        <section aria-labelledby="available-swap-requests" className="space-y-3">
          <h2 id="available-swap-requests" tabIndex={-1} className="text-lg font-semibold tracking-tight">Available swap requests</h2>
          <RequestListState list={available} name="available requests" emptyTitle="No available swap requests">
            There are currently no open whole-schedule swap requests that match your group and registered courses.
          </RequestListState>
          {available.requests?.map(request => {
            const expanded = preview === request.id;
            return (
              <article key={request.id} className={requestCard}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{groupLabel(request.requesterCurrentGroup)} → Your {groupLabel(request.yourCurrentGroup)}</h3>
                    <p className="mt-1 text-sm text-[color:var(--guc-schedule-muted)]">An anonymous Normal Student wants to move into your current group.</p>
                    <p className="text-sm text-[color:var(--guc-schedule-muted)]">Requested destinations: {desiredGroups(request)}</p>
                  </div>
                  {statusBadge(request.status)}
                </div>
                <dl className="grid gap-2 text-sm @sm:grid-cols-2">
                  <div className="rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2"><dt className="font-semibold">Requester’s current group</dt><dd>{groupLabel(request.requesterCurrentGroup)} · {request.requesterCurrentGroup.major} · Semester {request.requesterCurrentGroup.semester}</dd></div>
                  <div className="rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2"><dt className="font-semibold">Your current group</dt><dd>{groupLabel(request.yourCurrentGroup)} · {request.yourCurrentGroup.major} · Semester {request.yourCurrentGroup.semester}</dd></div>
                </dl>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'View'} schedule for ${groupLabel(request.requesterCurrentGroup)}`} onClick={() => setPreview(expanded ? null : request.id)}>{expanded ? 'Hide schedule' : 'View schedule'}</Button>
                  <Button variant="default" disabled={pending} onClick={event => requestConfirmation('complete', request, event.currentTarget)}>Complete Swap</Button>
                </div>
                {expanded && (
                  <div className="print:hidden">
                    <NormalStudentTimetable showRooms title={`Schedule you would receive · ${groupLabel(request.requesterCurrentGroup)}`} schedule={request.requesterSchedule} />
                  </div>
                )}
              </article>
            );
          })}
        </section>
        <section aria-labelledby="my-swap-requests" className="space-y-3">
          <h2 id="my-swap-requests" tabIndex={-1} className="text-lg font-semibold tracking-tight">My swap requests</h2>
          <RequestListState list={history} name="my swap requests" emptyTitle="No swap request history">
            You have not submitted or completed a whole-schedule swap request for this term.
          </RequestListState>
          {history.requests?.map(request => (
            <article key={request.id} className={requestCard}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{groupLabel(request.sourceGroup)} → {request.status === 'COMPLETED' ? groupLabel(request.completedGroup) : desiredGroups(request)}</h3>
                  <p className="mt-1 text-sm text-[color:var(--guc-schedule-muted)]">{request.participantRole === 'COMPLETER' ? 'You completed this request.' : 'You submitted this request.'}</p>
                </div>
                {statusBadge(request.status)}
              </div>
              <dl className="grid gap-2 text-sm @sm:grid-cols-2 @lg:grid-cols-3">
                <div className="rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2"><dt className="font-semibold">From</dt><dd>{groupLabel(request.sourceGroup)}{request.sourceGroup && ` · ${request.sourceGroup.major} · Semester ${request.sourceGroup.semester}`}</dd></div>
                <div className="rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2"><dt className="font-semibold">Requester’s original desired group(s)</dt><dd>{desiredGroups(request)}</dd></div>
                {request.status === 'COMPLETED' && <div className="rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] px-3 py-2"><dt className="font-semibold">Your completed destination</dt><dd>{groupLabel(request.completedGroup)}</dd></div>}
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1 text-sm text-[color:var(--guc-schedule-muted)]">
                  {request.submittedAt && <p>Submitted <time dateTime={request.submittedAt}>{dateFormatter.format(new Date(request.submittedAt))}</time></p>}
                  {request.completedAt && <p>Completed <time dateTime={request.completedAt}>{dateFormatter.format(new Date(request.completedAt))}</time></p>}
                  {request.withdrawnAt && <p>Withdrawn <time dateTime={request.withdrawnAt}>{dateFormatter.format(new Date(request.withdrawnAt))}</time></p>}
                </div>
                {request.status === 'OPEN' && request.participantRole === 'REQUESTER' && (
                  <Button variant="outline" disabled={pending} onClick={event => requestConfirmation('withdraw', request, event.currentTarget)}>Withdraw request</Button>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
      <div ref={setDialogContainer} />
      <AlertDialog open={Boolean(confirmation?.open)}
        onOpenChange={open => { if (!open && !pending) closeConfirmation(); }}
        onOpenChangeComplete={open => {
          // The containing dialog restores its own focus on the next animation frame.
          if (!open && confirmation) {
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (!document.getElementById('normal-student-swap-cancel')) confirmationFocusTarget()?.focus();
            }));
          }
        }}>
        {confirmation && (
          <AlertDialogPortal container={dialogContainer}>
            <AlertDialogPrimitive.Backdrop forceRender className="fixed inset-0 z-50 bg-[color:var(--guc-schedule-scrim)] print:hidden" />
            <AlertDialogPrimitive.Popup className="fixed inset-0 z-50 m-auto h-fit max-h-[min(90dvh,680px)] w-[min(540px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-modal)] print:hidden"
              initialFocus={() => document.getElementById('normal-student-swap-cancel')}
              finalFocus={confirmationFocusTarget}>
              <div className="sticky top-0 z-10 border-b border-[color:var(--guc-schedule-line)] bg-card px-5 py-5">
                <AlertDialogTitle className="text-xl font-semibold tracking-tight">{withdrawing ? 'Withdraw this swap request?' : 'Complete this whole-schedule swap?'}</AlertDialogTitle>
              </div>
              <div className="space-y-4 px-5 py-5">
                <AlertDialogDescription className="text-[color:var(--guc-schedule-muted)]">{withdrawing
                  ? `Your request from ${groupLabel(confirmation.request.sourceGroup)} to ${desiredGroups(confirmation.request)} will be withdrawn.`
                  : `Your entire schedule will move from ${groupLabel(confirmation.request.yourCurrentGroup)} to ${groupLabel(confirmation.request.requesterCurrentGroup)} if the swap is still eligible.`}</AlertDialogDescription>
                {pending && <p role="status" className="text-sm">{withdrawing ? 'Withdrawing request…' : 'Completing swap…'}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <AlertDialogCancel id="normal-student-swap-cancel" disabled={pending}>Cancel</AlertDialogCancel>
                  <ConfirmSwapAction pending={pending} withdrawing={withdrawing} onConfirm={confirmAction} />
                </div>
              </div>
            </AlertDialogPrimitive.Popup>
          </AlertDialogPortal>
        )}
      </AlertDialog>
    </>
  );
  function resetView() {
    setPreview(null);
    setFeedback(null);
    available.refresh();
    history.refresh();
  }

  return { content, history, pending, confirming: Boolean(confirmation?.open), resetView };
}

export function NormalStudentSwapRequests({ termId, refreshKey, children }) {
  const [open, setOpen] = useState(false);
  const [drawerHandle] = useState(DialogPrimitive.createHandle);
  const [portalContainer, setPortalContainer] = useState(null);
  const { content, history, pending, confirming } = useSwapRequests({
    selectedTermId: termId,
    enabled: Boolean(termId),
    refreshKey,
  });
  const count = history.requests?.length ?? 0;
  const trigger = termId && (
    <DialogPrimitive.Trigger
      handle={drawerHandle}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--guc-schedule-info-border)] bg-[color:var(--guc-schedule-info-bg)] px-3 text-xs font-semibold text-[color:var(--guc-schedule-info-text)] hover:bg-[color:var(--guc-schedule-info-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)] print:hidden"
      aria-label={history.error ? 'View swap requests, history unavailable' : history.loading ? 'View swap requests, history loading' : `View swap requests, ${count} total`}
    >
      <ArrowLeftRight className="size-4" aria-hidden="true" />
      Requests ({history.error ? 'Unavailable' : history.loading ? '…' : count})
    </DialogPrimitive.Trigger>
  );

  return (
    <>
      {children(trigger)}
      <div ref={setPortalContainer} />
      {termId && (
        <DialogPrimitive.Root handle={drawerHandle} open={open} onOpenChange={next => {
          if (next || (!pending && !confirming)) setOpen(next);
        }}>
          <DialogPrimitive.Portal container={portalContainer}>
            <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-[color:var(--guc-schedule-scrim)] print:hidden" />
            <DialogPrimitive.Popup className="fixed inset-y-0 right-0 z-50 h-dvh w-full max-w-[460px] overflow-y-auto overscroll-contain border-l border-[color:var(--guc-schedule-line)] bg-card text-[color:var(--guc-schedule-ink)] shadow-[var(--guc-schedule-shadow-drawer)] outline-none print:hidden">
              <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[color:var(--guc-schedule-line)] bg-card px-5 py-5">
                <DialogPrimitive.Title className="mt-1 text-xl font-semibold tracking-tight">Swap Requests</DialogPrimitive.Title>
                <DialogPrimitive.Close aria-label="Close panel" className="grid size-9 shrink-0 place-items-center rounded-lg text-[color:var(--guc-schedule-muted)] hover:bg-[color:var(--guc-schedule-surface-muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--guc-schedule-focus)]">
                  <X className="size-5" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>
              <div className="px-5 py-5">{content}</div>
            </DialogPrimitive.Popup>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}
    </>
  );
}

export default function StudentSwapRequestsPage() {
  const { status: termsStatus, terms, error: termsError, retry: retryTerms } = useAcademicTerms();
  const [termId, setTermId] = useState('');
  const linkedTerm = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('termId');
  const defaultTerm = terms.find(term => String(term._id) === linkedTerm) ?? selectActiveAcademicTerm(terms) ?? terms[0];
  const selectedTermId = termId || String(defaultTerm?._id ?? '');
  const { content, pending, resetView } = useSwapRequests({ selectedTermId, enabled: termsStatus === 'success' });
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[color:var(--guc-schedule-ink)] sm:px-6 lg:px-8">
      <ScheduleHeader title="Swap Requests"
        context={<AcademicTermSelector id="swap-request-term" terms={terms} value={selectedTermId} onChange={value => {
          setTermId(value);
          resetView();
        }} disabled={termsStatus !== 'success' || pending} loading={termsStatus === 'loading'} />}
        actions={
          <Button variant="outline" nativeButton={false}
            className="h-11 gap-2 rounded-xl border-[color:var(--guc-schedule-line)] bg-card text-[color:var(--guc-schedule-ink)]"
            render={<a href={`/student/schedule?termId=${encodeURIComponent(selectedTermId)}`} />}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to My Schedule
          </Button>
        }
      />
      {termsStatus === 'loading' && <WeeklyTimetableSkeleton label="Loading academic terms…" />}
      {termsStatus === 'error' && <div className={errorPanel}><p role="alert" className="min-w-0 flex-1 text-sm text-[color:var(--guc-schedule-error-text)]">{termsError}</p>{retryTerms && <Button variant="outline" onClick={retryTerms}><RefreshCw aria-hidden="true" /> Retry terms</Button>}</div>}
      {termsStatus === 'success' && !terms.length && <p role="status" className="rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-6 text-center text-sm text-[color:var(--guc-schedule-muted)]">No academic terms are available yet.</p>}
      {content}
    </div>
  );
}
