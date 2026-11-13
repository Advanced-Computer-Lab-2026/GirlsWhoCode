import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  History,
  RefreshCw,
} from 'lucide-react';

import { Button } from '../components/ui/button.jsx';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';

import {
  completeSwapRequest,
  getEligibleSwapRequests,
  getMySwapRequests,
  withdrawSwapRequest,
} from '../api/studentFeatures.js';

function messageFrom(error, fallback) {
  return (
    error.response?.data?.error?.message ||
    error.message ||
    fallback
  );
}

function formatDateTime(value) {
  if (!value) return '—';

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function statusClasses(status) {
  if (status === 'COMPLETED') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  }

  if (status === 'OPEN') {
    return 'border-blue-300 bg-blue-50 text-blue-700';
  }

  if (status === 'WITHDRAWN') {
    return 'border-amber-300 bg-amber-50 text-amber-700';
  }

  if (status === 'EXPIRED') {
    return 'border-muted bg-muted text-muted-foreground';
  }

  return 'border-border bg-muted text-foreground';
}

function groupLabel(group) {
  return group.studyGroupNumber == null ? 'Unavailable group' : `Group ${group.studyGroupNumber}`;
}

export default function StudentSwapRequestsPage() {
  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [withdrawingRequestId, setWithdrawingRequestId] = useState('');
  const [termId, setTermId] = useState('');
  const [retry, setRetry] = useState(0);

  const [requestsState, setRequestsState] =
    useState({
      status: 'idle',
      value: [],
      error: '',
      requestKey: '',
    });

  const [historyState, setHistoryState] =
    useState({
      status: 'idle',
      value: [],
      error: '',
      requestKey: '',
    });

  const [
    completingRequestId,
    setCompletingRequestId,
  ] = useState('');

  const [
    completionMessage,
    setCompletionMessage,
  ] = useState('');

  const [
    completionError,
    setCompletionError,
  ] = useState('');

  const defaultTerm =
    selectActiveAcademicTerm(terms) ??
    terms[0] ??
    null;

  const selectedTermId =
    termId || String(defaultTerm?._id ?? '');

  const requestKey =
    `${selectedTermId}:${retry}`;

  useEffect(() => {
    if (
      termsStatus !== 'success' ||
      !selectedTermId
    ) {
      return undefined;
    }

    const controller = new AbortController();

    Promise.all([
      getEligibleSwapRequests(
        selectedTermId,
        {
          signal: controller.signal,
        },
      ),
      getMySwapRequests(
        selectedTermId,
        {
          signal: controller.signal,
        },
      ),
    ])
      .then(
        ([
          eligibleResult,
          historyResult,
        ]) => {
          if (controller.signal.aborted) {
            return;
          }

          setRequestsState({
            status: 'success',
            value:
              eligibleResult.requests ?? [],
            error: '',
            requestKey,
          });

          setHistoryState({
            status: 'success',
            value:
              historyResult.requests ?? [],
            error: '',
            requestKey,
          });
        },
      )
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }

        const errorMessage =
          messageFrom(
            error,
            'Swap requests could not be loaded.',
          );

        setRequestsState({
          status: 'error',
          value: [],
          error: errorMessage,
          requestKey,
        });

        setHistoryState({
          status: 'error',
          value: [],
          error: errorMessage,
          requestKey,
        });
      });

    return () => controller.abort();
  }, [
    termsStatus,
    selectedTermId,
    retry,
    requestKey,
  ]);

  const visibleRequests =
    requestsState.requestKey === requestKey
      ? requestsState
      : {
          ...requestsState,
          status: selectedTermId
            ? 'loading'
            : 'idle',
        };

  const visibleHistory =
    historyState.requestKey === requestKey
      ? historyState
      : {
          ...historyState,
          status: selectedTermId
            ? 'loading'
            : 'idle',
        };

  async function handleCompleteSwap(requestId) {
    setCompletionMessage('');
    setCompletionError('');
    setCompletingRequestId(requestId);

    try {
      await completeSwapRequest(requestId);

      setCompletionMessage(
        'Whole-schedule swap completed successfully.',
      );

      setRetry((value) => value + 1);
    } catch (error) {
      setCompletionError(
        messageFrom(
          error,
          'The whole-schedule swap could not be completed.',
        ),
      );
    } finally {
      setCompletingRequestId('');
    }
  }

  async function handleWithdrawSwap(requestId) {
    if (withdrawingRequestId || !window.confirm('Withdraw this whole-schedule swap request?')) return;
    setCompletionMessage('');
    setCompletionError('');
    setWithdrawingRequestId(requestId);
    try {
      await withdrawSwapRequest(requestId);
      setCompletionMessage('Whole-schedule swap request withdrawn.');
    } catch (error) {
      setCompletionError(messageFrom(error, 'The swap request could not be withdrawn.'));
    } finally {
      setRetry((value) => value + 1);
      setWithdrawingRequestId('');
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 text-foreground">
      <header className="space-y-2">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <ArrowRightLeft className="h-5 w-5" />
          </div>

          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              Swap Requests
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              View eligible whole-schedule swap
              requests and your own request history.
            </p>
          </div>
        </div>
      </header>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="w-full max-w-sm space-y-2">
          <label
            htmlFor="swap-request-term"
            className="text-sm font-medium"
          >
            Academic Term
          </label>

          <select
            id="swap-request-term"
            value={selectedTermId}
            onChange={(event) =>
              setTermId(event.target.value)
            }
            disabled={termsStatus !== 'success'}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="" disabled>
              Select an academic term
            </option>

            {terms.map((term) => (
              <option
                key={term._id}
                value={term._id}
              >
                {term.academicYear} ·{' '}
                {term.season}
              </option>
            ))}
          </select>
        </div>
      </section>

      {termsStatus === 'loading' && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          Loading academic terms…
        </p>
      )}

      {termsStatus === 'error' && (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {termsError}
        </p>
      )}

      {completionMessage && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/40 p-4 text-sm"
        >
          {completionMessage}
        </p>
      )}

      {completionError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {completionError}
        </p>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">
            Available Swap Requests
          </h2>

          <p className="text-sm text-muted-foreground">
            Open requests that you are currently
            eligible to complete.
          </p>
        </div>

        {visibleRequests.status ===
          'loading' && (
          <p
            role="status"
            className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
          >
            Checking available swap requests…
          </p>
        )}

        {visibleRequests.status ===
          'error' && (
          <section className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-5">
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {visibleRequests.error}
            </p>

            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() =>
                setRetry(
                  (value) => value + 1,
                )
              }
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </Button>
          </section>
        )}

        {visibleRequests.status ===
          'success' &&
          !visibleRequests.value.length && (
            <section className="rounded-xl border border-border bg-card p-6">
              <h3 className="font-semibold">
                No available swap requests
              </h3>

              <p className="mt-1 text-sm text-muted-foreground">
                There are currently no open
                whole-schedule swap requests that
                match your group and registered
                courses.
              </p>
            </section>
          )}

        {visibleRequests.status ===
          'success' &&
          visibleRequests.value.map(
            (request) => (
              <section
                key={request.id}
                className="space-y-5 rounded-xl border border-border bg-card p-6"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-xl font-semibold">
                      Group{' '}
                      {
                        request
                          .requesterCurrentGroup
                          .studyGroupNumber
                      }{' '}
                      → Your Group{' '}
                      {
                        request
                          .yourCurrentGroup
                          .studyGroupNumber
                      }
                    </h3>

                    <p className="mt-1 text-sm text-muted-foreground">
                      An anonymous Normal Student
                      wants to move into your
                      current group.
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Requested destinations:{' '}
                      {request.desiredGroups?.map(groupLabel).join(', ') || '—'}
                    </p>
                  </div>

                  <span className="w-fit rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                    {request.status}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg bg-muted/40 p-4">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Requester's current group
                    </p>

                    <p className="mt-1 font-semibold">
                      Group{' '}
                      {
                        request
                          .requesterCurrentGroup
                          .studyGroupNumber
                      }
                    </p>

                    <p className="text-sm text-muted-foreground">
                      {
                        request
                          .requesterCurrentGroup
                          .major
                      }{' '}
                      · Semester{' '}
                      {
                        request
                          .requesterCurrentGroup
                          .semester
                      }
                    </p>
                  </div>

                  <div className="rounded-lg bg-muted/40 p-4">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Your current group
                    </p>

                    <p className="mt-1 font-semibold">
                      Group{' '}
                      {
                        request
                          .yourCurrentGroup
                          .studyGroupNumber
                      }
                    </p>

                    <p className="text-sm text-muted-foreground">
                      {
                        request
                          .yourCurrentGroup.major
                      }{' '}
                      · Semester{' '}
                      {
                        request
                          .yourCurrentGroup.semester
                      }
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold">
                      Schedule you would receive
                    </h4>

                    <p className="text-sm text-muted-foreground">
                      This is the requester's
                      current complete schedule.
                      Their identity is hidden.
                    </p>
                  </div>

                  <ScheduleCalendar
                    schedule={{
                      ...request.requesterSchedule,
                      state:
                        'eligible swap request',
                    }}
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() =>
                      handleCompleteSwap(
                        request.id,
                      )
                    }
                    disabled={
                      completingRequestId ===
                      request.id
                    }
                  >
                    {completingRequestId ===
                    request.id
                      ? 'Completing Swap...'
                      : 'Complete Swap'}
                  </Button>
                </div>
              </section>
            ),
          )}
      </section>

      <section className="space-y-4 border-t border-border pt-8">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
            <History className="h-4 w-4" />
          </div>

          <div>
            <h2 className="text-xl font-semibold">
              My Swap Requests
            </h2>

            <p className="text-sm text-muted-foreground">
              Your submitted and completed
              whole-schedule swap requests for
              the selected term.
            </p>
          </div>
        </div>

        {visibleHistory.status ===
          'loading' && (
          <p
            role="status"
            className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
          >
            Loading your swap request history…
          </p>
        )}

        {visibleHistory.status ===
          'error' && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
          >
            {visibleHistory.error}
          </p>
        )}

        {visibleHistory.status ===
          'success' &&
          !visibleHistory.value.length && (
            <section className="rounded-xl border border-border bg-card p-6">
              <h3 className="font-semibold">
                No swap request history
              </h3>

              <p className="mt-1 text-sm text-muted-foreground">
                You have not submitted or completed a
                whole-schedule swap request for
                this term.
              </p>
            </section>
          )}

        {visibleHistory.status ===
          'success' &&
          visibleHistory.value.map(
            (request) => (
              <section
                key={request.id}
                className="space-y-4 rounded-xl border border-border bg-card p-6"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Group{' '}
                      {request.sourceGroup
                        ?.studyGroupNumber ??
                        '—'}{' '}
                      →{' '}
                      {request.status === 'COMPLETED'
                        ? `Group ${request.completedGroup?.studyGroupNumber ?? '—'}`
                        : request.desiredGroups
                        ?.map(groupLabel)
                        .join(', ') ||
                        '—'}
                    </h3>

                    <p className="text-sm text-muted-foreground">
                      {request.participantRole === 'COMPLETER' ? 'You completed this request.' : 'You submitted this request.'}
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Submitted{' '}
                      {formatDateTime(
                        request.submittedAt,
                      )}
                    </p>
                  </div>

                  <span
                    className={[
                      'w-fit rounded-full border px-3 py-1 text-xs font-medium',
                      statusClasses(
                        request.status,
                      ),
                    ].join(' ')}
                  >
                    {request.status}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-lg bg-muted/40 p-4">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      From
                    </p>

                    <p className="mt-1 font-semibold">
                      Group{' '}
                      {request.sourceGroup
                        ?.studyGroupNumber ??
                        '—'}
                    </p>

                    {request.sourceGroup && (
                      <p className="text-sm text-muted-foreground">
                        {
                          request
                            .sourceGroup.major
                        }{' '}
                        · Semester{' '}
                        {
                          request
                            .sourceGroup.semester
                        }
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg bg-muted/40 p-4">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Requester's original desired group(s)
                    </p>

                    <p className="mt-1 font-semibold">
                      {request.desiredGroups
                        ?.map(groupLabel)
                        .join(', ') ||
                        '—'}
                    </p>
                  </div>

                  {request.status ===
                    'COMPLETED' && (
                    <div className="rounded-lg bg-muted/40 p-4">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        Your completed destination
                      </p>

                      <p className="mt-1 font-semibold">
                        Group{' '}
                        {request.completedGroup
                          ?.studyGroupNumber ??
                          '—'}
                      </p>
                    </div>
                  )}
                </div>

                {request.completedAt && (
                  <p className="text-sm text-muted-foreground">
                    Completed{' '}
                    {formatDateTime(
                      request.completedAt,
                    )}
                  </p>
                )}

                {request.status === 'OPEN' && (
                  <Button type="button" variant="outline" disabled={Boolean(withdrawingRequestId)}
                    onClick={() => handleWithdrawSwap(request.id)}>
                    {withdrawingRequestId === request.id ? 'Withdrawing…' : 'Withdraw request'}
                  </Button>
                )}

                {request.withdrawnAt && (
                  <p className="text-sm text-muted-foreground">
                    Withdrawn{' '}
                    {formatDateTime(
                      request.withdrawnAt,
                    )}
                  </p>
                )}
              </section>
            ),
          )}
      </section>
    </main>
  );
}
