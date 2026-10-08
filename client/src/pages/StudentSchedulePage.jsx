import { useEffect, useState } from 'react';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ScheduleCalendar } from '../features/student-scheduling/ScheduleCalendar.jsx';
import { StudentFeatureNavigation } from '../features/student-scheduling/StudentFeatureNavigation.jsx';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import {
    downloadStudentSchedule,
    getEligibleSwapGroups,
    getStudentSchedule,
} from '../api/studentFeatures.js';

function messageFrom(error, fallback) {
    return error.response?.data?.error?.message || fallback;
}

export function StudentSchedulePage() {
    const { status: authStatus, user } = useAuth();
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);
    const [schedule, setSchedule] = useState({ status: 'idle', requestKey: '', value: null, error: '' });
    const [groups, setGroups] = useState({ status: 'idle', requestKey: '', value: null, error: '' });
    const [downloadState, setDownloadState] = useState({ loading: false, error: '' });
    const selectedTermId = termId || String(terms[0]?._id ?? '');
    const requestKey = `${user?.studentId ?? ''}:${selectedTermId}:${retry}`;

    useEffect(() => {
        if (!user?.studentId || !selectedTermId) return undefined;

        const controller = new AbortController();

        getStudentSchedule(user.studentId, selectedTermId, { signal: controller.signal })
            .then((result) => {
                if (!controller.signal.aborted) {
                    setSchedule({ status: 'success', requestKey, value: result.data.schedule, error: '' });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setSchedule({
                        status: 'error',
                        requestKey,
                        value: null,
                        error: messageFrom(error, 'Your schedule could not be loaded.'),
                    });
                }
            });

        if (user.actor === 'normal_student') {
            getEligibleSwapGroups(user.studentId, selectedTermId, { signal: controller.signal })
                .then((result) => {
                    if (!controller.signal.aborted) {
                        setGroups({ status: 'success', requestKey, value: result.data, error: '' });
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
    }, [user?.studentId, user?.actor, selectedTermId, retry, requestKey]);

    const visibleSchedule = schedule.requestKey === requestKey
        ? schedule
        : { ...schedule, status: selectedTermId ? 'loading' : 'idle' };

    const visibleGroups = groups.requestKey === requestKey
        ? groups
        : { ...groups, status: selectedTermId ? 'loading' : 'idle' };

    async function handleDownload() {
        if (!user?.studentId || !selectedTermId) return;

        setDownloadState({ loading: true, error: '' });

        try {
            const file = await downloadStudentSchedule(user.studentId, selectedTermId);
            const url = URL.createObjectURL(file);
            const link = document.createElement('a');
            link.href = url;
            link.download = `schedule-${user.studentNumber}-${selectedTermId}.pdf`;
            document.body.append(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (error) {
            setDownloadState({
                loading: false,
                error: messageFrom(error, 'The schedule could not be downloaded.'),
            });
            return;
        }

        setDownloadState({ loading: false, error: '' });
    }

    if (authStatus === 'loading') {
        return <main className="mx-auto max-w-7xl p-6" role="status">Checking your session…</main>;
    }

    if (authStatus === 'error') {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                {user ? 'Your account cannot access this page.' : 'Your session could not be checked. Reload and try again.'}
            </main>
        );
    }

    if (authStatus !== 'authenticated' || !user?.studentId) {
        return (
            <main className="mx-auto max-w-7xl p-6" role="alert">
                Please sign in with an active student account to view your schedule.
            </main>
        );
    }

    return (
        <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">
            <header className="space-y-2 print:hidden">
                <p className="text-sm font-medium text-muted-foreground">Student portal</p>
                <h1 className="text-3xl font-semibold tracking-tight">My schedule</h1>
                <p className="text-muted-foreground">View your assigned classes for an academic term.</p>
            </header>

            <div className="print:hidden">
                <StudentFeatureNavigation actor={user.actor} />
            </div>

            <div className="flex flex-wrap items-end gap-3 print:hidden">
                <div className="min-w-64 space-y-2">
                    <label htmlFor="schedule-term" className="text-sm font-medium">Academic term</label>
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

                {visibleSchedule.status === 'success' && visibleSchedule.value?.state === 'PROCESSED' && (
                    <Button type="button" onClick={handleDownload} disabled={downloadState.loading}>
                        {downloadState.loading ? 'Preparing PDF…' : 'Download processed schedule'}
                    </Button>
                )}

                <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.print()}
                    disabled={visibleSchedule.status !== 'success' || visibleSchedule.value?.state !== 'PROCESSED'}
                >
                    Print schedule
                </Button>
            </div>

            {termsStatus === 'loading' && <p role="status">Loading academic terms…</p>}
            {termsStatus === 'error' && <p role="alert" className="text-destructive">{termsError}</p>}
            {termsStatus === 'success' && !terms.length && (
                <p className="rounded-lg border border-border p-5 text-muted-foreground">
                    No academic terms are available yet.
                </p>
            )}
            {downloadState.error && <p role="alert" className="text-destructive">{downloadState.error}</p>}
            {visibleSchedule.status === 'loading' && <p role="status">Loading your schedule…</p>}

            {visibleSchedule.status === 'error' && (
                <section role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-5">
                    <p>{visibleSchedule.error}</p>
                    <Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>
                        Try again
                    </Button>
                </section>
            )}

            {visibleSchedule.status === 'success' && visibleSchedule.value && (
                <ScheduleCalendar schedule={visibleSchedule.value} />
            )}

            {user.actor === 'normal_student' && (
                <section className="space-y-4 border-t border-border pt-6 print:hidden">
                    <div>
                        <h2 className="text-xl font-semibold">Eligible destination groups</h2>
                        <p className="text-sm text-muted-foreground">
                            Only published groups in this term with exactly the same course codes are shown.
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

                    {visibleGroups.status === 'loading' && <p role="status">Checking eligible groups…</p>}
                    {visibleGroups.status === 'error' && (
                        <p role="alert" className="text-destructive">{visibleGroups.error}</p>
                    )}
                    {visibleGroups.status === 'success' && !visibleGroups.value.groups.length && (
                        <p className="rounded-lg border border-border p-5 text-muted-foreground">
                            No eligible destination groups are available for this term.
                        </p>
                    )}

                    {visibleGroups.status === 'success' && visibleGroups.value.groups.map((group) => (
                        <details key={group.templateId} className="rounded-lg border border-border bg-card p-5">
                            <summary className="cursor-pointer font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                Group {group.studyGroupNumber} · {group.major} · Semester {group.semester}
                            </summary>
                            <div className="mt-4">
                                <ScheduleCalendar schedule={{ ...group, state: 'eligible destination group' }} />
                            </div>
                        </details>
                    ))}
                </section>
            )}
        </main>
    );
}