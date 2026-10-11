import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Printer, RefreshCw } from 'lucide-react';

import { Button } from '../components/ui/button.jsx';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import { getEligibleSwapGroups, getStudentSchedule } from '../api/studentFeatures.js';
import api from '../lib/api.js';

function actorForProfile(profile) {
    if (profile?.role === 'STUDENT') {
        if (profile.studentType === 'NORMAL') return 'normal_student';
        if (profile.studentType === 'ADVISING') return 'advising_student';
        return null;
    }

    return {
        ADVISOR: 'advisor',
        COORDINATOR: 'coordinator',
        ADMINISTRATOR: 'administrator',
    }[profile?.role] ?? null;
}

function messageFrom(error, fallback) {
    return error.response?.data?.error?.message || fallback;
}

export default function StudentSchedulePage() {
    const { studentId: routeStudentId } = useParams();
    const location = useLocation();
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();

    const [profileState, setProfileState] = useState({
        status: 'idle',
        profile: null,
        error: '',
    });

    const [termId, setTermId] = useState('');
    const [resolvedScheduleTermId, setResolvedScheduleTermId] = useState("");
const [resolvingTerm, setResolvingTerm] = useState(true);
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

    useEffect(() => {
        const controller = new AbortController();

        api.get('/profile/me', { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setProfileState({
                        status: 'success',
                        profile: response.data.data,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (controller.signal.aborted) return;

                if (error.response?.status === 401) {
                    setProfileState({
                        status: 'unauthenticated',
                        profile: null,
                        error: '',
                    });
                    return;
                }

                setProfileState({
                    status: 'error',
                    profile: null,
                    error: messageFrom(error, 'Your account profile could not be loaded.'),
                });
            });

        return () => controller.abort();
    }, []);

    const profile = profileState.profile;
    const profileStatus = profileState.status === 'idle'
        ? 'loading'
        : profileState.status;

    const actor = actorForProfile(profile);
    const targetStudentId = routeStudentId || profile?.studentId || '';
    const canViewEligibleGroups = actor === 'normal_student' && !routeStudentId;
    useEffect(() => {
  if (
    termsStatus !== "success" ||
    profileStatus !== "success" ||
    !targetStudentId
  ) {
    return undefined;
  }

  const controller = new AbortController();

  async function findLatestScheduleTerm() {
  setResolvingTerm(true);

  try {
    const seasonOrder = {
      WINTER: 1,
      SPRING: 2,
      SUMMER: 3,
      FALL: 4,
      AUTUMN: 4,
    };

    const sortedTerms = [...terms].sort((a, b) => {
      const yearA = Number(String(a.academicYear).split("/")[0]);
      const yearB = Number(String(b.academicYear).split("/")[0]);

      if (yearA !== yearB) return yearB - yearA;

      return (
        (seasonOrder[String(b.season).toUpperCase()] ?? 0) -
        (seasonOrder[String(a.season).toUpperCase()] ?? 0)
      );
    });

    for (const term of sortedTerms) {
      if (controller.signal.aborted) return;

      try {
        const result = await getStudentSchedule(
          targetStudentId,
          String(term._id),
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        if (result?.schedule) {
          setResolvedScheduleTermId(String(term._id));
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;

        // A term with no saved schedule may return 404.
        // Continue searching older terms in that case.
        if (error.response?.status === 404) {
          continue;
        }

        throw error;
      }
    }

    if (!controller.signal.aborted) {
      setResolvedScheduleTermId("");
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      console.error("Unable to find latest schedule term:", error);
    }
  } finally {
    if (!controller.signal.aborted) {
      setResolvingTerm(false);
    }
  }
}
  findLatestScheduleTerm();

  return () => controller.abort();
}, [termsStatus, terms, profileStatus, targetStudentId]);
    const selectedTermId = termId || resolvedScheduleTermId;
    const requestKey = `${targetStudentId}:${selectedTermId}:${retry}`;

    useEffect(() => {
        if (
            profileStatus !== 'success' ||
            !actor ||
            !targetStudentId ||
            !selectedTermId
        ) return undefined;

        const controller = new AbortController();

        getStudentSchedule(targetStudentId, selectedTermId, {
            signal: controller.signal,
        })
            .then((result) => {
                if (!controller.signal.aborted) {
                    setSchedule({
                        status: 'success',
                        requestKey,
                        value: result.schedule,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setSchedule({
                        status: 'error',
                        requestKey,
                        value: null,
                        error: messageFrom(error, 'The schedule could not be loaded.'),
                    });
                }
            });

        if (canViewEligibleGroups) {
            getEligibleSwapGroups(targetStudentId, selectedTermId, {
                signal: controller.signal,
            })
                .then((result) => {
                    if (!controller.signal.aborted) {
                        setGroups({
                            status: 'success',
                            requestKey,
                            value: result,
                            error: '',
                        });
                    }
                })
                .catch((error) => {
                    if (!controller.signal.aborted) {
                        setGroups({
                            status: 'error',
                            requestKey,
                            value: null,
                            error: messageFrom(error, 'Eligible groups could not be loaded.'),
                        });
                    }
                });
        }

        return () => controller.abort();
    }, [
        profileStatus,
        actor,
        targetStudentId,
        selectedTermId,
        retry,
        requestKey,
        canViewEligibleGroups,
    ]);

    const visibleSchedule = schedule.requestKey === requestKey
        ? schedule
        : {
            ...schedule,
            status: selectedTermId ? 'loading' : 'idle',
        };

    const visibleGroups = groups.requestKey === requestKey
        ? groups
        : {
            ...groups,
            status: canViewEligibleGroups && selectedTermId ? 'loading' : 'idle',
        };

    if (profileStatus === 'loading') {
        return (
            <main className="mx-auto max-w-7xl p-6" role="status">
                Checking your session…
            </main>
        );
    }

    if (profileStatus === 'unauthenticated') {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                Please sign in to view this schedule.
            </main>
        );
    }

    if (profileStatus === 'error') {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                {profileState.error}
            </main>
        );
    }

    if (!actor) {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                This account cannot access scheduling.
            </main>
        );
    }

    if (!targetStudentId) {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                A student profile is required to view this schedule.
            </main>
        );
    }

    return (
        <main className="mx-auto max-w-7xl space-y-6 text-foreground">
            <header className="space-y-2 print:hidden">
                {actor === 'administrator' && routeStudentId && location.pathname.startsWith('/admin/students/') && (
                    <Button
                        variant="outline"
                        render={<Link to={`/admin/students?${new URLSearchParams({ studentId: routeStudentId })}`} />}
                    >
                        <ArrowLeft aria-hidden="true" className="size-4" />
                        Back to Student Profile
                    </Button>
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
                            View the current academic schedule for the selected term.
                        </p>
                    </div>
                </div>

                {profile.studentNumber && !routeStudentId && (
                    <p className="text-sm text-muted-foreground">
                        Student ID:{' '}
                        <span className="font-medium text-foreground">
                            {profile.studentNumber}
                        </span>
                    </p>
                )}
            </header>

            <section className="rounded-xl border border-border bg-card p-5 print:hidden">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="w-full max-w-sm space-y-2">
                        <label htmlFor="schedule-term" className="text-sm font-medium">
                            Academic Term
                        </label>

                        <select
  id="schedule-term"
  value={selectedTermId}
  onChange={(event) => setTermId(event.target.value)}
  disabled={termsStatus !== "success" || resolvingTerm}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <option value="" disabled>
  {resolvingTerm
    ? "Finding latest schedule..."
    : "Select an academic term"}
</option>
                            {terms.map((term) => (
                                <option key={term._id} value={term._id}>
                                    {term.academicYear} · {term.season}
                                </option>
                            ))}
                        </select>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => window.print()}
                        disabled={
                            visibleSchedule.status !== 'success' ||
                            visibleSchedule.value?.state !== 'PROCESSED'
                        }
                    >
                        <Printer className="h-4 w-4" />
                        Print Schedule
                    </Button>
                </div>
            </section>

            {termsStatus === 'loading' && (
                <p role="status" className="text-sm text-muted-foreground">
                    Loading academic terms…
                </p>
            )}

            {termsStatus === 'error' && (
                <p role="alert" className="text-sm text-destructive">
                    {termsError}
                </p>
            )}

            {termsStatus === 'success' && !terms.length && (
                <p className="rounded-lg border border-border p-5 text-muted-foreground">
                    No academic terms are available yet.
                </p>
            )}

            <section className="space-y-4">
                <div>
                    <h2 className="text-xl font-semibold">Current Schedule</h2>
                    <p className="text-sm text-muted-foreground">
                        Weekly classes for the selected academic term.
                    </p>
                </div>

                {visibleSchedule.status === 'loading' && (
                    <div
                        role="status"
                        className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
                    >
                        Loading schedule…
                    </div>
                )}

                {visibleSchedule.status === 'error' && (
                    <section
                        role="alert"
                        className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-5"
                    >
                        <p>{visibleSchedule.error}</p>

                        <Button
                            type="button"
                            variant="outline"
                            className="gap-2"
                            onClick={() => setRetry((value) => value + 1)}
                        >
                            <RefreshCw className="h-4 w-4" />
                            Try Again
                        </Button>
                    </section>
                )}

                {visibleSchedule.status === 'success' && visibleSchedule.value && (
                    <ScheduleCalendar schedule={visibleSchedule.value} />
                )}

                {visibleSchedule.status === 'success' && !visibleSchedule.value && (
                    <div className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                        No schedule is available for this term.
                    </div>
                )}
            </section>

            {canViewEligibleGroups && (
                <section className="space-y-4 border-t border-border pt-6 print:hidden">
                    <div>
                        <h2 className="text-xl font-semibold">
                            Eligible Destination Groups
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            View compatible full schedules available for a whole-schedule swap.
                        </p>
                    </div>

                    {visibleGroups.status === 'success' && (
                        <div className="rounded-lg bg-muted/40 p-3 text-sm">
                            Current Group:{' '}
                            <span className="font-medium">
                                {visibleGroups.value.currentGroupNumber}
                            </span>
                        </div>
                    )}

                    {visibleGroups.status === 'loading' && (
                        <p role="status" className="text-sm text-muted-foreground">
                            Checking eligible groups…
                        </p>
                    )}

                    {visibleGroups.status === 'error' && (
                        <p role="alert" className="text-sm text-destructive">
                            {visibleGroups.error}
                        </p>
                    )}

                    {visibleGroups.status === 'success' &&
                        !visibleGroups.value.groups.length && (
                            <p className="rounded-lg border border-border p-5 text-muted-foreground">
                                No eligible destination groups are available for this term.
                            </p>
                        )}

                    {visibleGroups.status === 'success' &&
                        visibleGroups.value.groups.map((group) => (
                            <details
                                key={group.templateId}
                                className="rounded-xl border border-border bg-card p-5"
                            >
                                <summary className="cursor-pointer font-semibold">
                                    Group {group.studyGroupNumber} · {group.major} · Semester {group.semester}
                                </summary>

                                <div className="mt-4">
                                    <ScheduleCalendar
                                        schedule={{
                                            ...group,
                                            state: 'eligible destination group',
                                        }}
                                    />
                                </div>
                            </details>
                        ))}
                </section>
            )}
        </main>
    );
}