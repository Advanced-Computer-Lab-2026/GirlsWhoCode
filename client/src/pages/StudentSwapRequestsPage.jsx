import { useEffect, useState } from 'react';
import { useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../components/ui/alert-dialog.jsx';
import { AcademicTermSelector } from '../components/scheduling/AcademicTermSelector.jsx';
import { ScheduleHeader } from '../components/scheduling/ScheduleHeader.jsx';
import { NormalStudentTimetable } from '../features/normal-student-scheduling/NormalStudentTimetable.jsx';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import {
  completeSwapRequest, getEligibleSwapRequests, getMySwapRequests, withdrawSwapRequest,
} from '../api/studentFeatures.js';
import '../features/normal-student-scheduling/normalStudentSwapRequests.css';

const statusLabels = {
  OPEN: ['Open', 'border-blue-200 bg-blue-50 text-blue-800'],
  COMPLETED: ['Completed', 'border-emerald-200 bg-emerald-50 text-emerald-800'],
  WITHDRAWN: ['Withdrawn', 'border-amber-200 bg-amber-50 text-amber-900'],
  EXPIRED: ['Expired', 'border-slate-200 bg-slate-100 text-slate-700'],
};

const dateFormatter = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
});

function statusBadge(status) {
  const [label, classes] = statusLabels[status] ?? [status, 'border-slate-200 bg-slate-100'];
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

function useRequestList(load, termId, enabled) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const key = `${termId}:${revision}`;

  useEffect(() => {
    if (!enabled || !termId) return undefined;
    const controller = new AbortController();
    load(termId, { signal: controller.signal }).then(
      response => {
        if (!controller.signal.aborted) setResult({ key, requests: response.requests ?? [] });
      },
      error => {
        if (!controller.signal.aborted) {
          setResult({ key, error: messageFrom(error, 'Swap requests could not be loaded.') });
        }
      },
    );
    return () => controller.abort();
  }, [load, termId, enabled, key]);

  return {
    loading: Boolean(enabled && termId && result?.key !== key),
    requests: enabled && termId && result?.key === key ? result.requests : undefined,
    error: enabled && termId && result?.key === key ? result.error : undefined,
    refresh: () => setRevision(value => value + 1),
  };
}

function RequestListState({ list, name, emptyTitle, children }) {
  if (list.loading) return <p role="status" className="rounded-xl border border-[#dce5ef] bg-white p-4 text-sm">Loading {name}…</p>;
  if (list.error) return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white p-4">
      <p role="alert" className="text-sm text-red-800">{list.error}</p>
      <Button variant="outline" onClick={list.refresh}>Retry {name}</Button>
    </div>
  );
  if (!list.requests?.length && list.requests) return (
    <div className="space-y-1 rounded-xl border border-[#dce5ef] bg-white p-4">
      <h3 className="font-semibold">{emptyTitle}</h3>
      <p className="text-sm text-[#536a80]">{children}</p>
    </div>
  );
  return null;
}

const requestCard = 'space-y-4 rounded-2xl border border-[#d9e3ee] bg-white p-4 sm:p-5';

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

