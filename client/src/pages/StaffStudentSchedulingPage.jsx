import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { DAY_NAMES } from '@/lib/weekdays';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    BookOpen,
    BookOpenCheck,
    CalendarClock,
    Calendar,
    CheckCircle2,
    Calculator,
    Info,
    RefreshCw,
    SlidersHorizontal,
} from 'lucide-react';
import api from '../lib/api.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getMandatoryCourseCandidates, getStudentPreferences, getStudentSchedule } from '../api/studentFeatures.js';
import { useAuth } from '../context/useAuth';
import { EditableScheduleCalendar } from '../features/student-scheduling/EditableScheduleCalendar.jsx';
import { DraftCoursesPanel } from '../features/student-scheduling/DraftCoursesPanel.jsx';
import { DraftPersistencePanel } from '../features/student-scheduling/DraftPersistencePanel.jsx';
import { AdvisingDraftValidationPanel } from '../features/student-scheduling/AdvisingDraftValidationPanel.jsx';
import { AdvisingProcessingPanel } from '../features/student-scheduling/AdvisingProcessingPanel.jsx';
import { AdvisingReopeningPanel } from '../features/student-scheduling/AdvisingReopeningPanel.jsx';
import { AdvisingDraftAction } from '../features/student-scheduling/AdvisingDraftAction.jsx';
import { EligibleCoursesPanel } from '../features/student-scheduling/EligibleCoursesPanel.jsx';
import { AdvisingAvailableSlotsPanel } from '../features/student-scheduling/AdvisingAvailableSlotsPanel.jsx';
import { AdvisingSlotAssignmentPanel } from '../features/student-scheduling/AdvisingSlotAssignmentPanel.jsx';
import { AdvisingCreditHoursPanel } from '../features/student-scheduling/AdvisingCreditHoursPanel.jsx';
import { describeScheduleFailure } from '../features/student-scheduling/scheduleFailure.js';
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
    const labels = DAY_NAMES;
    return days.map((day) => labels[day - 1] ?? `Day ${day}`).join(', ') || 'None';
}

