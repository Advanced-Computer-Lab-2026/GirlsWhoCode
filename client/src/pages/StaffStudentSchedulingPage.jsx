import { ExtraHoursGuidedCreate } from "../features/extra-hours/ExtraHoursGuidedCreate.jsx";
import { toast } from 'sonner';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { DAY_NAMES } from '@/lib/weekdays';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams,useLocation, useOutletContext } from 'react-router-dom';
import {
    ArrowLeft,
    BookOpen,
    Info,
    SlidersHorizontal
} from 'lucide-react';
import { StudentBreadcrumbs } from
    '../features/advising-directory/StudentBreadcrumbs.jsx';
import SchedulingHeaderCreditHours from '../features/student-scheduling/SchedulingHeaderCreditHours.jsx';
import AcademicTermSelect from '../components/ui/AcademicTermSelect.jsx';
import { showStepTransitionToast } from
    '@/components/shared/StepTransitionToast.jsx';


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
import { SchedulingOverview } from '../features/student-scheduling/SchedulingOverview.jsx';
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
    const workspace = useOutletContext();
    const navigate = useNavigate();
const { search } = useLocation();
const [draftSave, setDraftSave] = useState({ status: 'idle' });

const [mandatoryTransitionRequest, setMandatoryTransitionRequest] =
    useState(null);

const mandatoryTransitionToastRef = useRef(null);

