import { useEffect, useState } from 'react';
import {
    Link,
    useLocation,
    useParams,
} from 'react-router-dom';
import { ArrowLeft, CalendarDays, LoaderCircle, Printer, RefreshCw } from 'lucide-react';

import { Button } from '../components/ui/button.jsx';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { StaffStudentScheduleView } from '../components/scheduling/StaffStudentScheduleView.jsx';
import { CalendarSyncPanel } from '../features/student-scheduling/CalendarSyncPanel.jsx';
import { AdvisingScheduleWorkspace } from '../features/student-scheduling/AdvisingScheduleWorkspace.jsx';
import { describeScheduleFailure } from '../features/student-scheduling/scheduleFailure.js';
import { describeStudentError } from '../features/student-scheduling/studentScheduleErrors.js';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import '../features/student-scheduling/studentSchedulePrint.css';

import {
    getEligibleSwapGroups,
    getStudentSchedule,
    submitSwapRequest,
} from '../api/studentFeatures.js';

import api from '../lib/api.js';

function actorForProfile(profile) {
    if (profile?.role === 'STUDENT') {
        if (profile.studentType === 'NORMAL') {
            return 'normal_student';
        }

        if (profile.studentType === 'ADVISING') {
            return 'advising_student';
        }

        return null;
    }

    return (
        {
            ADVISOR: 'advisor',
            COORDINATOR: 'coordinator',
            ADMINISTRATOR: 'administrator',
        }[profile?.role] ?? null
    );
}

function messageFrom(error, fallback) {
    return (
        error.response?.data?.error?.message ||
        error.message ||
        fallback
    );
}