export default function StudentSwapRequestsPage() {
  const { status: termsStatus, terms, error: termsError, retry: retryTerms } = useAcademicTerms();
  const [termId, setTermId] = useState('');
  const [preview, setPreview] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const linkedTerm = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('termId');
  const defaultTerm = terms.find(term => String(term._id) === linkedTerm) ?? selectActiveAcademicTerm(terms) ?? terms[0];
  const selectedTermId = termId || String(defaultTerm?._id ?? '');
  const available = useRequestList(getEligibleSwapRequests, selectedTermId, termsStatus === 'success');
  const history = useRequestList(getMySwapRequests, selectedTermId, termsStatus === 'success');
  const withdrawing = confirmation?.action === 'withdraw';

  function requestConfirmation(action, request, opener) {
    setConfirmation({ action, request, opener, open: true });
  }

  function closeConfirmation() {
    setConfirmation(current => current && { ...current, open: false });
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

  return (
    <main className="normal-student-swap-requests mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-5 text-[#243d59] sm:px-6 lg:px-8"
      inert={Boolean(confirmation?.open)}>
      <ScheduleHeader title="Swap Requests"
        context={<AcademicTermSelector id="swap-request-term" terms={terms} value={selectedTermId} onChange={value => {
          setTermId(value);
          setPreview(null);
          setFeedback(null);
          available.refresh();
          history.refresh();
        }} disabled={termsStatus !== 'success' || pending} />}
        actions={
          <a
            className={buttonVariants({ variant: 'outline', className: 'h-11 rounded-xl border-[#d6e1eb] bg-white text-[#304d69]' })}
            href={`/student/schedule?termId=${encodeURIComponent(selectedTermId)}`}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to My Schedule
          </a>
        }
      />
      {termsStatus === 'loading' && <p role="status">Loading academic terms…</p>}
      {termsStatus === 'error' && <div className="space-y-2"><p role="alert">{termsError}</p>{retryTerms && <Button variant="outline" onClick={retryTerms}>Retry terms</Button>}</div>}
      {termsStatus === 'success' && !terms.length && <p>No academic terms are available yet.</p>}
      {feedback && feedback.termId === selectedTermId && (
        <p role={feedback.error ? 'alert' : 'status'} className={`rounded-xl border bg-white p-4 text-sm ${feedback.error ? 'border-red-200 text-red-800' : 'border-emerald-200 text-emerald-800'}`}>{feedback.message}</p>
      )}
      <section aria-labelledby="available-swap-requests" className="space-y-3">
        <h2 id="available-swap-requests" tabIndex={-1} className="text-lg font-semibold">Available swap requests</h2>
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
                  <p className="mt-1 text-sm text-[#536a80]">An anonymous Normal Student wants to move into your current group.</p>
                  <p className="text-sm text-[#536a80]">Requested destinations: {desiredGroups(request)}</p>
                </div>
                {statusBadge(request.status)}
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-[#f0f5fb] px-3 py-2"><dt className="font-semibold">Requester’s current group</dt><dd>{groupLabel(request.requesterCurrentGroup)} · {request.requesterCurrentGroup.major} · Semester {request.requesterCurrentGroup.semester}</dd></div>
                <div className="rounded-lg bg-[#f0f5fb] px-3 py-2"><dt className="font-semibold">Your current group</dt><dd>{groupLabel(request.yourCurrentGroup)} · {request.yourCurrentGroup.major} · Semester {request.yourCurrentGroup.semester}</dd></div>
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
      <section aria-labelledby="my-swap-requests" className="space-y-3 border-t border-[#dce5ef] pt-5">
        <h2 id="my-swap-requests" tabIndex={-1} className="text-lg font-semibold">My swap requests</h2>
        <RequestListState list={history} name="my swap requests" emptyTitle="No swap request history">
          You have not submitted or completed a whole-schedule swap request for this term.
        </RequestListState>
        {history.requests?.map(request => (
          <article key={request.id} className={requestCard}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{groupLabel(request.sourceGroup)} → {request.status === 'COMPLETED' ? groupLabel(request.completedGroup) : desiredGroups(request)}</h3>
                <p className="mt-1 text-sm text-[#536a80]">{request.participantRole === 'COMPLETER' ? 'You completed this request.' : 'You submitted this request.'}</p>
              </div>
              {statusBadge(request.status)}
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg bg-[#f0f5fb] px-3 py-2"><dt className="font-semibold">From</dt><dd>{groupLabel(request.sourceGroup)}{request.sourceGroup && ` · ${request.sourceGroup.major} · Semester ${request.sourceGroup.semester}`}</dd></div>
              <div className="rounded-lg bg-[#f0f5fb] px-3 py-2"><dt className="font-semibold">Requester’s original desired group(s)</dt><dd>{desiredGroups(request)}</dd></div>
              {request.status === 'COMPLETED' && <div className="rounded-lg bg-[#f0f5fb] px-3 py-2"><dt className="font-semibold">Your completed destination</dt><dd>{groupLabel(request.completedGroup)}</dd></div>}
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1 text-sm text-[#536a80]">
                {request.submittedAt && <p>Submitted <time dateTime={request.submittedAt}>{dateFormatter.format(new Date(request.submittedAt))}</time></p>}
                {request.completedAt && <p>Completed <time dateTime={request.completedAt}>{dateFormatter.format(new Date(request.completedAt))}</time></p>}
                {request.withdrawnAt && <p>Withdrawn <time dateTime={request.withdrawnAt}>{dateFormatter.format(new Date(request.withdrawnAt))}</time></p>}
              </div>
              {request.status === 'OPEN' && request.participantRole === 'REQUESTER' && (
                <Button variant="secondary" disabled={pending} onClick={event => requestConfirmation('withdraw', request, event.currentTarget)}>Withdraw request</Button>
              )}
            </div>
          </article>
        ))}
      </section>
      <AlertDialog open={Boolean(confirmation?.open)} onOpenChange={open => { if (!open && !pending) closeConfirmation(); }}>
        {confirmation && (
          <AlertDialogContent className="max-w-[calc(100%-2rem)] text-[#243d59]"
            initialFocus={() => document.getElementById('normal-student-swap-cancel')}
            finalFocus={() => confirmation.opener.isConnected && !confirmation.opener.disabled
              ? confirmation.opener
              : document.getElementById(withdrawing ? 'my-swap-requests' : 'available-swap-requests')}>
            <AlertDialogHeader>
              <AlertDialogTitle>{withdrawing ? 'Withdraw this swap request?' : 'Complete this whole-schedule swap?'}</AlertDialogTitle>
              <AlertDialogDescription>{withdrawing
                ? `Your request from ${groupLabel(confirmation.request.sourceGroup)} to ${desiredGroups(confirmation.request)} will be withdrawn.`
                : `Your entire schedule will move from ${groupLabel(confirmation.request.yourCurrentGroup)} to ${groupLabel(confirmation.request.requesterCurrentGroup)} if the swap is still eligible.`}</AlertDialogDescription>
            </AlertDialogHeader>
            {pending && <p role="status" className="text-sm">{withdrawing ? 'Withdrawing request…' : 'Completing swap…'}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel id="normal-student-swap-cancel" disabled={pending}>Cancel</AlertDialogCancel>
              <ConfirmSwapAction pending={pending} withdrawing={withdrawing} onConfirm={confirmAction} />
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </main>
  );
}
