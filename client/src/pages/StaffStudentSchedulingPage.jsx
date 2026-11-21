import { toast } from 'sonner';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { DAY_NAMES } from '@/lib/weekdays';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams,useLocation } from 'react-router-dom';
import {
    ArrowLeft,
    BookOpen,
    Info,
    RefreshCw,
    SlidersHorizontal,
} from 'lucide-react';
import { StudentBreadcrumbs } from
    '../features/advising-directory/StudentBreadcrumbs.jsx';
import SchedulingHeaderCreditHours from '../features/student-scheduling/SchedulingHeaderCreditHours.jsx';

import SchedulingWorkspaceNavigation, {
    SchedulingBottomNavigation,
    useSchedulingStepNavigation,
} from '../features/student-scheduling/SchedulingWorkspaceNavigation.jsx';
import MandatoryCourseCandidatesPage from './MandatoryCourseCandidatesPage.jsx';
import { BachelorProjectAssignmentForm } from '../features/bachelor-project/BachelorProjectAssignmentForm.jsx';
import SchedulingWorkspaceSkeleton, { SchedulingStepSkeleton, SchedulingInlineSkeleton } from '../features/student-scheduling/SchedulingWorkspaceSkeleton.jsx';
import api from '../lib/api.js';
import AdvisorPageHeader from '@/components/advising/AdvisorPageHeader.jsx';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

import {
    getMandatoryCourseCandidates,
    getStudentPreferences,
    getStudentSchedule,
} from '../api/studentFeatures.js';

import { getAdvisingStudent } from '../api/advisingStudents.js';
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
    return (
        error.response?.data?.error?.message ||
        'This information could not be loaded.'
    );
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
    return (
        days
            .map((day) => DAY_NAMES[day - 1] ?? `Day ${day}`)
            .join(', ') || 'None'
    );
}

function formatTimeRanges(ranges = []) {
    const formatTime = (minutes) =>
        `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`;

    return (
        ranges
            .map(
                (range) =>
                    `${formatTime(range.startTime)}–${formatTime(range.endTime)}`
            )
            .join(', ') || 'None'
    );
}

