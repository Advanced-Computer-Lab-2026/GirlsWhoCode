import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpenCheck, CalendarDays, ClipboardList, RefreshCw } from 'lucide-react';
import api from '../lib/api.js';
import { Button } from '../components/ui/button.jsx';
import { getMandatoryCourseCandidates, getStudentPreferences, getStudentSchedule } from '../api/studentFeatures.js';
import { useAuth } from '../context/useAuth';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';

function messageFrom(error) {
    return error.response?.data?.error?.message || 'This information could not be loaded.';
}

function formatTimestamp(value) {
    if (!value) return 'Not recorded';
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

function formatDays(days = []) {
    const labels = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return days.map((day) => labels[day - 1] ?? `Day ${day}`).join(', ') || 'None';
}

function formatTimeRange(range) {
    const start = `${String(Math.floor(range.startTime / 60)).padStart(2, '0')}:${String(range.startTime % 60).padStart(2, '0')}`;
    const end = `${String(Math.floor(range.endTime / 60)).padStart(2, '0')}:${String(range.endTime % 60).padStart(2, '0')}`;
    return `${start}–${end}`;
}

export function StaffStudentSchedulingPage() {
    const { studentId } = useParams();
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [profileState, setProfileState] = useState({ status: 'loading', profile: null, error: '' });
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);
    const [schedule, setSchedule] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [preferences, setPreferences] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [mandatory, setMandatory] = useState({ status: 'idle', requestKey: '', data: null, error: '' });

    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;
        const controller = new AbortController();

        api.get('/profile/me', { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setProfileState({
                    status: 'success',
                    profile: response.data.data,
                    error: '',
                });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setProfileState({
                    status: 'error',
                    profile: null,
                    error: messageFrom(error),
                });
            });

        return () => controller.abort();
    }, [authLoading, isAuthenticated]);

    const actor = {
        ADVISOR: 'advisor',
        COORDINATOR: 'coordinator',
    }[profileState.profile?.role] ?? null;

    const portalPath = actor === 'advisor'
        ? studentId
            ? `/advisor/students/${encodeURIComponent(studentId)}`
            : '/advisor/students'
        : '/coordinator/students';

    const selectedTermId = termId || String(terms[0]?._id ?? '');
    const requestKey = `${studentId ?? ''}:${selectedTermId}:${profileState.profile?.userId ?? ''}:${retry}`;

    useEffect(() => {
        if (!studentId || !selectedTermId || !actor) return undefined;
        const controller = new AbortController();

        getStudentSchedule(studentId, selectedTermId, { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setSchedule({
                    status: 'success',
                    requestKey,
                    data: response.schedule,
                    error: '',
                });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setSchedule({
                    status: 'error',
                    requestKey,
                    data: null,
                    error: messageFrom(error),
                });
            });

        getStudentPreferences(studentId, selectedTermId, { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setPreferences({
                    status: 'success',
                    requestKey,
                    data: response.data,
                    error: '',
                });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setPreferences({
                    status: 'error',
                    requestKey,
                    data: null,
                    error: messageFrom(error),
                });
            });

        getMandatoryCourseCandidates(studentId, selectedTermId, { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setMandatory({
                    status: 'success',
                    requestKey,
                    data: response,
                    error: '',
                });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setMandatory({
                    status: 'error',
                    requestKey,
                    data: null,
                    error: messageFrom(error),
                });
            });

        return () => controller.abort();
    }, [studentId, selectedTermId, actor, retry, requestKey]);

    const visibleSchedule = schedule.requestKey === requestKey ? schedule : { ...schedule, status: 'loading' };
    const visiblePreferences = preferences.requestKey === requestKey ? preferences : { ...preferences, status: 'loading' };
    const visibleMandatory = mandatory.requestKey === requestKey ? mandatory : { ...mandatory, status: 'loading' };

    if (authLoading || (isAuthenticated && profileState.status === 'loading')) {
        return <main className="mx-auto max-w-7xl p-6" role="status">Checking your session…</main>;
    }

    if (!isAuthenticated) {
        return <main className="mx-auto max-w-7xl p-6" role="alert">Sign in with an authorized staff account to review a student&apos;s scheduling information.</main>;
    }

    if (profileState.status === 'error') {
        return <main className="mx-auto max-w-7xl p-6" role="alert">{profileState.error}</main>;
    }

    if (!['advisor', 'coordinator'].includes(actor)) {
        return <main className="mx-auto max-w-7xl p-6" role="alert">Staff access is required for this page.</main>;
    }

    return (
        <main className="mx-auto max-w-7xl space-y-6 text-foreground">
            <header className="space-y-3">
                <Link to={portalPath} className="inline-flex text-sm font-medium text-primary hover:underline">
                    {actor === 'advisor' ? '← Back to student profile' : '← Back to students'}
                </Link>

                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <CalendarDays className="h-5 w-5" />
                    </div>

                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight">Student Schedule Review</h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Review the student&apos;s schedule, submitted preferences, and mandatory-course candidates.
                        </p>
                    </div>
                </div>
            </header>

            <section className="rounded-xl border border-border bg-card p-5">
                <div className="max-w-sm space-y-2">
                    <label htmlFor="staff-term" className="text-sm font-medium">Academic Term</label>
                    <select
                        id="staff-term"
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

                {termsStatus === 'loading' && (
                    <p className="mt-3 text-sm text-muted-foreground">Loading academic terms…</p>
                )}

                {termsStatus === 'error' && (
                    <p role="alert" className="mt-3 text-sm text-destructive">{termsError}</p>
                )}
            </section>

            <section className="space-y-4">
                <div className="flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-muted-foreground" />
                    <h2 className="text-xl font-semibold">Current Schedule</h2>
                </div>

                {visibleSchedule.status === 'loading' && (
                    <p className="text-sm text-muted-foreground">Loading schedule…</p>
                )}

                {visibleSchedule.status === 'error' && (
                    <p role="alert" className="text-sm text-destructive">{visibleSchedule.error}</p>
                )}

                {visibleSchedule.status === 'success' && visibleSchedule.data && (
                    <ScheduleCalendar schedule={visibleSchedule.data} />
                )}

                {visibleSchedule.status === 'success' && !visibleSchedule.data && (
                    <p className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                        No schedule is available for this term.
                    </p>
                )}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
                <section className="space-y-4 rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                        <ClipboardList className="h-5 w-5 text-muted-foreground" />
                        <div>
                            <h2 className="text-xl font-semibold">Submitted Preferences</h2>
                            <p className="text-sm text-muted-foreground">Scheduling preferences submitted by the student.</p>
                        </div>
                    </div>

                    {visiblePreferences.status === 'loading' && (
                        <p className="text-sm text-muted-foreground">Loading preferences…</p>
                    )}

                    {visiblePreferences.status === 'error' && (
                        <p role="alert" className="text-sm text-destructive">{visiblePreferences.error}</p>
                    )}

                    {visiblePreferences.status === 'success' && !visiblePreferences.data?.preferences && (
                        <p className="text-sm text-muted-foreground">
                            The student has not submitted preferences for this term.
                        </p>
                    )}

                    {visiblePreferences.status === 'success' && visiblePreferences.data?.preferences && (
                        <div className="space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <InfoBox
                                    label="Last Updated"
                                    value={formatTimestamp(visiblePreferences.data.preferences.updatedAt)}
                                />
                                <InfoBox
                                    label="First Submitted"
                                    value={formatTimestamp(visiblePreferences.data.preferences.submittedAt)}
                                />
                            </div>

                            <PreferenceItem
                                label="Priority"
                                value={visiblePreferences.data.preferences.priorityOrder
                                    .join(' → ')
                                    .replaceAll('_', ' ')
                                    .toLowerCase() || 'No order selected'}
                            />

                            <PreferenceItem
                                label="Preferred Days"
                                value={formatDays(visiblePreferences.data.preferences.preferredDays)}
                            />

                            <PreferenceItem
                                label="Avoided Days"
                                value={formatDays(visiblePreferences.data.preferences.avoidedDays)}
                            />

                            <PreferenceItem
                                label="Desired Days Off"
                                value={formatDays(visiblePreferences.data.preferences.desiredDaysOff)}
                            />

                            <PreferenceItem
                                label="Preferred Time Ranges"
                                value={visiblePreferences.data.preferences.preferredTimeRanges
                                    .map(formatTimeRange)
                                    .join(', ') || 'None'}
                            />

                            <PreferenceItem
                                label="Avoided Time Ranges"
                                value={visiblePreferences.data.preferences.avoidedTimeRanges
                                    .map(formatTimeRange)
                                    .join(', ') || 'None'}
                            />

                            <PreferenceItem
                                label="Note"
                                value={visiblePreferences.data.preferences.note || 'None'}
                            />

                            <div>
                                <p className="text-sm font-medium">Preferred Course Groups</p>

                                {visiblePreferences.data.preferences.preferredGroups.length ? (
                                    <ul className="mt-2 space-y-2">
                                        {visiblePreferences.data.preferences.preferredGroups.map((group) => {
                                            const details = visiblePreferences.data.availableGroups.find(
                                                (item) =>
                                                    item.courseOfferingId === String(group.courseOfferingId) &&
                                                    item.groupNumber === group.groupNumber
                                            );

                                            return (
                                                <li
                                                    key={`${group.courseOfferingId}-${group.groupNumber}`}
                                                    className="rounded-md border border-border px-3 py-2 text-sm"
                                                >
                                                    {details?.courseCode ?? 'Course'} · Group {group.groupNumber}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <p className="mt-1 text-sm text-muted-foreground">None</p>
                                )}
                            </div>

                            <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
                                Preferences are guidance only. They do not override mandatory courses,
                                prerequisites, offerings, capacity, conflicts, or credit-hour limits.
                            </p>
                        </div>
                    )}
                </section>

                <section className="space-y-4 rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                        <BookOpenCheck className="h-5 w-5 text-muted-foreground" />

                        <div>
                            <h2 className="text-xl font-semibold">Mandatory-Course Candidates</h2>
                            <p className="text-sm text-muted-foreground">
                                Failed or unattended courses that may need to be included.
                            </p>
                        </div>
                    </div>

                    {visibleMandatory.status === 'loading' && (
                        <p className="text-sm text-muted-foreground">Loading candidates…</p>
                    )}

                    {visibleMandatory.status === 'error' && (
                        <p role="alert" className="text-sm text-destructive">{visibleMandatory.error}</p>
                    )}

                    {visibleMandatory.status === 'success' && !visibleMandatory.data?.courses?.length && (
                        <p className="text-sm text-muted-foreground">
                            There are no failed or unattended courses that remain mandatory after approved removals.
                        </p>
                    )}

                    {visibleMandatory.status === 'success' && visibleMandatory.data?.courses?.length > 0 && (
                        <ul className="space-y-3">
                            {visibleMandatory.data.courses.map((course) => (
                                <li key={course.courseId} className="rounded-lg border border-border p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <p className="font-medium">{course.courseCode}</p>
                                            <p className="text-sm text-muted-foreground">{course.name}</p>
                                        </div>

                                        <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                                            {course.creditHours} credit hours
                                        </span>
                                    </div>

                                    <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                                        {course.attempts.map((attempt, index) => (
                                            <li key={`${attempt.academicTermId}-${attempt.attemptType}-${index}`}>
                                                {attempt.status} · {attempt.attemptType.replaceAll('_', ' ')} · term {attempt.academicTermId}
                                            </li>
                                        ))}
                                    </ul>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            {[visibleSchedule.status, visiblePreferences.status, visibleMandatory.status].includes('error') && (
                <Button
                    type="button"
                    variant="outline"
                    className="gap-2"
                    onClick={() => setRetry((value) => value + 1)}
                >
                    <RefreshCw className="h-4 w-4" />
                    Reload Scheduling Data
                </Button>
            )}
        </main>
    );
}

function InfoBox({ label, value }) {
    return (
        <div className="rounded-lg bg-muted/40 p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-sm font-medium">{value}</p>
        </div>
    );
}

function PreferenceItem({ label, value }) {
    return (
        <div>
            <p className="text-sm font-medium">{label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{value}</p>
        </div>
    );
}