const latestStepNavigation = useRef(null);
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
    const opensPreferences = inStudentWorkspace && actor === 'coordinator' && workspace?.coordinatorAdvising === true;

    const {
        status: termsStatus,
        terms,
        error: termsError,
    } = useAcademicTerms();

    const [termId, setTermId] = useState(() => new URLSearchParams(search).get('termId') ?? '');
    const [retry, setRetry] = useState(0);
    const refreshUnified = useCallback(() => setRetry(value => value + 1), []);
    const mandatoryControls = useRef(null);
    const optionalControls = useRef(null);
    const [mandatorySummary, setMandatorySummary] = useState({count:0,hours:0,ready:false});
    const [optionalSummary, setOptionalSummary] = useState({count:0,hours:0,ready:false,available:0});
    const [bachelorOptions, setBachelorOptions] = useState(null);
    const [bachelorRequest, setBachelorRequest] = useState(null);
    const [savingUnified, setSavingUnified] = useState(false);
    const [courseCategory, setCourseCategory] = useState('mandatory');
    const savingUnifiedRef = useRef(false);
    async function saveUnifiedCourses() {
        if (savingUnifiedRef.current || !mandatorySummary.ready || !optionalSummary.ready) return;
        savingUnifiedRef.current = true;
        setSavingUnified(true);
        try {
            const optional = optionalControls.current;
            if (await mandatoryControls.current?.save()) {
                if (await optional?.save() === false) toast.error("Some selected courses could not be added. Review the draft and try again.");
            } else toast.error("Mandatory courses could not be added. Review the draft and try again.");
        } finally {
            savingUnifiedRef.current = false;
            setSavingUnified(false);
            setRetry(v => v + 1);
        }
    }
    const [activeTab, setActiveTab] = useState('preferences');
    const stepperAnchorRef = useRef(null);
    const [advanceAfterDraftCreation, setAdvanceAfterDraftCreation] = useState(false);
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
    const bachelorMode = Boolean(visibleSchedule.data?.courses?.some(c => c.selectionType === 'BACHELOR_PROJECT'));
    const currentBachelorOptions = String(bachelorOptions?.studentId) === String(studentId) && String(bachelorOptions?.selectedTermId ?? bachelorOptions?.termId ?? selectedTermId) === String(selectedTermId) ? bachelorOptions : null;
    const requestCourses = [...(currentBachelorOptions?.additionalOfferings ?? []).filter(c => c.mandatory), ...(optionalSummary.courses ?? [])];
    const uniqueRequestCourses = [...new Map(requestCourses.map(c => [String(c.courseId), c])).values()];
    function reviewBachelorRequest() {
        setBachelorRequest(uniqueRequestCourses.map(c => ({ offeringId: String(c._id ?? c.courseOfferingId), courseCode: c.courseCode, name: c.name, creditHours: c.creditHours, courseCategory: c.courseCategory, pricePerHourPiasters: c.costPerHour == null ? null : Math.round(c.costPerHour * 100) })));
    }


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
            setActiveTab(['mandatory', 'bachelor'].includes(tab) ? 'eligible' : tab);
            setResolvedOpeningStepKey(openingStepKey);
        }

        if (opensPreferences || !openingSchedule) {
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
        opensPreferences,
        selectedTermId,
        studentDetails.status,
        studentId,
        visibleSchedule.status,
        workflowStatus,
    ]);

    function handleSchedulingTabChange(tab) {
        openingStepRef.current = { key: openingStepKey, settled: true };
        setActiveTab(['mandatory', 'bachelor'].includes(tab) ? 'eligible' : tab);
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

const mandatoryCoursesLoading =
    visibleMandatory.status !== 'success';

const hasMissingMandatoryCourses = mandatoryCandidates.some(
    (course) =>
        !course.selected &&
        (course.offerings ?? []).length > 0
);

const stepNavigation = useSchedulingStepNavigation({
    activeTab,
    onTabChange: handleSchedulingTabChange,
    studentId,
    termId: selectedTermId,
    schedule: visibleSchedule.data,
    scheduleStatus: visibleSchedule.status,
    refreshKey: retry,
    pendingMandatoryRemoval: mandatoryCandidates.some(c => c.removalRequestPending),
    unavailableMandatoryCourseCodes: unavailableMandatoryCourses.map(
        (course) => course.courseCode
    ),
});
useEffect(() => {
    latestStepNavigation.current = stepNavigation;
});

const mandatoryTransitionScope =
    `${studentId}:${selectedTermId}`;

// Show the countdown after the add operation succeeds, without waiting for refresh.
useEffect(() => {
    if (!mandatoryTransitionRequest) return;
    if (mandatoryTransitionRequest.scope !== mandatoryTransitionScope ||
        activeTab !== 'mandatory') {
        setMandatoryTransitionRequest(null);
        return;
    }
    if (mandatoryTransitionRequest.advance ||
        mandatoryTransitionToastRef.current !== null) return;

    const request = mandatoryTransitionRequest;
    mandatoryTransitionToastRef.current = showStepTransitionToast({
        title: 'All mandatory courses added',
        nextStep: 'Bachelor Project',
        duration: 3000,
        onContinue: () => {
            mandatoryTransitionToastRef.current = null;
            setMandatoryTransitionRequest(previous =>
                previous === request ? { ...request, advance: true } : previous
            );
        },
        onCancel: () => {
            mandatoryTransitionToastRef.current = null;
            setMandatoryTransitionRequest(previous =>
                previous === request ? null : previous
            );
        },
    });
}, [mandatoryTransitionRequest, mandatoryTransitionScope, activeTab]);

// Preserve the existing refresh and validation gates before advancing.
useEffect(() => {
    if (!mandatoryTransitionRequest?.advance ||
        mandatoryTransitionRequest.scope !== mandatoryTransitionScope ||
        activeTab !== 'mandatory') return;

    if (visibleMandatory.status === 'error' ||
        visibleSchedule.status === 'error') {
        setMandatoryTransitionRequest(null);
        return;
    }
    if (visibleMandatory.status !== 'success' ||
        visibleSchedule.status !== 'success') return;

    if (visibleSchedule.data?.state !== 'DRAFT' ||
        hasMissingMandatoryCourses) {
        setMandatoryTransitionRequest(null);
        return;
    }

    setMandatoryTransitionRequest(null);
    latestStepNavigation.current?.goNext();
}, [
    mandatoryTransitionRequest,
    mandatoryTransitionScope,
    activeTab,
    visibleMandatory.status,
    visibleSchedule.status,
    visibleSchedule.data,
    hasMissingMandatoryCourses,
]);

useEffect(() => {
    return () => {
        const toastId = mandatoryTransitionToastRef.current;
        if (toastId !== null) {
            mandatoryTransitionToastRef.current = null;
            toast.dismiss(toastId);
        }
    };
}, [mandatoryTransitionScope, activeTab]);
    // Advance only after the existing refresh confirms the new draft.
    // The original Next handler continues to enforce all step rules.
    useEffect(() => {
        if (!advanceAfterDraftCreation || activeTab !== 'preferences') return;
        if (visibleSchedule.status !== 'success' || visibleSchedule.data?.state !== 'DRAFT') return;
        setAdvanceAfterDraftCreation(false);
        stepNavigation.goNext();
    }, [advanceAfterDraftCreation, activeTab, visibleSchedule.status, visibleSchedule.data]);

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

                       <AcademicTermSelect
                            id="staff-term"
                            terms={terms}
                            value={selectedTermId}
                            onChange={setTermId}
                            disabled={termsStatus !== 'success'}
                        />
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

            {/* STEP 1 — OVERVIEW: preferences are guidance, never a scheduling constraint */}
            {activeTab === 'preferences' && ['advisor', 'coordinator'].includes(actor) && (!opensPreferences || selectedTermId) && (
                (visibleSchedule.status === 'loading' || visiblePreferences.status === 'loading' || studentDetails.status === 'loading')
                    ? <SchedulingStepSkeleton step="preferences" />
                    : <SchedulingOverview
                        studentId={studentId}
                        studentName={studentDisplayName}
                        studentNumber={studentDetails.data?.studentNumber}
                        inStudentWorkspace={inStudentWorkspace}
                        term={terms.find((term) => String(term._id) === selectedTermId)}
                        termId={selectedTermId}
                        schedule={visibleSchedule}
                        preferences={visiblePreferences}
                        onCreated={() => {
                            setAdvanceAfterDraftCreation(true);
                            setRetry((value) => value + 1);
                        }}
                    />
            )}

            {/* STEP 4 — COURSES */}
            {activeTab === 'eligible' && (visibleSchedule.status === 'loading' ? <SchedulingStepSkeleton step="eligible" /> : (
                <section
                    className="scheduling-courses"
                    aria-labelledby="scheduling-courses-title"
                >
                    <div className="unified-course-list mai-adaptive-courses">
                        <header className="unified-course-heading"><BookOpen aria-hidden="true" size={24} /><div><h3 id="scheduling-courses-title">Course Selection</h3><p>Review mandatory courses and select additional courses.</p></div></header>
                        <BachelorProjectAssignmentForm key={`${studentId}:${selectedTermId}:${retry}`} embedded unified studentId={studentId} initialTermId={selectedTermId} projectAssigned={Boolean(visibleSchedule.data?.courses?.some(course => course.selectionType === 'BACHELOR_PROJECT'))} onChanged={refreshUnified} onOptions={setBachelorOptions} sharedSelection={bachelorMode ? optionalSummary.courses ?? [] : []} />
                        <div className="scheduling-category-tabs">
                            <DirectoryTabs label="Course categories" selectedId={courseCategory} onSelect={setCourseCategory} views={[
                                { id: 'mandatory', label: 'Mandatory', count: visibleMandatory.status === 'success' ? mandatoryCandidates.length : null },
                                { id: 'optional', label: 'Non-mandatory', count: optionalSummary.ready ? optionalSummary.available : null },
                            ]} />
                        </div>
                        <div className="unified-course-scroll" role="region" aria-label="Course list">
                        <div className="scheduling-category-panel" hidden={courseCategory !== 'mandatory'}>
                        <MandatoryCourseCandidatesPage key={`${studentId}:${selectedTermId}`} embedded unified unifiedControls={mandatoryControls} onUnifiedSummary={setMandatorySummary} studentId={studentId} initialTermId={selectedTermId} onChanged={() => setRetry(value => value + 1)} />
                        </div>

                        <div className="scheduling-category-panel" hidden={courseCategory !== 'optional'}>
                            {(!optionalSummary.ready || optionalSummary.available > 0) && <div className="mc-guided-toolbar"><span>{optionalSummary.count} selected to add</span><div><button type="button" disabled={bachelorMode || savingUnified || !optionalSummary.ready || !optionalSummary.available} onClick={() => optionalControls.current?.selectAll()}>Select all</button><button type="button" disabled={savingUnified || !optionalSummary.count} onClick={() => optionalControls.current?.clear()}>Deselect all</button></div></div>}
                        <section
                            className="scheduling-courses__panel"
                            aria-label="Eligible courses"
                        >
                            {visibleSchedule.status === 'success' ? (
                                <EligibleCoursesPanel bachelorMode={bachelorMode} bachelorOptions={currentBachelorOptions} unified unifiedControls={optionalControls} onUnifiedSummary={setOptionalSummary} unifiedBusy={savingUnified}
                                    key={`${studentId}:${selectedTermId}:${retry}`}
                                    studentId={studentId}
                                    termId={selectedTermId}
                                    schedule={visibleSchedule.data}
                                    onRefresh={refreshUnified}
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
                                <DraftCoursesPanel unified hiddenCourseCodes={mandatoryCandidates.map(c => c.courseCode)}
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
                        </div>
                      {bachelorMode ? <div className="mai-bachelor-request"><div><strong>{uniqueRequestCourses.length} courses requiring review</strong><small>Extra Hours approval and payment required</small></div><Button type="button" disabled={!currentBachelorOptions?.allowance?.valid || !uniqueRequestCourses.length || savingUnified} onClick={reviewBachelorRequest}>Review request</Button></div> : ((!optionalSummary.ready || optionalSummary.available > 0 || mandatorySummary.count > 0 || savingUnified || mandatorySummary.busy) && <Button type="button" className="mc-guided-add" disabled={savingUnified || mandatorySummary.busy || !mandatorySummary.ready || !optionalSummary.ready || !(mandatorySummary.count + optionalSummary.count)} onClick={saveUnifiedCourses}>{savingUnified ? 'Adding courses…' : 'Add selected courses'}</Button>)}
                      {bachelorRequest && <ExtraHoursGuidedCreate open onOpenChange={open => { if (!open) setBachelorRequest(null); }} initialStudentId={studentId} initialTermId={selectedTermId} bachelorCourses={bachelorRequest} onBachelorSubmitted={() => { setBachelorRequest(null); optionalControls.current?.clear(); refreshUnified(); }} />}
                    </div>

                    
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
                                Step 3 of 4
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
        toast.success(
            'Advising schedule reopened successfully.',
            {
                description:
                    'The schedule is now a draft and hidden from the student until marked ready again.',
                duration: 5000,
            }
        );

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

            {/* BOTTOM BACK / NEXT NAVIGATION */}
           <SchedulingBottomNavigation
    navigation={stepNavigation}
    onSaveDraft={canSaveDraft ? handleSaveDraft : undefined}
    savingDraft={isSavingDraft}
    draftSaveFeedback={draftSave}
    schedule={visibleSchedule.data}
    scheduleStatus={visibleSchedule.status}
    mandatoryCoursesLoading={mandatoryCoursesLoading}
    hasMissingMandatoryCourses={hasMissingMandatoryCourses}
    pendingMandatoryRemoval={mandatoryCandidates.some(c => c.removalRequestPending)}
/>

        </main>
    );
}