export default function StudentSchedulePage({ inStudentWorkspace = false }) {
    const { studentId: routeStudentId } =
        useParams();

    const location = useLocation();

    const {
        status: termsStatus,
        terms,
        error: termsError,
        retry: retryTerms,
    } = useAcademicTerms();

    const [profileState, setProfileState] =
        useState({
            status: 'idle',
            profile: null,
            error: '',
        });

    const [profileRetry, setProfileRetry] = useState(0);
    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);

    const [schedule, setSchedule] = useState({
        status: 'idle',
        requestKey: '',
        value: null,
        error: '',
    });

    const [groups, setGroups] = useState({
        status: 'idle',
        requestKey: '',
        value: null,
        error: '',
    });

    /*
     * Req 35:
     * Selected destination groups are stored
     * separately for each loaded schedule/term.
     */
    const [
        selectedGroupsByRequestKey,
        setSelectedGroupsByRequestKey,
    ] = useState({});

    const [
        swapSubmissionState,
        setSwapSubmissionState,
    ] = useState({
        status: 'idle',
        message: '',
        error: '',
    });

    useEffect(() => {
        const controller =
            new AbortController();
        setProfileState({ status: 'loading', profile: null, error: '' });

        api.get('/profile/me', {
            signal: controller.signal,
            timeout: 12000,
        })
            .then((response) => {
                if (
                    !controller.signal.aborted
                ) {
                    setProfileState({
                        status: 'success',
                        profile:
                            response.data.data,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (
                    controller.signal.aborted
                ) {
                    return;
                }

                if (
                    error.response?.status ===
                    401
                ) {
                    setProfileState({
                        status:
                            'unauthenticated',
                        profile: null,
                        error: '',
                    });

                    return;
                }

                setProfileState({
                    status: 'error',
                    profile: null,
                    error: describeStudentError(error, 'profile lookup'),
                });
            });

        return () => controller.abort();
    }, [profileRetry]);

    const profile = profileState.profile;

    const profileStatus =
        profileState.status === 'idle'
            ? 'loading'
            : profileState.status;

    const actor = actorForProfile(profile);

    const targetStudentId =
        routeStudentId ||
        profile?.studentId ||
        '';

    const canViewEligibleGroups =
        actor === 'normal_student' &&
        !routeStudentId;

    const defaultTerm =
        selectActiveAcademicTerm(terms) ??
        terms[0] ??
        null;

    const selectedTermId =
        termId ||
        String(defaultTerm?._id ?? '');

    const requestKey =
        `${targetStudentId}:${selectedTermId}:${retry}`;

    const selectedTemplateIds =
        selectedGroupsByRequestKey[
            requestKey
        ] ?? [];

    useEffect(() => {
        if (
            profileStatus !== 'success' ||
            !actor ||
            !targetStudentId ||
            !selectedTermId
        ) {
            return undefined;
        }

        const controller =
            new AbortController();

        getStudentSchedule(
            targetStudentId,
            selectedTermId,
            {
                signal: controller.signal,
            },
        )
            .then((result) => {
                if (
                    !controller.signal.aborted
                ) {
                    setSchedule({
                        status: 'success',
                        requestKey,
                        value:
                            result.schedule,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (
                    !controller.signal.aborted
                ) {
                    const failure =
                        describeScheduleFailure(
                            error,
                        );

                    setSchedule({
                        status: 'error',
                        requestKey,
                        value: null,
                        error:
                            failure.message,
                        failureKind:
                            failure.kind,
                    });
                }
            });

        if (canViewEligibleGroups) {
            getEligibleSwapGroups(
                targetStudentId,
                selectedTermId,
                {
                    signal:
                        controller.signal,
                },
            )
                .then((result) => {
                    if (
                        !controller.signal
                            .aborted
                    ) {
                        setGroups({
                            status:
                                'success',
                            requestKey,
                            value: result,
                            error: '',
                        });
                    }
                })
                .catch((error) => {
                    if (
                        !controller.signal
                            .aborted
                    ) {
                        setGroups({
                            status:
                                'error',
                            requestKey,
                            value: null,
                            error:
                                messageFrom(
                                    error,
                                    'Eligible groups could not be loaded.',
                                ),
                        });
                    }
                });
        }

        return () =>
            controller.abort();
    }, [
        profileStatus,
        actor,
        targetStudentId,
        selectedTermId,
        retry,
        requestKey,
        canViewEligibleGroups,
    ]);

    const visibleSchedule =
        schedule.requestKey === requestKey
            ? schedule
            : {
                  ...schedule,
                  status: selectedTermId
                      ? 'loading'
                      : 'idle',
              };

    const visibleGroups =
        groups.requestKey === requestKey
            ? groups
            : {
                  ...groups,
                  status:
                      canViewEligibleGroups &&
                      selectedTermId
                          ? 'loading'
                          : 'idle',
              };

    function handleGroupSelection(
        templateId,
        checked,
    ) {
        setSelectedGroupsByRequestKey(
            (current) => {
                const currentSelection =
                    current[requestKey] ??
                    [];

                const nextSelection =
                    checked
                        ? [
                              ...new Set([
                                  ...currentSelection,
                                  templateId,
                              ]),
                          ]
                        : currentSelection.filter(
                              (id) =>
                                  id !==
                                  templateId,
                          );

                return {
                    ...current,
                    [requestKey]:
                        nextSelection,
                };
            },
        );
    }

    async function handleSubmitSwapRequest() {
        if (
            selectedTemplateIds.length === 0
        ) {
            setSwapSubmissionState({
                status: 'error',
                message: '',
                error:
                    'Select at least one desired destination group.',
            });

            return;
        }

        setSwapSubmissionState({
            status: 'submitting',
            message: '',
            error: '',
        });

        try {
            await submitSwapRequest(
                selectedTermId,
                selectedTemplateIds,
            );

            setSwapSubmissionState({
                status: 'success',
                message:
                    'Whole-schedule swap request submitted successfully.',
                error: '',
            });

            setSelectedGroupsByRequestKey(
                (current) => ({
                    ...current,
                    [requestKey]: [],
                }),
            );
        } catch (error) {
            setSwapSubmissionState({
                status: 'error',
                message: '',
                error: messageFrom(
                    error,
                    'The whole-schedule swap request could not be submitted.',
                ),
            });
        }
    }

    if (
        profileStatus === 'loading'
    ) {
        return (
            <main className="mx-auto max-w-7xl p-6" role="status" aria-live="polite">
                <div className="flex items-center gap-3 rounded-xl border border-[#dce5ef] bg-white px-5 py-5 text-[#294663]">
                    <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden="true" />
                    <div>
                        <h1 className="text-base font-semibold">{new URLSearchParams(location.search).has('calendar') ? 'Returning from Google Calendar' : 'Opening your schedule'}</h1>
                        <p className="mt-0.5 text-sm text-[#536a80]">Checking your university session before loading your timetable…</p>
                    </div>
                </div>
            </main>
        );
    }

    if (
        profileStatus ===
        'unauthenticated'
    ) {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                <p>Please sign in to view this schedule.</p>
                <Link to="/login" className="mt-3 inline-flex rounded-lg border px-4 py-2 font-semibold underline-offset-2 hover:underline">Sign in again</Link>
            </main>
        );
    }

    if (
        profileStatus === 'error'
    ) {
        return (
            <main className="mx-auto max-w-7xl space-y-3 p-6">
                <p role="alert" className="text-sm text-red-700">{profileState.error}</p>
                <Button variant="outline" type="button" onClick={() => setProfileRetry(value => value + 1)}>
                    <RefreshCw className="size-4" /> Retry profile
                </Button>
            </main>
        );
    }

    if (!actor) {
        return (
            <main
                className="mx-auto max-w-7xl p-6"
                role="alert"
            >
                This account cannot access
                scheduling.
            </main>
        );
    }

    if (!targetStudentId) {
        return (
            <main
                className="mx-auto max-w-7xl p-6"
                role="alert"
            >
                A student profile is required
                to view this schedule.
            </main>
        );
    }

    // Students' own advising workflow is composed in its own feature component.
    // Normal Students and staff continue through their existing routes below.
    if (actor === 'advising_student' && !routeStudentId) {
        return <AdvisingScheduleWorkspace
            profile={profile} visibleSchedule={visibleSchedule}
            terms={terms} termsStatus={termsStatus} termsError={termsError}
            selectedTermId={selectedTermId} onTermChange={setTermId}
            retryTerms={retryTerms} onRetry={() => setRetry(value => value + 1)}
            callbackResult={new URLSearchParams(location.search).get('calendar')}
        />;
    }

    // Staff views reuse the same read-only timetable as the Student portal.
    // Keep the existing schedule fetching, role checks and term selection intact.
    if (routeStudentId && (actor === 'administrator' || actor === 'coordinator')) {
        return (
            <StaffStudentScheduleView
                inStudentWorkspace={inStudentWorkspace}
                actor={actor}
                studentId={routeStudentId}
                terms={terms}
                termsStatus={termsStatus}
                termsError={termsError}
                onRetryTerms={retryTerms}
                selectedTermId={selectedTermId}
                onTermChange={setTermId}
                scheduleState={visibleSchedule}
                onRetrySchedule={() => setRetry(value => value + 1)}
            />
        );
    }

    return (
        <main className="mx-auto max-w-7xl space-y-6 text-foreground">
            <header className="space-y-2 print:hidden">
                {routeStudentId &&
                    (actor === 'administrator' ||
                        actor === 'coordinator') && (
                        <div>
                            <Button
                                variant="outline"
                                size="sm"
                                render={
                                    <Link
                                        to={
                                            actor === 'coordinator'
                                                ? `/coordinator/students?studentId=${encodeURIComponent(
                                                      routeStudentId
                                                  )}`
                                                : `/admin/students?studentId=${encodeURIComponent(
                                                      routeStudentId
                                                  )}`
                                        }
                                    />
                                }
                                className="h-8 gap-1.5 text-xs font-medium"
                            >
                                <ArrowLeft
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                Back to student details
                            </Button>
                        </div>
                    )}

                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <CalendarDays className="h-5 w-5" />
                    </div>

                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight">
                            Weekly Schedule
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            View the current
                            academic schedule
                            for the selected
                            term.
                        </p>
                    </div>
                </div>

                {profile.studentNumber &&
                    !routeStudentId && (
                        <p className="text-sm text-muted-foreground">
                            Student ID:{' '}
                            <span className="font-medium text-foreground">
                                {
                                    profile.studentNumber
                                }
                            </span>
                        </p>
                    )}
            </header>

            <section className="rounded-xl border border-border bg-card p-5 print:hidden">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="w-full max-w-sm space-y-2">
                        <label
                            htmlFor="schedule-term"
                            className="text-sm font-medium"
                        >
                            Academic Term
                        </label>

                        <select
                            id="schedule-term"
                            value={
                                selectedTermId
                            }
                            onChange={(
                                event,
                            ) =>
                                setTermId(
                                    event
                                        .target
                                        .value,
                                )
                            }
                            disabled={
                                termsStatus !==
                                'success'
                            }
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <option
                                value=""
                                disabled
                            >
                                Select an
                                academic term
                            </option>

                            {terms.map(
                                (term) => (
                                    <option
                                        key={
                                            term._id
                                        }
                                        value={
                                            term._id
                                        }
                                    >
                                        {
                                            term.academicYear
                                        }{' '}
                                        ·{' '}
                                        {
                                            term.season
                                        }
                                    </option>
                                ),
                            )}
                        </select>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() =>
                            window.print()
                        }
                        disabled={
                            visibleSchedule.status !==
                                'success' ||
                            visibleSchedule
                                .value
                                ?.state !==
                                'PROCESSED'
                        }
                    >
                        <Printer className="h-4 w-4" />
                        Print Schedule
                    </Button>
                </div>
            </section>

            {termsStatus ===
                'loading' && (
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

            {termsStatus ===
                'success' &&
                !terms.length && (
                    <p className="rounded-lg border border-border p-5 text-muted-foreground">
                        No academic terms
                        are available yet.
                    </p>
                )}

            {actor === 'normal_student' && !routeStudentId && (
                <CalendarSyncPanel
                    termId={selectedTermId}
                    schedule={visibleSchedule.status === 'success' ? visibleSchedule.value : null}
                    callbackResult={new URLSearchParams(location.search).get('calendar')}
                />
            )}

            <section className="space-y-4">
                <div className="print:hidden">
                    <h2 className="text-xl font-semibold">
                        Current Schedule
                    </h2>

                    <p className="text-sm text-muted-foreground">
                        Weekly classes for the
                        selected academic term.
                    </p>
                </div>

                {visibleSchedule.status ===
                    'loading' && (
                    <div
                        role="status"
                        className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
                    >
                        Loading schedule…
                    </div>
                )}

                {visibleSchedule.status ===
                    'error' && (
                    <section
                        role={
                            visibleSchedule.failureKind ===
                            'error'
                                ? 'alert'
                                : 'status'
                        }
                        className={
                            visibleSchedule.failureKind ===
                            'error'
                                ? 'space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-5'
                                : 'space-y-3 rounded-lg border border-border bg-muted/30 p-5'
                        }
                    >
                        <p>
                            {
                                visibleSchedule.error
                            }
                        </p>

                        <Button
                            type="button"
                            variant="outline"
                            className="gap-2"
                            onClick={() =>
                                setRetry(
                                    (
                                        value,
                                    ) =>
                                        value +
                                        1,
                                )
                            }
                        >
                            <RefreshCw className="h-4 w-4" />
                            Try Again
                        </Button>
                    </section>
                )}

                {visibleSchedule.status ===
                    'success' &&
                    visibleSchedule.value && (
                        <ScheduleCalendar
                            schedule={
                                visibleSchedule.value
                            }
                        />
                    )}

                {visibleSchedule.status ===
                    'success' &&
                    !visibleSchedule.value && (
                        <div className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                            No schedule is
                            available for this
                            term.
                        </div>
                    )}
            </section>

            {canViewEligibleGroups && (
                <section className="space-y-4 border-t border-border pt-6 print:hidden">
                    <div>
                        <h2 className="text-xl font-semibold">
                            Eligible Destination
                            Groups
                        </h2>

                        <p className="text-sm text-muted-foreground">
                            Select one or more
                            compatible groups
                            for your
                            whole-schedule swap
                            request.
                        </p>
                    </div>

                    {visibleGroups.status ===
                        'success' && (
                        <div className="rounded-lg bg-muted/40 p-3 text-sm">
                            Current Group:{' '}
                            <span className="font-medium">
                                {
                                    visibleGroups
                                        .value
                                        .currentGroupNumber
                                }
                            </span>
                        </div>
                    )}

                    {visibleGroups.status ===
                        'loading' && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Checking eligible
                            groups…
                        </p>
                    )}

                    {visibleGroups.status ===
                        'error' && (
                        <p
                            role="alert"
                            className="text-sm text-destructive"
                        >
                            {
                                visibleGroups.error
                            }
                        </p>
                    )}

                    {visibleGroups.status ===
                        'success' &&
                        !visibleGroups.value
                            .groups.length && (
                            <p className="rounded-lg border border-border p-5 text-muted-foreground">
                                No eligible
                                destination
                                groups are
                                available for
                                this term.
                            </p>
                        )}

                    {visibleGroups.status ===
                        'success' &&
                        visibleGroups.value.groups.map(
                            (group) => {
                                const isSelected =
                                    selectedTemplateIds.includes(
                                        group.templateId,
                                    );

                                return (
                                    <div
                                        key={
                                            group.templateId
                                        }
                                        className={[
                                            'rounded-xl border bg-card',
                                            isSelected
                                                ? 'border-foreground'
                                                : 'border-border',
                                        ].join(
                                            ' ',
                                        )}
                                    >
                                        <div className="flex items-center gap-3 border-b border-border p-4">
                                            <input
                                                id={`swap-group-${group.templateId}`}
                                                type="checkbox"
                                                checked={
                                                    isSelected
                                                }
                                                onChange={(
                                                    event,
                                                ) =>
                                                    handleGroupSelection(
                                                        group.templateId,
                                                        event
                                                            .target
                                                            .checked,
                                                    )
                                                }
                                                className="h-4 w-4"
                                            />

                                            <label
                                                htmlFor={`swap-group-${group.templateId}`}
                                                className="cursor-pointer font-semibold"
                                            >
                                                Select
                                                Group{' '}
                                                {
                                                    group.studyGroupNumber
                                                }
                                            </label>
                                        </div>

                                        <details className="p-5">
                                            <summary className="cursor-pointer font-semibold">
                                                Group{' '}
                                                {
                                                    group.studyGroupNumber
                                                }{' '}
                                                ·{' '}
                                                {
                                                    group.major
                                                }{' '}
                                                ·
                                                Semester{' '}
                                                {
                                                    group.semester
                                                }
                                            </summary>

                                            <div className="mt-4">
                                                <ScheduleCalendar
                                                    schedule={{
                                                        ...group,
                                                        state:
                                                            'eligible destination group',
                                                    }}
                                                />
                                            </div>
                                        </details>
                                    </div>
                                );
                            },
                        )}

                    {swapSubmissionState.status ===
                        'success' && (
                        <p
                            role="status"
                            className="rounded-lg border border-border bg-muted/40 p-4 text-sm"
                        >
                            {
                                swapSubmissionState.message
                            }
                        </p>
                    )}

                    {swapSubmissionState.status ===
                        'error' && (
                        <p
                            role="alert"
                            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
                        >
                            {
                                swapSubmissionState.error
                            }
                        </p>
                    )}

                    {visibleGroups.status ===
                        'success' &&
                        visibleGroups.value.groups
                            .length > 0 && (
                            <div className="flex justify-end">
                                <Button
                                    type="button"
                                    onClick={
                                        handleSubmitSwapRequest
                                    }
                                    disabled={
                                        selectedTemplateIds.length ===
                                            0 ||
                                        swapSubmissionState.status ===
                                            'submitting'
                                    }
                                >
                                    {swapSubmissionState.status ===
                                    'submitting'
                                        ? 'Submitting Request...'
                                        : 'Submit Swap Request'}
                                </Button>
                            </div>
                        )}
                </section>
            )}
        </main>
    );
}