export function StaffStudentSchedulingPage() {
    const { studentId } = useParams();
    const navigate = useNavigate();
    const { loading: authLoading, isAuthenticated } = useAuth();
    const [profileState, setProfileState] = useState({ status: 'loading', profile: null, error: '' });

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

    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();
    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);
    const [activeTab, setActiveTab] = useState('schedule');
    const [assignmentNotice, setAssignmentNotice] = useState(null);
    const [readyNotice, setReadyNotice] = useState(null);
    const [processedNotice, setProcessedNotice] = useState(null);
    const [reopenedNotice, setReopenedNotice] = useState(null);
    const [slotRemovalNotice, setSlotRemovalNotice] = useState(null);
    const [courseAddNotice, setCourseAddNotice] = useState(null);
    const [courseRemoveNotice, setCourseRemoveNotice] = useState(null);
    const [schedule, setSchedule] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [preferences, setPreferences] = useState({ status: 'idle', requestKey: '', data: null, error: '' });
    const [mandatory, setMandatory] = useState({ status: 'idle', requestKey: '', data: null, error: '' });

    const portalPath = actor === 'advisor'
        ? (studentId ? `/advisor/students/${encodeURIComponent(studentId)}` : '/advisor/students')
        : actor === 'coordinator'
            ? (studentId ? `/coordinator/students?studentId=${encodeURIComponent(studentId)}` : '/coordinator/students')
            : '/admin/academic-terms';

    const now = new Date();
    const activeTerm = terms.find(
        (t) => t.termStartDate && t.termEndDate && new Date(t.termStartDate) <= now && now <= new Date(t.termEndDate)
    );
    const selectedTermId = termId || (activeTerm ? String(activeTerm._id) : String(terms[0]?._id ?? ''));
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
                    error: describeScheduleFailure(error).message,
                    failureKind: describeScheduleFailure(error).kind,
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
        <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">
            <div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(portalPath)}
                    className="h-8 gap-1.5 text-xs font-medium"
                >
                    <ArrowLeft className="size-3.5" />
                    {studentId ? 'Back to student details' : 'Back to students'}
                </Button>
            </div>

            <header className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Student Schedule Review</h1>
                <p className="text-sm text-muted-foreground">Review drafted or generated course schedules, student scheduling preferences, and mandatory retake candidates.</p>
            </header>

            <Card className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="space-y-1">
                        <label htmlFor="staff-term" className="text-sm font-semibold flex items-center gap-2">
                            <Calendar className="size-4 text-muted-foreground" />
                            Academic Term
                        </label>
                        <p className="text-xs text-muted-foreground">Select the term to inspect schedule, preferences, and mandatory courses</p>
                    </div>
                    <div className="w-full sm:w-72">
                        <select
                            id="staff-term"
                            value={selectedTermId}
                            onChange={(event) => setTermId(event.target.value)}
                            disabled={termsStatus !== 'success'}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                            {terms.map((term) => (
                                <option key={term._id} value={term._id}>
                                    {term.academicYear} · {term.season}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
                {termsStatus === 'loading' && <p role="status" className="text-xs text-muted-foreground mt-2">Loading academic terms…</p>}
                {termsStatus === 'error' && <p role="alert" className="text-xs text-destructive mt-2">{termsError}</p>}
                {termsStatus === 'success' && !terms.length && <p className="text-xs text-muted-foreground mt-2">No academic terms are available yet.</p>}
            </Card>

            {selectedTermId && ['advisor', 'coordinator'].includes(actor) && (
                <AdvisingDraftAction
                    key={`${studentId}:${selectedTermId}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    scheduleStatus={visibleSchedule.status}
                    schedule={visibleSchedule.data}
                    missing={visibleSchedule.status === 'error' && visibleSchedule.failureKind === 'missing'}
                    preferencesStatus={visiblePreferences.status}
                    preferences={visiblePreferences.data}
                    onCreated={() => setRetry((value) => value + 1)}
                />
            )}

            {/* Req 80: keep the success feedback outside the DRAFT-only panel,
                which unmounts after the schedule transitions to READY. */}
            {readyNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            Advising schedule marked ready for student review successfully. The student can now view the schedule.
                        </OfferingFeedback>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setReadyNotice(null)}>Dismiss</Button>
                </div>
            )}

            {processedNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1"><OfferingFeedback kind="success">Advising schedule processed successfully. The student can now view and download the final schedule.</OfferingFeedback></div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setProcessedNotice(null)}>Dismiss</Button>
                </div>
            )}

            {reopenedNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1"><OfferingFeedback kind="success">Advising schedule reopened successfully. It is now a draft and hidden from the student until marked ready again.</OfferingFeedback></div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setReopenedNotice(null)}>Dismiss</Button>
                </div>
            )}

            {/* Navigation Tabs */}
            {assignmentNotice === `${studentId}:${selectedTermId}` && <OfferingFeedback kind="success">Slots assigned successfully. The weekly schedule has been refreshed.</OfferingFeedback>}
            {slotRemovalNotice?.key === `${studentId}:${selectedTermId}` && <OfferingFeedback kind="success">{slotRemovalNotice.message}</OfferingFeedback>}
            {courseAddNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1"><OfferingFeedback kind="success">{courseAddNotice.courseLabel} was added to the draft successfully. Assign its slots separately.</OfferingFeedback></div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setCourseAddNotice(null)}>Dismiss</Button>
                </div>
            )}
            {courseRemoveNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1"><OfferingFeedback kind="success">{courseRemoveNotice.courseLabel} was removed from the draft. Any reserved slots were released.</OfferingFeedback></div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setCourseRemoveNotice(null)}>Dismiss</Button>
                </div>
            )}
            <div className="flex flex-wrap border-b border-border gap-1 sm:gap-2">
                <button
                    type="button"
                    onClick={() => setActiveTab('schedule')}
                    className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                        activeTab === 'schedule'
                            ? 'border-primary font-semibold text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                >
                    <Calendar className="size-4" />
                    <span>Weekly Schedule</span>
                    {visibleSchedule.data?.courses?.length > 0 && (
                        <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                            {visibleSchedule.data.courses.length}
                        </span>
                    )}
                </button>

                {['advisor', 'coordinator'].includes(actor) && (
                    <>
                        <button
                            type="button"
                            onClick={() => setActiveTab('preferences')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'preferences'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <SlidersHorizontal className="size-4" />
                            <span>Submitted Preferences</span>
                            {visiblePreferences.data?.preferences && (
                                <span className="ml-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    Submitted
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('eligible')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'eligible'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <BookOpenCheck className="size-4" />
                            <span>Eligible Courses</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('slots')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'slots'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <CalendarClock className="size-4" />
                            <span>Available Slots</span>
                        </button>
                        <button type="button" onClick={() => setActiveTab('assign-slots')}
                            className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium ${activeTab === 'assign-slots' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}>Assign Slots</button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('credit-hours')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'credit-hours'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Calculator className="size-4" />
                            <span>Credit Hours</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('mandatory')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'mandatory'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <BookOpen className="size-4" />
                            <span>Mandatory Courses</span>
                            {visibleMandatory.data?.courses?.length > 0 && (
                                <span className="ml-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                                    {visibleMandatory.data.courses.length}
                                </span>
                            )}
                        </button>
                    </>
                )}
            </div>

            {/* Tab 1: Weekly Schedule */}
            {activeTab === 'schedule' && (
                <section className="space-y-4">
                    {visibleSchedule.status === 'loading' && (
                        <Card role="status" className="p-8 text-center text-sm text-muted-foreground">
                            Loading schedule…
                        </Card>
                    )}
                    {visibleSchedule.status === 'error' && (
                        visibleSchedule.failureKind === 'missing' ? (
                            <Card role="status" className="border-dashed p-6 text-center">
                                <p className="text-sm font-medium text-foreground">No Schedule Found</p>
                                <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                                    {visibleSchedule.error}
                                </p>
                            </Card>
                        ) : (
                            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                                {visibleSchedule.error}
                            </div>
                        )
                    )}
                    {visibleSchedule.status === 'success' && visibleSchedule.data && (
                        <>
                            {visibleSchedule.data.state === 'DRAFT' && (
                                <DraftPersistencePanel
                                    key={`${studentId}:${selectedTermId}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                />
                            )}
                            {visibleSchedule.data.state === 'DRAFT' && (
                                <AdvisingDraftValidationPanel
                                    key={`${studentId}:${selectedTermId}:${retry}:${visibleSchedule.data.updatedAt ?? visibleSchedule.data.version ?? ''}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    schedule={visibleSchedule.data}
                                    onReady={() => {
                                        setReadyNotice({ key: `${studentId}:${selectedTermId}` });
                                        setRetry(value => value + 1);
                                    }}
                                />
                            )}
                            {visibleSchedule.data.state === 'READY_FOR_STUDENT_REVIEW' && actor && (
                                <AdvisingProcessingPanel
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    onProcessed={() => {
                                        setProcessedNotice({ key: `${studentId}:${selectedTermId}` });
                                        setRetry(value => value + 1);
                                    }}
                                />
                            )}
                            {visibleSchedule.data.state === 'PROCESSED' && actor && (
                                <AdvisingReopeningPanel
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    onReopened={() => {
                                        setReopenedNotice({ key: `${studentId}:${selectedTermId}` });
                                        setRetry(value => value + 1);
                                    }}
                                />
                            )}
                            <EditableScheduleCalendar
                                schedule={visibleSchedule.data}
                                studentId={studentId}
                                termId={selectedTermId}
                                actor={actor}
                                onRemoved={(message) => {
                                    setSlotRemovalNotice({ key: `${studentId}:${selectedTermId}`, message });
                                    setRetry(value => value + 1);
                                }}
                            />
                            <DraftCoursesPanel schedule={visibleSchedule.data} studentId={studentId} termId={selectedTermId} actor={actor}
                                onRemoved={(courseLabel) => { setCourseRemoveNotice({ key: `${studentId}:${selectedTermId}`, courseLabel }); setRetry(value => value + 1); }} />
                        </>
                    )}
                </section>
            )}

            {activeTab === 'assign-slots' && actor && (
                <AdvisingSlotAssignmentPanel key={`${studentId}:${selectedTermId}:${retry}`} studentId={studentId} termId={selectedTermId}
                    onAssigned={() => { setAssignmentNotice(`${studentId}:${selectedTermId}`); setRetry(value => value + 1); setActiveTab('schedule'); }} />
            )}
            {activeTab === 'slots' && ['advisor', 'coordinator'].includes(actor) && visibleSchedule.status === 'success' && (
                <AdvisingAvailableSlotsPanel
                    key={`${studentId}:${selectedTermId}:${retry}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    schedule={visibleSchedule.data}
                    onRefresh={() => setRetry(value => value + 1)}
                />
            )}
            {activeTab === 'slots' && visibleSchedule.status !== 'success' && (
                <Card className="p-5 text-sm text-muted-foreground">Create or load an advising draft before viewing available slots.</Card>
            )}

            {activeTab === 'credit-hours' && actor && (
                <AdvisingCreditHoursPanel
                    key={`${studentId}:${selectedTermId}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    scheduleStatus={visibleSchedule.status}
                    refreshKey={retry}
                />
            )}

            {/* Tab 2: Submitted Preferences */}
            {activeTab === 'preferences' && ['advisor', 'coordinator'].includes(actor) && (
                <Card className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <div className="flex items-center gap-2">
                            <SlidersHorizontal className="size-4 text-primary" />
                            <h2 className="text-base font-semibold">Submitted Preferences</h2>
                        </div>
                        {visiblePreferences.status === 'success' && visiblePreferences.data?.preferences && (
                            <Badge variant="outline" className="text-xs border-primary/30 bg-primary/10 text-primary">
                                Submitted
                            </Badge>
                        )}
                    </div>
                    {visiblePreferences.status === 'loading' && <p role="status" className="text-sm text-muted-foreground">Loading preferences…</p>}
                    {visiblePreferences.status === 'error' && <p role="alert" className="text-sm text-destructive">{visiblePreferences.error}</p>}
                    {visiblePreferences.status === 'success' && !visiblePreferences.data?.preferences && (
                        <div className="rounded-lg border border-dashed border-border/70 p-6 text-center">
                            <p className="text-xs text-muted-foreground">The student has not submitted preferences for this term. Continue schedule planning without them.</p>
                        </div>
                    )}
                    {visiblePreferences.status === 'success' && visiblePreferences.data?.preferences && (
                        <>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span>Last updated: {formatTimestamp(visiblePreferences.data.preferences.updatedAt)}</span>
                                {visiblePreferences.data.preferences.submittedAt && (
                                    <span>First submitted: {formatTimestamp(visiblePreferences.data.preferences.submittedAt)}</span>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <span className="text-xs font-semibold text-muted-foreground">Priority Order:</span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {visiblePreferences.data.preferences.priorityOrder?.length > 0 ? (
                                        visiblePreferences.data.preferences.priorityOrder.map((p, idx) => (
                                            <Badge key={idx} variant="outline" className="text-xs capitalize font-medium">
                                                {idx + 1}. {p.replaceAll('_', ' ').toLowerCase()}
                                            </Badge>
                                        ))
                                    ) : (
                                        <span className="text-xs text-muted-foreground">No order selected</span>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                    <span className="font-semibold text-muted-foreground">Preferred Days</span>
                                    <p className="font-medium text-foreground">{formatDays(visiblePreferences.data.preferences.preferredDays)}</p>
                                </div>
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                    <span className="font-semibold text-muted-foreground">Avoided Days</span>
                                    <p className="font-medium text-foreground">{formatDays(visiblePreferences.data.preferences.avoidedDays)}</p>
                                </div>
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                    <span className="font-semibold text-muted-foreground">Desired Days Off</span>
                                    <p className="font-medium text-foreground">{formatDays(visiblePreferences.data.preferences.desiredDaysOff)}</p>
                                </div>
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                    <span className="font-semibold text-muted-foreground">Preferred Times</span>
                                    <p className="font-medium text-foreground">
                                        {visiblePreferences.data.preferences.preferredTimeRanges?.map((range) => `${Math.floor(range.startTime / 60).toString().padStart(2, '0')}:${(range.startTime % 60).toString().padStart(2, '0')}–${Math.floor(range.endTime / 60).toString().padStart(2, '0')}:${(range.endTime % 60).toString().padStart(2, '0')}`).join(', ') || 'None'}
                                    </p>
                                </div>
                            </div>

                            {visiblePreferences.data.preferences.avoidedTimeRanges?.length > 0 && (
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1 text-xs">
                                    <span className="font-semibold text-muted-foreground">Avoided Times</span>
                                    <p className="font-medium text-foreground">
                                        {visiblePreferences.data.preferences.avoidedTimeRanges.map((range) => `${Math.floor(range.startTime / 60).toString().padStart(2, '0')}:${(range.startTime % 60).toString().padStart(2, '0')}–${Math.floor(range.endTime / 60).toString().padStart(2, '0')}:${(range.endTime % 60).toString().padStart(2, '0')}`).join(', ')}
                                    </p>
                                </div>
                            )}

                            {visiblePreferences.data.preferences.note && (
                                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1 text-xs">
                                    <span className="font-semibold text-muted-foreground">Note from student:</span>
                                    <p className="italic text-foreground">{visiblePreferences.data.preferences.note}</p>
                                </div>
                            )}

                            <div>
                                <span className="text-xs font-semibold text-muted-foreground block mb-1.5">Preferred course groups:</span>
                                {visiblePreferences.data.preferences.preferredGroups?.length ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {visiblePreferences.data.preferences.preferredGroups.map((group) => {
                                            const details = visiblePreferences.data.availableGroups?.find((item) =>
                                                item.courseOfferingId === String(group.courseOfferingId)
                                                && item.groupNumber === group.groupNumber);
                                            return (
                                                <Badge key={`${group.courseOfferingId}-${group.groupNumber}`} variant="secondary" className="text-xs font-mono">
                                                    {details?.courseCode ?? 'Course'} · Grp {group.groupNumber}
                                                </Badge>
                                            );
                                        })}
                                    </div>
                                ) : <span className="text-xs text-muted-foreground">None</span>}
                            </div>

                            <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                                <Info className="size-4 shrink-0 mt-0.5 text-muted-foreground/70" />
                                <p>Preferences are guidance only. They do not override mandatory courses, prerequisites, offerings, capacity, conflicts or credit-hour limits.</p>
                            </div>
                        </>
                    )}
                </Card>
            )}

            {activeTab === 'eligible' && visibleSchedule.status === 'success' && (
                <EligibleCoursesPanel
                    key={`${studentId}:${selectedTermId}:${retry}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    schedule={visibleSchedule.data}
                    onRefresh={() => setRetry(value => value + 1)}
                    onCourseAdded={(courseLabel) => setCourseAddNotice({ key: `${studentId}:${selectedTermId}`, courseLabel })}
                />
            )}
            {activeTab === 'eligible' && visibleSchedule.status !== 'success' && (
                <Card className="p-5 text-sm text-muted-foreground">Create or load an advising draft before viewing eligible courses.</Card>
            )}

            {/* Tab 3: Mandatory Courses */}
            {activeTab === 'mandatory' && ['advisor', 'coordinator'].includes(actor) && (
                <Card className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                        <div className="flex items-center gap-2">
                            <BookOpen className="size-4 text-primary" />
                            <h2 className="text-base font-semibold">Mandatory-Course Candidates</h2>
                        </div>
                        {visibleMandatory.status === 'success' && (
                            <Badge variant="outline" className="text-xs">
                                {visibleMandatory.data?.courses?.length ?? 0} {visibleMandatory.data?.courses?.length === 1 ? 'Course' : 'Courses'}
                            </Badge>
                        )}
                    </div>
                    {visibleMandatory.status === 'loading' && <p role="status" className="text-sm text-muted-foreground">Loading candidates…</p>}
                    {visibleMandatory.status === 'error' && <p role="alert" className="text-sm text-destructive">{visibleMandatory.error}</p>}
                    {visibleMandatory.status === 'success' && !visibleMandatory.data?.courses?.length && (
                        <div className="rounded-lg border border-dashed border-border/70 p-6 text-center">
                            <CheckCircle2 className="size-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                            <p className="text-xs text-muted-foreground">There are no failed or unattended courses that remain mandatory after approved removals.</p>
                        </div>
                    )}
                    {visibleMandatory.status === 'success' && visibleMandatory.data?.courses?.length > 0 && (
                        <ul className="space-y-2.5">
                            {visibleMandatory.data.courses.map((course) => (
                                <li key={course.courseId} className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="font-semibold text-sm text-foreground">{course.courseCode} · {course.name}</p>
                                            <p className="text-xs text-muted-foreground">{course.creditHours} credit hours</p>
                                        </div>
                                        <Badge variant="destructive" className="text-[11px] font-semibold">
                                            Mandatory Retake
                                        </Badge>
                                    </div>
                                    {course.attempts && course.attempts.length > 0 && (
                                        <div className="border-t border-border/40 pt-2">
                                            <span className="text-[11px] font-semibold text-muted-foreground block mb-1">Previous Attempts:</span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {course.attempts.map((attempt, index) => (
                                                    <Badge key={`${attempt.academicTermId}-${attempt.attemptType}-${index}`} variant="outline" className="text-[11px] font-mono bg-background">
                                                        {String(attempt.status || '').charAt(0).toUpperCase() + String(attempt.status || '').slice(1).toLowerCase()} · {String(attempt.attemptType || '').split(/[_\s]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            )}

            {[visibleSchedule.status, visiblePreferences.status, visibleMandatory.status].includes('error') && (
                <div className="pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => setRetry((value) => value + 1)}
                    >
                        <RefreshCw className="h-4 w-4" />
                        Reload Scheduling Data
                    </Button>
                </div>
            )}
        </main>
    );
}

