import { useEffect, useState } from 'react';
import api from '../lib/api.js';
import { Link, useParams } from 'react-router-dom';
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
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function formatDays(days) {
    const labels = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return days.map((day) => labels[day - 1] ?? `Day ${day}`).join(', ') || 'None';
}

export function StaffStudentSchedulingPage() {
    const { studentId } = useParams();
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [profileState, setProfileState] = useState({ status: 'loading', profile: null, error: '' });
    useEffect(() => {
        if (authLoading || !isAuthenticated) return undefined;
        const controller = new AbortController();
        api.get('/profile/me', { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setProfileState({ status: 'success', profile: response.data.data, error: '' });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setProfileState({ status: 'error', profile: null, error: messageFrom(error) });
            });
        return () => controller.abort();
    }, [authLoading, isAuthenticated]);
    const actor = { ADVISOR: 'advisor', COORDINATOR: 'coordinator' }[profileState.profile?.role] ?? null;
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);
    const [schedule, setSchedule] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [preferences, setPreferences] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [mandatory, setMandatory] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const portalPath = actor === 'advisor'
        ? (studentId ? `/advisor/students/${encodeURIComponent(studentId)}` : '/advisor/students')
        : actor === 'coordinator'
            ? (studentId ? `/coordinator/students` : '/coordinator/students')
            : '/admin/academic-terms';

    const selectedTermId = termId || String(terms[0]?._id ?? '');
    const requestKey = `${studentId ?? ''}:${selectedTermId}:${profileState.profile?.userId ?? ''}:${retry}`;

    useEffect(() => {
        if (!studentId || !selectedTermId || !actor) return undefined;
        const controller = new AbortController();
        getStudentSchedule(studentId, selectedTermId, { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setSchedule({ status: 'success', requestKey, data: response.schedule, error: '' });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setSchedule({ status: 'error', requestKey, data: null, error: messageFrom(error) });
            });

        if (['advisor', 'coordinator'].includes(actor)) {
            getStudentPreferences(studentId, selectedTermId, { signal: controller.signal })
                .then((response) => {
                    if (!controller.signal.aborted) setPreferences({ status: 'success', requestKey, data: response.data, error: '' });
                })
                .catch((error) => {
                    if (!controller.signal.aborted) setPreferences({ status: 'error', requestKey, data: null, error: messageFrom(error) });
                });

            getMandatoryCourseCandidates(studentId, selectedTermId, { signal: controller.signal })
                .then((response) => {
                    if (!controller.signal.aborted) setMandatory({ status: 'success', requestKey, data: response, error: '' });
                })
                .catch((error) => {
                    if (!controller.signal.aborted) setMandatory({ status: 'error', requestKey, data: null, error: messageFrom(error) });
                });
        }
        return () => controller.abort();
    }, [studentId, selectedTermId, actor, retry, requestKey]);

    const visibleSchedule = schedule.requestKey === requestKey ? schedule : { ...schedule, status: 'loading' };
    const visiblePreferences = preferences.requestKey === requestKey ? preferences : { ...preferences, status: 'loading' };
    const visibleMandatory = mandatory.requestKey === requestKey ? mandatory : { ...mandatory, status: 'loading' };

    if (authLoading || (isAuthenticated && profileState.status === 'loading')) return <main className="mx-auto max-w-7xl p-6" role="status">Checking your session…</main>;
    if (!isAuthenticated) return <main className="mx-auto max-w-7xl p-6" role="alert">Sign in with an authorized staff account to review a student’s scheduling information.</main>;
    if (profileState.status === 'error') return <main className="mx-auto max-w-7xl p-6" role="alert">{profileState.error}</main>;
    if (!['advisor', 'coordinator'].includes(actor)) return <main className="mx-auto max-w-7xl p-6" role="alert">Staff access is required for this page.</main>;

    return (
        <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">
            <header className="space-y-2">
                <Link to={portalPath} className="text-sm text-primary hover:underline">
                    {actor === 'advisor' ? '← Back to student profile' : '← Back to students'}
                </Link>
                <p className="text-sm font-medium text-muted-foreground">Staff scheduling workspace</p>
                <h1 className="text-3xl font-semibold tracking-tight">Student schedule review</h1>
                <p className="text-sm text-muted-foreground">Student record: <span className="font-mono">{studentId}</span></p>
            </header>

            <div className="max-w-md space-y-2">
                <label htmlFor="staff-term" className="text-sm font-medium">Academic term</label>
                <select id="staff-term" value={selectedTermId} onChange={(event) => setTermId(event.target.value)} disabled={termsStatus !== 'success'} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
                </select>
            </div>
            {termsStatus === 'loading' && <p role="status">Loading academic terms…</p>}
            {termsStatus === 'error' && <p role="alert" className="text-destructive">{termsError}</p>}
            {termsStatus === 'success' && !terms.length && <p className="rounded-lg border border-border p-5 text-muted-foreground">No academic terms are available yet.</p>}

            <section className="space-y-4">
                <h2 className="text-xl font-semibold">Current schedule</h2>
                {visibleSchedule.status === 'loading' && <p role="status">Loading schedule…</p>}
                {visibleSchedule.status === 'error' && (
                    visibleSchedule.error?.toLowerCase().includes('schedule not found') ? (
                        <div className="rounded-lg border border-border bg-muted/30 p-5 text-sm text-muted-foreground">
                            No schedule has been generated or drafted for this student for the selected term yet. Select a different term from the dropdown above or proceed with schedule planning.
                        </div>
                    ) : (
                        <p role="alert" className="text-destructive">{visibleSchedule.error}</p>
                    )
                )}
                {visibleSchedule.status === 'success' && visibleSchedule.data && <ScheduleCalendar schedule={visibleSchedule.data} />}
            </section>

            {['advisor', 'coordinator'].includes(actor) && (
                <div className="grid gap-6 lg:grid-cols-2">
                    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
                        <h2 className="text-xl font-semibold">Submitted preferences</h2>
                        {visiblePreferences.status === 'loading' && <p role="status">Loading preferences…</p>}
                        {visiblePreferences.status === 'error' && <p role="alert" className="text-destructive">{visiblePreferences.error}</p>}
                        {visiblePreferences.status === 'success' && !visiblePreferences.data.preferences && <p className="text-sm text-muted-foreground">The student has not submitted preferences for this term. Continue schedule planning without them.</p>}
                        {visiblePreferences.status === 'success' && visiblePreferences.data.preferences && (
                            <>
                                <p className="text-sm text-muted-foreground">Last updated {formatTimestamp(visiblePreferences.data.preferences.updatedAt)}</p>
                                {visiblePreferences.data.preferences.submittedAt && <p className="text-sm text-muted-foreground">First submitted {formatTimestamp(visiblePreferences.data.preferences.submittedAt)}</p>}
                                <p className="text-sm"><strong>Priority:</strong> {visiblePreferences.data.preferences.priorityOrder.join(' → ').replaceAll('_', ' ').toLowerCase() || 'No order selected'}</p>
                                <div className="space-y-2 text-sm">
                                    <p><strong>Preferred days:</strong> {formatDays(visiblePreferences.data.preferences.preferredDays)}</p>
                                    <p><strong>Avoided days:</strong> {formatDays(visiblePreferences.data.preferences.avoidedDays)}</p>
                                    <p><strong>Desired days off:</strong> {formatDays(visiblePreferences.data.preferences.desiredDaysOff)}</p>
                                    <p><strong>Preferred time ranges:</strong> {visiblePreferences.data.preferences.preferredTimeRanges.map((range) => `${Math.floor(range.startTime / 60).toString().padStart(2, '0')}:${(range.startTime % 60).toString().padStart(2, '0')}–${Math.floor(range.endTime / 60).toString().padStart(2, '0')}:${(range.endTime % 60).toString().padStart(2, '0')}`).join(', ') || 'None'}</p>
                                    <p><strong>Avoided time ranges:</strong> {visiblePreferences.data.preferences.avoidedTimeRanges.map((range) => `${Math.floor(range.startTime / 60).toString().padStart(2, '0')}:${(range.startTime % 60).toString().padStart(2, '0')}–${Math.floor(range.endTime / 60).toString().padStart(2, '0')}:${(range.endTime % 60).toString().padStart(2, '0')}`).join(', ') || 'None'}</p>
                                    <p><strong>Note:</strong> {visiblePreferences.data.preferences.note || 'None'}</p>
                                    <div>
                                        <strong>Preferred course groups:</strong>
                                        {visiblePreferences.data.preferences.preferredGroups.length ? (
                                            <ul className="mt-1 list-inside list-disc">
                                                {visiblePreferences.data.preferences.preferredGroups.map((group) => {
                                                    const details = visiblePreferences.data.availableGroups.find((item) =>
                                                        item.courseOfferingId === String(group.courseOfferingId)
                                                        && item.groupNumber === group.groupNumber);
                                                    return <li key={`${group.courseOfferingId}-${group.groupNumber}`}>{details?.courseCode ?? 'Course'} · Group {group.groupNumber}</li>;
                                                })}
                                            </ul>
                                        ) : <span> None</span>}
                                    </div>
                                </div>
                                <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">Preferences are guidance only. They do not override mandatory courses, prerequisites, offerings, capacity, conflicts or credit-hour limits.</p>
                            </>
                        )}
                    </section>

                    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
                        <h2 className="text-xl font-semibold">Mandatory-course candidates</h2>
                        {visibleMandatory.status === 'loading' && <p role="status">Loading candidates…</p>}
                        {visibleMandatory.status === 'error' && <p role="alert" className="text-destructive">{visibleMandatory.error}</p>}
                        {visibleMandatory.status === 'success' && !visibleMandatory.data.courses.length && <p className="text-sm text-muted-foreground">There are no failed or unattended courses that remain mandatory after approved removals.</p>}
                        {visibleMandatory.status === 'success' && visibleMandatory.data.courses.length > 0 && (
                            <ul className="space-y-3">
                                {visibleMandatory.data.courses.map((course) => (
                                    <li key={course.courseId} className="rounded-md border border-border p-3">
                                        <p className="font-medium">{course.courseCode} · {course.name}</p>
                                        <p className="text-sm text-muted-foreground">{course.creditHours} credit hours</p>
                                        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                                            {course.attempts.map((attempt, index) => <li key={`${attempt.academicTermId}-${attempt.attemptType}-${index}`}>{attempt.status} · {attempt.attemptType.replaceAll('_', ' ')} · term {attempt.academicTermId}</li>)}
                                        </ul>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            )}
            {[visibleSchedule.status, visiblePreferences.status, visibleMandatory.status].includes('error') && (
                <Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>
                    Reload this student’s scheduling data
                </Button>
            )}
        </main>
    );
}