export function StaffStudentSchedulingPage({ inStudentWorkspace = false }) {
    const { studentId } = useParams();
    const navigate = useNavigate();
const { search } = useLocation();
const [draftSave, setDraftSave] = useState({ status: 'idle' });

useEffect(() => {
    if (draftSave.status !== 'success') return;

    const timer = window.setTimeout(() => {
        navigate(draftSave.returnPath, { replace: true });
    }, 1500);

    return () => window.clearTimeout(timer);
}, [draftSave, navigate]);
    const {
        loading: authLoading,
        isAuthenticated,
    } = useAuth();

    const [profileState, setProfileState] = useState({
        status: 'loading',
        profile: null,
        error: '',
    });

    useEffect(() => {
        if (authLoading || !isAuthenticated) {
            return undefined;
        }

        const controller = new AbortController();

        api.get('/profile/me', {
            signal: controller.signal,
        })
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
                if (!controller.signal.aborted) {
                    setProfileState({
                        status: 'error',
                        profile: null,
                        error: messageFrom(error),
                    });
                }
            });

        return () => controller.abort();
    }, [authLoading, isAuthenticated]);

    const actor = {
        ADVISOR: 'advisor',
        COORDINATOR: 'coordinator',
    }[profileState.profile?.role] ?? null;

    const {
        status: termsStatus,
        terms,
        error: termsError,
    } = useAcademicTerms();

    const [termId, setTermId] = useState(() => new URLSearchParams(search).get('termId') ?? '');
    const [retry, setRetry] = useState(0);
    const [activeTab, setActiveTab] = useState('preferences');
    const stepperAnchorRef = useRef(null);
    const previousTabRef = useRef(activeTab);

    useEffect(() => {
        if (previousTabRef.current === activeTab) return;
        previousTabRef.current = activeTab;
        const frame = requestAnimationFrame(() => {
            stepperAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        return () => cancelAnimationFrame(frame);
    }, [activeTab]);

    const [assignmentNotice, setAssignmentNotice] = useState(null);
    const [readyNotice, setReadyNotice] = useState(null);
    const [processedNotice, setProcessedNotice] = useState(null);
    const [reopenedNotice, setReopenedNotice] = useState(null);
    const [slotRemovalNotice, setSlotRemovalNotice] = useState(null);
    const [courseAddNotice, setCourseAddNotice] = useState(null);
    const [courseRemoveNotice, setCourseRemoveNotice] = useState(null);

    const [schedule, setSchedule] = useState({
        status: 'idle',
        requestKey: '',
        data: null,
        error: '',
    });

    const [preferences, setPreferences] = useState({
        status: 'idle',
        requestKey: '',
        data: null,
        error: '',
    });

    const [mandatory, setMandatory] = useState({
        status: 'idle',
        requestKey: '',
        data: null,
        error: '',
    });

    // Actual student information for the header.
    // This does not replace the studentId used by scheduling APIs.
    const [studentDetails, setStudentDetails] = useState({
        status: 'loading',
        data: null,
        error: '',
    });

    useEffect(() => {
        if (!studentId || !actor) {
            return undefined;
        }

        const controller = new AbortController();

        setStudentDetails({
            status: 'loading',
            data: null,
            error: '',
        });

        getAdvisingStudent(studentId, {
            signal: controller.signal,
        })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setStudentDetails({
    status: 'success',
    studentId,
    data: response.data,
    error: '',
});
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setStudentDetails({
                        status: 'error',
                        data: null,
                        error: messageFrom(error),
                    });
                }
            });

        return () => controller.abort();
    }, [studentId, actor, retry]);

    const studentDisplayName =
        studentDetails.status === 'success'
            ? studentDetails.data?.fullName || 'Student'
            : studentDetails.status === 'loading'
                ? 'Loading student…'
                : 'Student name unavailable';

    const portalPath =
        actor === 'advisor'
            ? studentId
                ? `/advisor/students/${encodeURIComponent(studentId)}`
                : '/advisor/students'
            : actor === 'coordinator'
                ? studentId
                    ? `/coordinator/students?studentId=${encodeURIComponent(studentId)}`
                    : '/coordinator/students'
                : '/admin/academic-terms';

    const now = new Date();

    const activeTerm = terms.find(
        (term) =>
            term.termStartDate &&
            term.termEndDate &&
            new Date(term.termStartDate) <= now &&
            now <= new Date(term.termEndDate)
    );

    const selectedTermId =
        termId ||
        (
            activeTerm
                ? String(activeTerm._id)
                : String(terms[0]?._id ?? '')
        );

    const requestKey =
        `${studentId ?? ''}:${selectedTermId}:${profileState.profile?.userId ?? ''}:${retry}`;

    useEffect(() => {
        if (!studentId || !selectedTermId || !actor) {
            return undefined;
        }

        const controller = new AbortController();

        getStudentSchedule(studentId, selectedTermId, {
            signal: controller.signal,
        })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setSchedule({
                        status: 'success',
                        requestKey,
                        data: response.schedule,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    const failure = describeScheduleFailure(error);

                    setSchedule({
                        status: 'error',
                        requestKey,
                        data: null,
                        error: failure.message,
                        failureKind: failure.kind,
                    });
                }
            });

        getStudentPreferences(studentId, selectedTermId, {
            signal: controller.signal,
        })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setPreferences({
                        status: 'success',
                        requestKey,
                        data: response.data,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setPreferences({
                        status: 'error',
                        requestKey,
                        data: null,
                        error: messageFrom(error),
                    });
                }
            });

        getMandatoryCourseCandidates(studentId, selectedTermId, {
            signal: controller.signal,
        })
            .then((response) => {
                if (!controller.signal.aborted) {
                    setMandatory({
                        status: 'success',
                        requestKey,
                        data: response,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setMandatory({
                        status: 'error',
                        requestKey,
                        data: null,
                        error: messageFrom(error),
                    });
                }
            });

        return () => controller.abort();
    }, [
        studentId,
        selectedTermId,
        actor,
        retry,
        requestKey,
    ]);

    const visibleSchedule =
        schedule.requestKey === requestKey
            ? schedule
            : { ...schedule, status: 'loading' };

            const isSavingDraft =
    draftSave.status === 'pending' || draftSave.status === 'success';

const canSaveDraft =
    Boolean(studentId && selectedTermId) &&
    visibleSchedule.status === 'success' &&
    visibleSchedule.data?.scheduleType === 'ADVISING' &&
    visibleSchedule.data?.state === 'DRAFT';

