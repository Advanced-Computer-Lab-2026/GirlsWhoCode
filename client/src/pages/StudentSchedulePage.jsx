import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '../components/ui/button.jsx';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { StudentFeatureNavigation } from '../features/student-scheduling/StudentFeatureNavigation.jsx';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import {
  getEligibleSwapGroups,
  getStudentSchedule,
} from '../api/studentFeatures.js';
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

export function StudentSchedulePage() {
  const { studentId: routeStudentId } = useParams();
  const { status: termsStatus, terms, error: termsError } = useAcademicTerms();

  const [profileState, setProfileState] = useState({
    status: 'idle',
    profile: null,
    error: '',
  });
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
          error: messageFrom(
            error,
            'Your account profile could not be loaded.',
          ),
        });
      });

    return () => controller.abort();
  }, []);

  const profile = profileState.profile;
  const profileStatus =
    profileState.status === 'idle' ? 'loading' : profileState.status;
  const actor = actorForProfile(profile);
  const targetStudentId = routeStudentId || profile?.studentId || '';
  const canViewEligibleGroups =
    actor === 'normal_student' && !routeStudentId;
  const selectedTermId = termId || String(terms[0]?._id ?? '');
  const requestKey = `${targetStudentId}:${selectedTermId}:${retry}`;

  useEffect(() => {
    if (
      profileStatus !== 'success' ||
      !actor ||
      !targetStudentId ||
      !selectedTermId
    ) {
      return undefined;
    }

    const controller = new AbortController();

    getStudentSchedule(targetStudentId, selectedTermId, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setSchedule({
            status: 'success',
            requestKey,
            value: result.data.schedule,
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
              value: result.data,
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

  const visibleSchedule =
    schedule.requestKey === requestKey
      ? schedule
      : { ...schedule, status: selectedTermId ? 'loading' : 'idle' };

  const visibleGroups =
    groups.requestKey === requestKey
      ? groups
      : {
          ...groups,
          status:
            canViewEligibleGroups && selectedTermId ? 'loading' : 'idle',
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
    <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">
      <header className="space-y-2 print:hidden">
        <p className="text-sm font-medium text-muted-foreground">
          Student portal
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Weekly schedule
        </h1>
        {profile.studentNumber && (
          <p className="text-sm text-muted-foreground">
            Student {profile.studentNumber}
          </p>
        )}
      </header>

      <div className="print:hidden">
        <StudentFeatureNavigation actor={actor} />
      </div>

      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="min-w-64 space-y-2">
          <label htmlFor="schedule-term" className="text-sm font-medium">
            Academic term
          </label>
          <select
            id="schedule-term"
            value={selectedTermId}
            onChange={(event) => setTermId(event.target.value)}
            disabled={termsStatus !== 'success'}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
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
          onClick={() => window.print()}
          disabled={
            visibleSchedule.status !== 'success' ||
            visibleSchedule.value?.state !== 'PROCESSED'
          }
        >
          Print schedule
        </Button>
      </div>

      {termsStatus === 'loading' && (
        <p role="status">Loading academic terms…</p>
      )}
      {termsStatus === 'error' && (
        <p role="alert" className="text-destructive">
          {termsError}
        </p>
      )}
      {termsStatus === 'success' && !terms.length && (
        <p className="rounded-lg border border-border p-5 text-muted-foreground">
          No academic terms are available yet.
        </p>
      )}
      {visibleSchedule.status === 'loading' && (
        <p role="status">Loading schedule…</p>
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
            onClick={() => setRetry((value) => value + 1)}
          >
            Try again
          </Button>
        </section>
      )}

      {visibleSchedule.status === 'success' && visibleSchedule.value && (
        <ScheduleCalendar schedule={visibleSchedule.value} />
      )}

      {canViewEligibleGroups && (
        <section className="space-y-4 border-t border-border pt-6 print:hidden">
          <div>
            <h2 className="text-xl font-semibold">
              Eligible destination groups
            </h2>
            <p className="text-sm text-muted-foreground">
              Only published groups in this term with exactly the same course
              codes are shown.
            </p>
          </div>

          {visibleGroups.status === 'success' && (
            <p className="text-sm text-muted-foreground">
              Your current group:{' '}
              <span className="font-medium text-foreground">
                {visibleGroups.value.currentGroupNumber}
              </span>
            </p>
          )}

          {visibleGroups.status === 'loading' && (
            <p role="status">Checking eligible groups…</p>
          )}
          {visibleGroups.status === 'error' && (
            <p role="alert" className="text-destructive">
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
                className="rounded-lg border border-border bg-card p-5"
              >
                <summary className="cursor-pointer font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Group {group.studyGroupNumber} · {group.major} · Semester{' '}
                  {group.semester}
                </summary>
                <div className="mt-4">
                  <ScheduleCalendar
                    schedule={{ ...group, state: 'eligible destination group' }}
                  />
                </div>
              </details>
            ))}
        </section>
      )}
    </main>
  );
}