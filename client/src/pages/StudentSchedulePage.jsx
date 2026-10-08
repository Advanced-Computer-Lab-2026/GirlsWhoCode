import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../lib/api.js';
import { getStudentSchedule } from '../services/studentScheduleApi.js';

const DAYS = [
  { number: 1, name: 'Monday' },
  { number: 2, name: 'Tuesday' },
  { number: 3, name: 'Wednesday' },
  { number: 4, name: 'Thursday' },
  { number: 5, name: 'Friday' },
  { number: 6, name: 'Saturday' },
  { number: 7, name: 'Sunday' },
];

export default function StudentSchedulePage() {
  const { studentId: routeStudentId } = useParams();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [terms, setTerms] = useState([]);
  const [termId, setTermId] = useState('');
  const [pageStatus, setPageStatus] = useState('loading');
  const [pageError, setPageError] = useState('');

  const [scheduleResult, setScheduleResult] = useState({
    requestKey: '',
    status: 'idle',
    schedule: null,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      api.get('/profile/me', { signal: controller.signal }),
      api.get('/academic-terms', { signal: controller.signal }),
    ])
      .then(([profileResponse, termsResponse]) => {
        setProfile(profileResponse.data.data);
        setTerms(termsResponse.data.data);
        setPageStatus('ready');
      })
      .catch((requestError) => {
        if (requestError.code === 'ERR_CANCELED') return;

        if (requestError.response?.status === 401) {
          navigate('/login', { replace: true });
          return;
        }

        setPageError('Could not load your profile or academic terms.');
        setPageStatus('error');
      });

    return () => controller.abort();
  }, [navigate]);

  const studentId = routeStudentId || profile?.studentId;
  const selectedTermId = termId || String(terms[0]?._id || '');
  const scheduleRequestKey =
    studentId && selectedTermId ? `${studentId}:${selectedTermId}` : '';

  const requestMatchesCurrentSelection =
    scheduleRequestKey !== '' &&
    scheduleResult.requestKey === scheduleRequestKey;

  const schedule = requestMatchesCurrentSelection
    ? scheduleResult.schedule
    : null;

  const scheduleStatus = !scheduleRequestKey
    ? 'idle'
    : requestMatchesCurrentSelection
      ? scheduleResult.status
      : 'loading';

  const scheduleError = requestMatchesCurrentSelection
    ? scheduleResult.error
    : '';

  useEffect(() => {
    if (pageStatus !== 'ready' || !scheduleRequestKey) return;

    const controller = new AbortController();

    getStudentSchedule(studentId, selectedTermId, {
      signal: controller.signal,
    })
      .then((result) => {
        setScheduleResult({
          requestKey: scheduleRequestKey,
          status: 'success',
          schedule: result,
          error: '',
        });
      })
      .catch((requestError) => {
        if (requestError.code === 'ERR_CANCELED') return;

        setScheduleResult({
          requestKey: scheduleRequestKey,
          status: 'error',
          schedule: null,
          error:
            requestError.response?.data?.error?.message ||
            'Could not load this schedule.',
        });
      });

    return () => controller.abort();
  }, [pageStatus, studentId, selectedTermId, scheduleRequestKey]);

  if (pageStatus === 'loading') {
    return <main className="p-8" role="status">Loading schedule page…</main>;
  }

  if (pageStatus === 'error') {
    return <main className="p-8" role="alert">{pageError}</main>;
  }

  if (!studentId) {
    return (
      <main className="p-8" role="alert">
        A student profile is required to view this schedule.
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6 text-foreground">
      <header>
        <h1 className="text-3xl font-semibold">Weekly schedule</h1>
        {schedule?.studentNumber && (
          <p className="text-muted-foreground">
            Student {schedule.studentNumber}
          </p>
        )}
      </header>

      {terms.length > 0 && (
        <div className="max-w-sm space-y-2">
          <label htmlFor="schedule-term" className="text-sm font-medium">
            Academic term
          </label>
          <select
            id="schedule-term"
            value={selectedTermId}
            onChange={(event) => setTermId(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          >
            {terms.map((term) => (
              <option key={term._id} value={term._id}>
                {term.academicYear} · {term.season}
              </option>
            ))}
          </select>
        </div>
      )}

      {terms.length === 0 && (
        <p className="text-muted-foreground">No academic terms are available.</p>
      )}

      {scheduleStatus === 'loading' && (
        <p role="status">Loading schedule…</p>
      )}

      {scheduleStatus === 'error' && (
        <p role="alert" className="text-destructive">{scheduleError}</p>
      )}

      {scheduleStatus === 'success' && schedule && (
        <>
          <p>{schedule.scheduleType} schedule · {schedule.state}</p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {DAYS.map((day) => {
              const slots = schedule.courses
                .flatMap((course) =>
                  course.slots
                    .filter((slot) => slot.day === day.number)
                    .map((slot) => ({ course, slot })),
                )
                .sort((a, b) =>
                  a.slot.startTime.localeCompare(b.slot.startTime),
                );

              return (
                <section
                  key={day.number}
                  aria-label={day.name}
                  className="min-h-48 rounded-lg border border-border bg-card p-4"
                >
                  <h2 className="mb-3 font-semibold">{day.name}</h2>

                  {slots.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {(schedule.daysOff ?? []).includes(day.number)
                        ? 'Day off'
                        : 'No scheduled classes'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {slots.map(({ course, slot }) => (
                        <article
                          key={`${course.courseOfferingId}-${slot.slotId}`}
                          className="rounded-md border border-border p-3"
                        >
                          <p className="font-medium">
                            {course.courseCode} · {course.courseName}
                          </p>
                          <p className="text-sm">
                            {slot.startTime}–{slot.endTime}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {slot.type.toLowerCase()} · Group {slot.groupNumber}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {slot.room}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}