async function handleSaveDraft() {
    if (!canSaveDraft || isSavingDraft) return;

    setDraftSave({ status: 'pending' });

    try {
        const { schedule: saved } = await getStudentSchedule(
            studentId,
            selectedTermId
        );

        if (saved?.scheduleType !== 'ADVISING' || saved.state !== 'DRAFT') {
            setDraftSave({
                status: 'error',
                message: 'The editable draft could not be confirmed. Reload the schedule and try again.',
            });
            return;
        }

        const studentPath = `/${actor}/students/${encodeURIComponent(studentId)}`;

        toast.success('Draft saved successfully.');
        setDraftSave({
            status: 'success',
            returnPath: `${studentPath}${search}`,
        });
    } catch {
        setDraftSave({
            status: 'error',
            message:
                'Could not confirm the draft was saved. Reload the schedule and check its status before leaving.',
        });
    }
}
    const visiblePreferences =
        preferences.requestKey === requestKey
            ? preferences
            : { ...preferences, status: 'loading' };

    const visibleMandatory =
        mandatory.requestKey === requestKey
            ? mandatory
            : { ...mandatory, status: 'loading' };

    const openingStepRef = useRef({ key: '', settled: false });
    const openingStepKey = JSON.stringify([studentId, selectedTermId, actor]);
    const [resolvedOpeningStepKey, setResolvedOpeningStepKey] = useState(null);
    const openingSchedule =
        visibleSchedule.status === 'success' ? visibleSchedule.data : null;

    const defaultTermId = String(activeTerm?._id ?? terms[0]?._id ?? '');
    const isDefaultTerm = selectedTermId === defaultTermId;

    const hasCurrentStudentDetails =
        studentDetails.status === 'success' &&
        studentDetails.studentId === studentId;

    const workflowStatus = hasCurrentStudentDetails
        ? String(studentDetails.data?.workflowStatus ?? '').trim().toLowerCase()
        : '';

    useEffect(() => {
        if (!studentId || !selectedTermId || !actor) {
            return undefined;
        }

        if (openingStepRef.current.key !== openingStepKey) {
            openingStepRef.current = { key: openingStepKey, settled: false };
        }

        const opening = openingStepRef.current;

        if (opening.settled || visibleSchedule.status === 'loading') {
            return undefined;
        }

        function openTab(tab) {
            if (
                openingStepRef.current !== opening ||
                opening.settled
            ) {
                return;
            }

                        opening.settled = true;
            setActiveTab(tab);
            setResolvedOpeningStepKey(openingStepKey);
        }

        if (!openingSchedule) {
            openTab('preferences');
            return undefined;
        }

        if (
            openingSchedule.state === 'PROCESSED' ||
            openingSchedule.state === 'READY_FOR_STUDENT_REVIEW'
        ) {
            openTab('schedule');
            return undefined;
        }

        if (openingSchedule.state === 'REOPENED') {
            openTab('mandatory');
            return undefined;
        }

        if (openingSchedule.state !== 'DRAFT') {
            openTab('preferences');
            return undefined;
        }

        if (
            isDefaultTerm &&
            !hasCurrentStudentDetails &&
            studentDetails.status !== 'error'
        ) {
            return undefined;
        }

        if (
            isDefaultTerm &&
            [
                'ready_for_student_review',
                'change_request_pending',
                'pending_approval',
                'awaiting_payment_choice',
                'deferred_to_next_installment',
                'ready_to_process',
            ].includes(workflowStatus)
        ) {
            openTab('schedule');
            return undefined;
        }

        openTab('mandatory');
        return undefined;
    }, [
        actor,
        hasCurrentStudentDetails,
        isDefaultTerm,
        openingSchedule,
        openingStepKey,
        selectedTermId,
        studentDetails.status,
        studentId,
        visibleSchedule.status,
        workflowStatus,
    ]);

    function handleSchedulingTabChange(tab) {
        openingStepRef.current = { key: openingStepKey, settled: true };
        setActiveTab(tab);
    }

   const mandatoryCandidates =
    visibleMandatory.status === 'success'
        ? (visibleMandatory.data?.courses ??
            visibleMandatory.data?.candidates ??
            [])
        : [];

const unavailableMandatoryCourses = mandatoryCandidates.filter(
    (course) =>
        !course.selected && (course.offerings ?? []).length === 0
);

const stepNavigation = useSchedulingStepNavigation({
    activeTab,
    onTabChange: handleSchedulingTabChange,
    studentId,
    termId: selectedTermId,
    schedule: visibleSchedule.data,
    scheduleStatus: visibleSchedule.status,
    refreshKey: retry,
    unavailableMandatoryCourseCodes: unavailableMandatoryCourses.map(
        (course) => course.courseCode
    ),
});

        const isOpeningStepLoading =
        isAuthenticated &&
        profileState.status === 'success' &&
        ['advisor', 'coordinator'].includes(actor) &&
        Boolean(studentId) &&
        (
            termsStatus === 'loading' ||
            (
                Boolean(selectedTermId) &&
                resolvedOpeningStepKey !== openingStepKey
            )
        );

    if (
        authLoading ||
        (isAuthenticated && profileState.status === 'loading') ||
        isOpeningStepLoading
    ) {
        return (
            <main className="mx-auto max-w-7xl p-6">
                <SchedulingWorkspaceSkeleton />
            </main>
        );
    }

    if (!isAuthenticated) {
        return (
            <main
                className="mx-auto max-w-7xl p-6"
                role="alert"
            >
                Sign in with an authorized staff account to review
                a student&apos;s scheduling information.
            </main>
        );
    }

    if (profileState.status === 'error') {
        return (
            <main
                className="mx-auto max-w-7xl p-6"
                role="alert"
            >
                {profileState.error}
            </main>
        );
    }

    if (!['advisor', 'coordinator'].includes(actor)) {
        return (
            <main
                className="mx-auto max-w-7xl p-6"
                role="alert"
            >
                Staff access is required for this page.
            </main>
        );
    }

    return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">

        {!inStudentWorkspace && <StudentBreadcrumbs
            directoryPath={
                actor === 'advisor'
                    ? '/advisor/students'
                    : '/coordinator/students'
            }
            studentName={studentDisplayName}
            studentPath={
                actor === 'advisor'
                    ? `/advisor/students/${encodeURIComponent(studentId)}`
                    : undefined
            }
            currentPage="Student Schedule Review"
        />}

        {/* ADVISOR HEADER */}
        <AdvisorPageHeader
            
                eyebrow="STUDENT SCHEDULING"
                title="Student Schedule Review"
                description={inStudentWorkspace ? "Review and manage the academic schedule." : `${studentDisplayName} · Review and manage the academic schedule.`}
                action={
                    <div className="scheduling-header-actions">

                        <div className="scheduling-header-term">
                            <select
                                id="staff-term"
                                aria-label="Academic term"
                                value={selectedTermId}
                                onChange={(event) =>
                                    setTermId(event.target.value)
                                }
                                disabled={termsStatus !== 'success'}
                                className="scheduling-header-term__select"
                            >
                                {terms.map((term) => (
                                    <option
                                        key={term._id}
                                        value={term._id}
                                    >
                                        {term.season} {term.academicYear}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <SchedulingHeaderCreditHours
                            studentId={studentId}
                            termId={selectedTermId}
                            scheduleStatus={visibleSchedule.status}
                            refreshKey={retry}
                            creditHourAllowance={
                                studentDetails.status === 'success'
                                    ? studentDetails.data?.creditHourAllowance
                                    : null
                            }
                        />
                    </div>
                }
            />

            {termsStatus === 'loading' && (
                <p
                    role="status"
                    className="text-xs text-muted-foreground"
                >
                    Loading academic terms…
                </p>
            )}

            {termsStatus === 'error' && (
                <p
                    role="alert"
                    className="text-xs text-destructive"
                >
                    {termsError}
                </p>
            )}

            {termsStatus === 'success' && !terms.length && (
                <p className="text-xs text-muted-foreground">
                    No academic terms are available yet.
                </p>
            )}

            {/* SUCCESS NOTIFICATIONS */}
            {readyNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            Advising schedule marked ready for student
                            review successfully. The student can now
                            view the schedule.
                        </OfferingFeedback>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReadyNotice(null)}
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {processedNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            Advising schedule processed successfully.
                            The student can now view and download the
                            final schedule.
                        </OfferingFeedback>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setProcessedNotice(null)}
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {reopenedNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            Advising schedule reopened successfully.
                            It is now a draft and hidden from the
                            student until marked ready again.
                        </OfferingFeedback>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReopenedNotice(null)}
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {assignmentNotice === `${studentId}:${selectedTermId}` && (
                <OfferingFeedback kind="success">
                    Slots assigned successfully. The weekly schedule
                    has been refreshed.
                </OfferingFeedback>
            )}

            {slotRemovalNotice?.key === `${studentId}:${selectedTermId}` && (
                <OfferingFeedback kind="success">
                    {slotRemovalNotice.message}
                </OfferingFeedback>
            )}

            {courseAddNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            {courseAddNotice.courseLabel} was added to
                            the draft successfully. Assign its slots
                            separately.
                        </OfferingFeedback>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCourseAddNotice(null)}
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {courseRemoveNotice?.key === `${studentId}:${selectedTermId}` && (
                <div className="flex items-start gap-2">
                    <div className="flex-1">
                        <OfferingFeedback kind="success">
                            {courseRemoveNotice.courseLabel} was removed
                            from the draft. Any reserved slots were
                            released.
                        </OfferingFeedback>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCourseRemoveNotice(null)}
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {/* TOP STEPPER */}
            <div ref={stepperAnchorRef} className="scroll-mt-5">
            <SchedulingWorkspaceNavigation
                activeTab={activeTab}
                navigation={stepNavigation}
            />
            </div>

            {/* STEP 1 — OVERVIEW */}
            {activeTab === 'preferences' &&
                ['advisor', 'coordinator'].includes(actor) && (
                (visibleSchedule.status === 'loading' || visiblePreferences.status === 'loading' || studentDetails.status === 'loading') ? <SchedulingStepSkeleton step="preferences" /> : (
                <section
                    className="scheduling-overview"
                    aria-labelledby="scheduling-overview-title"
                >
                    <div className="scheduling-overview__heading">
                        <div>
                            <p className="scheduling-overview__eyebrow">
                                Step 1 of 6
                            </p>

                            <h2 id="scheduling-overview-title">
                                Student &amp; Draft Overview
                            </h2>

                            <p>
                                Review the current scheduling information
                                and manage the draft.
                            </p>
                        </div>

                        <Badge variant="outline">
                            {visibleSchedule.data?.state?.replaceAll('_', ' ')
                                ?? (
                                    visibleSchedule.status === 'loading'
                                        ? 'Loading'
                                        : 'No schedule loaded'
                                )}
                        </Badge>
                    </div>

                    <div className="scheduling-overview__grid">
                        <Card className="scheduling-overview__details p-5 space-y-4">
                            <div className="flex items-center gap-2">
                                <BookOpen className="size-4 text-primary" />

                                <h3 className="text-base font-semibold">
                                    {inStudentWorkspace ? "Schedule details" : "Student & schedule details"}
                                </h3>
                            </div>

                            <dl className="scheduling-overview__facts">
                                {!inStudentWorkspace && <>
                                    <div>
                                        <dt>Student name</dt>
                                        <dd>{studentDisplayName}</dd>
                                    </div>
                                    <div>
                                        <dt>Student ID</dt>
                                        <dd>{studentDetails.data?.studentNumber ?? 'Not available'}</dd>
                                    </div>
                                </>}
                                <div>
                                    <dt>Academic term</dt>
                                    <dd>
                                        {terms.find((term) =>
                                            String(term._id) === selectedTermId
                                        )?.academicYear ?? 'Not available'}
                                        {' · '}
                                        {terms.find((term) =>
                                            String(term._id) === selectedTermId
                                        )?.season ?? 'Not available'}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Schedule status</dt>
                                    <dd>
                                        {visibleSchedule.data?.state?.replaceAll('_', ' ')
                                            ?? (
                                                visibleSchedule.status === 'error'
                                                    ? 'Unavailable'
                                                    : 'Loading'
                                            )}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Courses in schedule</dt>
                                    <dd>
                                        {visibleSchedule.status === 'success'
                                            ? (
                                                visibleSchedule.data?.courses?.length
                                                ?? 0
                                            )
                                            : 'Not available'}
                                    </dd>
                                </div>
                            </dl>

                            <p className="scheduling-overview__note">
                                Additional academic-standing and
                                bachelor-eligibility information will
                                appear only when provided by the
                                existing data source.
                            </p>
                        </Card>

                        <div className="scheduling-overview__preferences">
                            <Card className="p-5 space-y-4">
                                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                                    <div className="flex items-center gap-2">
                                        <SlidersHorizontal className="size-4 text-primary" />

                                        <h2 className="text-base font-semibold">
                                            Submitted Preferences
                                        </h2>
                                    </div>

                                    {visiblePreferences.status === 'success' &&
                                        visiblePreferences.data?.preferences && (
                                        <Badge
                                            variant="outline"
                                            className="text-xs border-primary/30 bg-primary/10 text-primary"
                                        >
                                            Submitted
                                        </Badge>
                                    )}
                                </div>

                                {visiblePreferences.status === 'loading' && (
                                    <p
                                        role="status"
                                        className="text-sm text-muted-foreground"
                                    >
                                        Loading preferences…
                                    </p>
                                )}

                                {visiblePreferences.status === 'error' && (
                                    <p
                                        role="alert"
                                        className="text-sm text-destructive"
                                    >
                                        {visiblePreferences.error}
                                    </p>
                                )}

                                {visiblePreferences.status === 'success' &&
                                    !visiblePreferences.data?.preferences && (
                                    <div className="rounded-lg border border-dashed border-border/70 p-6 text-center">
                                        <p className="text-xs text-muted-foreground">
                                            The student has not submitted
                                            preferences for this term.
                                            Continue schedule planning
                                            without them.
                                        </p>
                                    </div>
                                )}

                                {visiblePreferences.status === 'success' &&
                                    visiblePreferences.data?.preferences && (
                                    <>
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                            <span>
                                                Last updated:{' '}
                                                {formatTimestamp(
                                                    visiblePreferences.data.preferences.updatedAt
                                                )}
                                            </span>

                                            {visiblePreferences.data.preferences.submittedAt && (
                                                <span>
                                                    First submitted:{' '}
                                                    {formatTimestamp(
                                                        visiblePreferences.data.preferences.submittedAt
                                                    )}
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-1.5">
                                            <span className="text-xs font-semibold text-muted-foreground">
                                                Priority Order:
                                            </span>

                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {visiblePreferences.data.preferences.priorityOrder?.length > 0
                                                    ? visiblePreferences.data.preferences.priorityOrder.map(
                                                        (priority, index) => (
                                                            <Badge
                                                                key={index}
                                                                variant="outline"
                                                                className="text-xs capitalize font-medium"
                                                            >
                                                                {index + 1}.{' '}
                                                                {priority.replaceAll('_', ' ').toLowerCase()}
                                                            </Badge>
                                                        )
                                                    )
                                                    : (
                                                        <span className="text-xs text-muted-foreground">
                                                            No order selected
                                                        </span>
                                                    )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                                <span className="font-semibold text-muted-foreground">
                                                    Preferred Days
                                                </span>

                                                <p className="font-medium text-foreground">
                                                    {formatDays(
                                                        visiblePreferences.data.preferences.preferredDays
                                                    )}
                                                </p>
                                            </div>

                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                                <span className="font-semibold text-muted-foreground">
                                                    Avoided Days
                                                </span>

                                                <p className="font-medium text-foreground">
                                                    {formatDays(
                                                        visiblePreferences.data.preferences.avoidedDays
                                                    )}
                                                </p>
                                            </div>

                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                                <span className="font-semibold text-muted-foreground">
                                                    Desired Days Off
                                                </span>

                                                <p className="font-medium text-foreground">
                                                    {formatDays(
                                                        visiblePreferences.data.preferences.desiredDaysOff
                                                    )}
                                                </p>
                                            </div>

                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1">
                                                <span className="font-semibold text-muted-foreground">
                                                    Preferred Times
                                                </span>

                                                <p className="font-medium text-foreground">
                                                    {formatTimeRanges(
                                                        visiblePreferences.data.preferences.preferredTimeRanges
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        {visiblePreferences.data.preferences.avoidedTimeRanges?.length > 0 && (
                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1 text-xs">
                                                <span className="font-semibold text-muted-foreground">
                                                    Avoided Times
                                                </span>

                                                <p className="font-medium text-foreground">
                                                    {formatTimeRanges(
                                                        visiblePreferences.data.preferences.avoidedTimeRanges
                                                    )}
                                                </p>
                                            </div>
                                        )}

                                        {visiblePreferences.data.preferences.note && (
                                            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-1 text-xs">
                                                <span className="font-semibold text-muted-foreground">
                                                    Note from student:
                                                </span>

                                                <p className="italic text-foreground">
                                                    {visiblePreferences.data.preferences.note}
                                                </p>
                                            </div>
                                        )}

                                        <div>
                                            <span className="text-xs font-semibold text-muted-foreground block mb-1.5">
                                                Preferred course groups:
                                            </span>

                                            {visiblePreferences.data.preferences.preferredGroups?.length ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {visiblePreferences.data.preferences.preferredGroups.map(
                                                        (group) => {
                                                            const details =
                                                                visiblePreferences.data.availableGroups?.find(
                                                                    (item) =>
                                                                        item.courseOfferingId === String(group.courseOfferingId) &&
                                                                        item.groupNumber === group.groupNumber
                                                                );

                                                            return (
                                                                <Badge
                                                                    key={`${group.courseOfferingId}-${group.groupNumber}`}
                                                                    variant="secondary"
                                                                    className="text-xs font-mono"
                                                                >
                                                                    {details?.courseCode ?? 'Course'}
                                                                    {' · Grp '}
                                                                    {group.groupNumber}
                                                                </Badge>
                                                            );
                                                        }
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">
                                                    None
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                                            <Info className="size-4 shrink-0 mt-0.5 text-muted-foreground/70" />

                                            <p>
                                                Preferences are guidance only.
                                                They do not override mandatory
                                                courses, prerequisites,
                                                offerings, capacity, conflicts
                                                or credit-hour limits.
                                            </p>
                                        </div>
                                    </>
                                )}
                            </Card>
                        </div>
                    </div>

                    <div className="scheduling-overview__draft">
                        <div className="scheduling-overview__draft-title">
                            <h3>Draft management</h3>

                            <p>
                                Use the existing draft creation and
                                persistence controls.
                            </p>
                        </div>

                        {selectedTermId &&
                            ['advisor', 'coordinator'].includes(actor) && (
                            <AdvisingDraftAction
                                key={`${studentId}:${selectedTermId}`}
                                studentId={studentId}
                                termId={selectedTermId}
                                scheduleStatus={visibleSchedule.status}
                                schedule={visibleSchedule.data}
                                missing={
                                    visibleSchedule.status === 'error' &&
                                    visibleSchedule.failureKind === 'missing'
                                }
                                preferencesStatus={visiblePreferences.status}
                                preferences={visiblePreferences.data}
                                onCreated={() =>
                                    setRetry((value) => value + 1)}
                            />
                        )}
                    </div>
                </section>
            ))}

            {/* STEP 2 — MANDATORY */}
            {activeTab === 'mandatory' &&
                ['advisor', 'coordinator'].includes(actor) &&
                selectedTermId && (
                <MandatoryCourseCandidatesPage
                    key={`${studentId}:${selectedTermId}`}
                    embedded
                    studentId={studentId}
                    initialTermId={selectedTermId}
                    onChanged={() => {
                        setRetry((value) => value + 1);
                    }}
                />
            )}

            {/* STEP 3 — BACHELOR PROJECT */}
            {activeTab === 'bachelor' &&
                ['advisor', 'coordinator'].includes(actor) && (
                <section className="mx-auto max-w-5xl space-y-4">
                    
                    <BachelorProjectAssignmentForm
                        key={`${studentId}:${selectedTermId}`}
                        studentId={studentId}
                        embedded
                        initialTermId={selectedTermId}
                        onChanged={() => setRetry((value) => value + 1)}
                        onExtraHoursSubmitted={() => handleSchedulingTabChange('eligible')}
                    />
                </section>
            )}

            {/* STEP 4 — COURSES */}
            {activeTab === 'eligible' && (visibleSchedule.status === 'loading' ? <SchedulingStepSkeleton step="eligible" /> : (
                <section
                    className="scheduling-courses"
                    aria-labelledby="scheduling-courses-title"
                >
                    <header className="scheduling-courses__header">
                        <div>
                            <p className="scheduling-courses__eyebrow">
                                Step 4 of 6
                            </p>

                            <h2 id="scheduling-courses-title">
                                Build Draft
                            </h2>

                            <p>
                                Review eligible courses and the courses
                                already in the draft.
                            </p>
                        </div>

                        <Badge variant="outline">
                            {visibleSchedule.data?.state?.replaceAll('_', ' ')
                                ?? (
                                    visibleSchedule.status === 'loading'
                                        ? 'Loading'
                                        : 'No schedule loaded'
                                )}
                        </Badge>
                    </header>

                    <div className="scheduling-courses__grid">
                        <section
                            className="scheduling-courses__panel"
                            aria-label="Eligible courses"
                        >
                            {visibleSchedule.status === 'success' ? (
                                <EligibleCoursesPanel
                                    key={`${studentId}:${selectedTermId}:${retry}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    schedule={visibleSchedule.data}
                                    onRefresh={() =>
                                        setRetry((value) => value + 1)}
                                    onCourseAdded={(courseLabel) =>
                                        setCourseAddNotice({
                                            key: `${studentId}:${selectedTermId}`,
                                            courseLabel,
                                        })}
                                />
                            ) : (
                                <Card className="p-5 text-sm text-muted-foreground">
                                    Create or load an advising draft
                                    before viewing eligible courses.
                                </Card>
                            )}
                        </section>

                        <section
                            className="scheduling-courses__panel"
                            aria-label="Courses in draft"
                        >
                            {visibleSchedule.status === 'success' &&
                                visibleSchedule.data ? (
                                <DraftCoursesPanel
                                    schedule={visibleSchedule.data}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    actor={actor}
                                    onRemoved={(courseLabel) => {
                                        setCourseRemoveNotice({
                                            key: `${studentId}:${selectedTermId}`,
                                            courseLabel,
                                        });

                                        setRetry((value) => value + 1);
                                    }}
                                />
                            ) : (
                                <Card className="p-5 text-sm text-muted-foreground">
                                    Create or load an advising draft
                                    before viewing draft courses.
                                </Card>
                            )}
                        </section>
                    </div>

                    <section
                        className="scheduling-courses__hours"
                        aria-label="Credit hours"
                    >
                        {actor && (
                            <AdvisingCreditHoursPanel
                                key={`${studentId}:${selectedTermId}`}
                                studentId={studentId}
                                termId={selectedTermId}
                                scheduleStatus={visibleSchedule.status}
                                refreshKey={retry}
                            />
                        )}
                    </section>
                </section>
            ))}

            {activeTab === 'credit-hours' && actor && (
                <AdvisingCreditHoursPanel
                    key={`${studentId}:${selectedTermId}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    scheduleStatus={visibleSchedule.status}
                    refreshKey={retry}
                />
            )}

            {/* STEP 4 — SLOTS */}
            {activeTab === 'slots' && (visibleSchedule.status === 'loading' ? <SchedulingStepSkeleton step="slots" /> : (
                <section
                    className="scheduling-slots"
                    aria-labelledby="scheduling-slots-title"
                >
                    <header className="scheduling-slots__header">
                        <div>
                            <p className="scheduling-slots__eyebrow">
                                Step 5 of 6
                            </p>

                            <h2 id="scheduling-slots-title">
                                Slot Assignment
                            </h2>

                            <p>
                                Review available slots, assign class
                                sessions, and inspect the weekly timetable.
                            </p>
                        </div>

                        <Badge variant="outline">
                            {visibleSchedule.data?.state?.replaceAll('_', ' ')
                                ?? (
                                    visibleSchedule.status === 'loading'
                                        ? 'Loading'
                                        : 'No schedule loaded'
                                )}
                        </Badge>
                    </header>

                    {unavailableMandatoryCourses.length > 0 && (
                        <Card className="space-y-1 p-4 text-sm">
                            <p className="font-medium">Mandatory courses unavailable this term</p>
                            <p className="text-muted-foreground">
                                No published offerings for{' '}
                                {unavailableMandatoryCourses.map(course => course.courseCode).join(', ')}.
                                {' '}You can assign slots for courses in the draft.
                            </p>
                        </Card>
                    )}

                    <div className="scheduling-slots__grid">
                        <section
                            className="scheduling-slots__panel"
                            aria-label="Available slots"
                        >
                            {['advisor', 'coordinator'].includes(actor) &&
                                visibleSchedule.status === 'success' ? (
                                <AdvisingAvailableSlotsPanel
                                    key={`${studentId}:${selectedTermId}:${retry}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    schedule={visibleSchedule.data}
                                    onRefresh={() =>
                                        setRetry((value) => value + 1)}
                                />
                            ) : (
                                <Card className="p-5 text-sm text-muted-foreground">
                                    Create or load an advising draft
                                    before viewing available slots.
                                </Card>
                            )}
                        </section>

                        <section
                            className="scheduling-slots__panel"
                            aria-label="Assign slots"
                        >
                            {actor && (
                                <AdvisingSlotAssignmentPanel
                                    key={`${studentId}:${selectedTermId}:${retry}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    onAssigned={() => {
                                        setAssignmentNotice(
                                            `${studentId}:${selectedTermId}`
                                        );

                                        setRetry((value) => value + 1);

                                        handleSchedulingTabChange('schedule');
                                    }}
                                />
                            )}
                        </section>
                    </div>

                    <section
                        className="scheduling-slots__calendar"
                        aria-label="Weekly timetable"
                    >
                        {visibleSchedule.status === 'loading' && (
                            <Card
                                role="status"
                                className="p-8 text-center text-sm text-muted-foreground"
                            >
                                Loading schedule…
                            </Card>
                        )}

                        {visibleSchedule.status === 'error' && (
                            <Card className="p-5 text-sm text-muted-foreground">
                                {visibleSchedule.error}
                            </Card>
                        )}

                        {visibleSchedule.status === 'success' &&
                            visibleSchedule.data && (
                            <EditableScheduleCalendar
                                schedule={visibleSchedule.data}
                                studentId={studentId}
                                termId={selectedTermId}
                                actor={actor}
                                onRemoved={(message) => {
                                    setSlotRemovalNotice({
                                        key: `${studentId}:${selectedTermId}`,
                                        message,
                                    });

                                    setRetry((value) => value + 1);
                                }}
                            />
                        )}
                    </section>
                </section>
            ))}

            {activeTab === 'assign-slots' && actor && (
                <AdvisingSlotAssignmentPanel
                    key={`${studentId}:${selectedTermId}:${retry}`}
                    studentId={studentId}
                    termId={selectedTermId}
                    onAssigned={() => {
                        setAssignmentNotice(
                            `${studentId}:${selectedTermId}`
                        );

                        setRetry((value) => value + 1);

                        handleSchedulingTabChange('schedule');
                    }}
                />
            )}

            {/* STEP 5 — REVIEW */}
            {activeTab === 'schedule' && (visibleSchedule.status === 'loading' ? <SchedulingStepSkeleton step="schedule" /> : (
                <section className="space-y-4">
                    {visibleSchedule.status === 'loading' && (
                        <Card
                            role="status"
                            className="p-8 text-center text-sm text-muted-foreground"
                        >
                            Loading schedule…
                        </Card>
                    )}

                    {visibleSchedule.status === 'error' && (
                        visibleSchedule.failureKind === 'missing' ? (
                            <Card
                                role="status"
                                className="border-dashed p-6 text-center"
                            >
                                <p className="text-sm font-medium text-foreground">
                                    No Schedule Found
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                                    {visibleSchedule.error}
                                </p>
                            </Card>
                        ) : (
                            <div
                                role="alert"
                                className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
                            >
                                {visibleSchedule.error}
                            </div>
                        )
                    )}

                    {visibleSchedule.status === 'success' &&
                        visibleSchedule.data && (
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
                                        toast.success('Schedule is ready for student review.');
                                        setReadyNotice({
                                            key: `${studentId}:${selectedTermId}`,
                                        });

                                        setRetry((value) => value + 1);
                                    }}
                                />
                            )}

                            {visibleSchedule.data.state === 'READY_FOR_STUDENT_REVIEW' &&
                                actor && (
                                <AdvisingProcessingPanel
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    onProcessed={() => {
                                        toast.success('Schedule processed.');
                                        setProcessedNotice({
                                            key: `${studentId}:${selectedTermId}`,
                                        });

                                        setRetry((value) => value + 1);
                                    }}
                                />
                            )}

                            {visibleSchedule.data.state === 'PROCESSED' &&
                                actor && (
                                <AdvisingReopeningPanel
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    onReopened={() => {
                                        toast.success('Schedule reopened as a draft.');
                                        setReopenedNotice({
                                            key: `${studentId}:${selectedTermId}`,
                                        });

                                        setRetry((value) => value + 1);
                                    }}
                                />
                            )}

                            <EditableScheduleCalendar
                                schedule={visibleSchedule.data}
                                studentId={studentId}
                                termId={selectedTermId}
                                actor={actor}
                                onRemoved={(message) => {
                                    setSlotRemovalNotice({
                                        key: `${studentId}:${selectedTermId}`,
                                        message,
                                    });

                                    setRetry((value) => value + 1);
                                }}
                            />
                        </>
                    )}
                </section>
            ))}

            {/* RELOAD */}
            {[
                visibleSchedule.status,
                visiblePreferences.status,
                visibleMandatory.status,
            ].includes('error') && (
                <div className="pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() =>
                            setRetry((value) => value + 1)}
                    >
                        <RefreshCw className="h-4 w-4" />
                        Reload Scheduling Data
                    </Button>
                </div>
            )}

            {/* BOTTOM BACK / NEXT NAVIGATION */}
           <SchedulingBottomNavigation
    navigation={stepNavigation}
    onSaveDraft={canSaveDraft ? handleSaveDraft : undefined}
    savingDraft={isSavingDraft}
    draftSaveFeedback={draftSave}
/>

        </main>
    );
}



