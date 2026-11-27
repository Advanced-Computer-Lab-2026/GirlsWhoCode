import { AdvisingErrorAlert } from '@/features/error-feedback/AdvisingErrorAlert';
import { useEffect, useState } from 'react';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    LoaderCircle,
    Lock,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { validateDraftSchedule } from '@/api/sprint2Scheduling';

export const WORKSPACE_STEPS = [
    {
        id: 'overview',
        label: 'Overview',
        description: 'Student information',
        tab: 'preferences',
    },
    {
        id: 'courses',
        label: 'Course selection',
        description: 'Required and eligible courses',
        tab: 'eligible',
    },
    {
        id: 'slots',
        label: 'Slots',
        description: 'Assign class slots',
        tab: 'slots',
    },
    {
        id: 'review',
        label: 'Review',
        description: 'Validate and finalize',
        tab: 'schedule',
    },
];

const TAB_TO_STEP = { preferences: 0, mandatory: 1, bachelor: 1, eligible: 1, 'credit-hours': 1, slots: 2, 'assign-slots': 2, schedule: 3 };

// Slot-specific validation issues.
// These are allowed while navigating toward the Slots step.
const SLOT_ISSUES = new Set([
    'MISSING_REQUIRED_SLOTS',
    'DUPLICATE_SLOT',
    'INVALID_SLOT',
    'CAPACITY_PROBLEM',
    'INVALID_SLOT_TIME',
    'MULTIPLE_GROUPS',
    'INCOMPLETE_GROUP',
    'TIMETABLE_CLASH',
]);

function getStepIndex(activeTab) {
    return TAB_TO_STEP[activeTab] ?? 0;
}

function getIssues(result) {
    return Array.isArray(result?.issues)
        ? result.issues
        : [];
}

function getStepError(
  index,
  result,
  schedule,
  unavailableMandatoryCourseCodes = []
) {
  if (index === 0) {
    return schedule?.state
      ? ''
      : 'Create or load an advising draft before continuing.';
  }

  const allIssues = getIssues(result);
  const issues = allIssues.filter((item) => {
    const courseCode = item.courseCode ?? item.course ?? item.codeValue;

    return (
      item.code !== 'MISSING_MANDATORY_COURSE' ||
      !unavailableMandatoryCourseCodes.includes(courseCode)
    );
  });

  if (index === 1) {
    return issues.some((item) => item.code === 'MISSING_MANDATORY_COURSE')
      ? 'Some mandatory courses are still missing from the draft.'
      : '';
  }

  if (index === 3) {
    return issues.some((item) => !SLOT_ISSUES.has(item.code))
      ? 'Resolve the course, prerequisite, or credit-hour issues before continuing.'
      : '';
  }

  if (index === 4) {
    return issues.length === 0 && (result?.valid === true || allIssues.length > 0)
      ? ''
      : 'The schedule still has validation issues. Resolve them before continuing to Review.';
  }

  return '';
}

export function getDraftOpeningTab(
    validation,
    schedule,
    unavailableMandatoryCourseCodes
) {
    if (getStepError(1, validation, schedule, unavailableMandatoryCourseCodes)) {
        return 'eligible';
    }

    if (getStepError(3, validation, schedule)) {
        return 'eligible';
    }

    if (getStepError(4, validation, schedule)) {
        return 'slots';
    }

    return 'schedule';
}

export function useSchedulingStepNavigation({
    activeTab,
    onTabChange,
    studentId,
    termId,
    schedule,
    scheduleStatus,
    refreshKey,
    unavailableMandatoryCourseCodes = [],
    pendingMandatoryRemoval = false,
}) {
    const currentIndex = getStepIndex(activeTab);
    const [slotGate, setSlotGate] = useState({ key: '', status: 'loading' });
    const slotGateKey = JSON.stringify([studentId, termId, refreshKey, schedule?.updatedAt, schedule?.version]);
    useEffect(() => {
        if (currentIndex !== 2 || scheduleStatus !== 'success' || schedule?.state !== 'DRAFT') return;
        const controller = new AbortController();
        setSlotGate({ key: slotGateKey, status: 'loading' });
        validateDraftSchedule(studentId, termId, { signal: controller.signal }).then(response => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(response.data?.issues)) throw new Error('Invalid validation response');
            setSlotGate({ key: slotGateKey, status: 'success', missing: response.data.issues.some(issue => issue.code === 'MISSING_REQUIRED_SLOTS' || issue.code === 'INCOMPLETE_GROUP') });
        }).catch(() => { if (!controller.signal.aborted) setSlotGate({ key: slotGateKey, status: 'error' }); });
        return () => controller.abort();
    }, [currentIndex, scheduleStatus, schedule?.state, slotGateKey, studentId, termId]);

    const isProcessed = schedule?.state === 'PROCESSED';
    const isReadOnly = scheduleStatus === 'success' && schedule?.scheduleType === 'ADVISING' && ['READY_FOR_STUDENT_REVIEW', 'PROCESSED'].includes(schedule.state);

    const [state, setState] = useState({
        key: '',
        completedThrough: -1,
        checking: false,
        error: '',
    });

    const navigationKey = [
        studentId,
        termId,
        refreshKey,
        schedule?.version,
        schedule?.updatedAt,
        schedule?.state,
    ].join(':');

    const currentState =
        state.key === navigationKey
            ? state
            : {
                key: navigationKey,
                completedThrough: -1,
                checking: false,
                error: '',
            };

    function navigateTo(index) {
        if (!isReadOnly && (isProcessed || (pendingMandatoryRemoval && index > 1))) return;
        if (
            index < 0 ||
            index >= WORKSPACE_STEPS.length
        ) {
            return;
        }

        if (
            !isReadOnly && index > currentIndex &&
            index > currentState.completedThrough + 1
        ) {
            return;
        }

        onTabChange(WORKSPACE_STEPS[index].tab);
    }

    function goBack() {
        if (isProcessed && !isReadOnly) return;
        if (currentIndex > 0) {
            navigateTo(currentIndex - 1);
        }
    }

    async function goNext() {
        if (isReadOnly) {
            if (currentIndex < WORKSPACE_STEPS.length - 1) navigateTo(currentIndex + 1);
            return;
        }
        if (isProcessed || (pendingMandatoryRemoval && currentIndex === 1)) return;
        if (currentIndex >= WORKSPACE_STEPS.length - 1) {
            return;
        }

        if (currentState.checking) {
            return;
        }

        setState({
            ...currentState,
            key: navigationKey,
            checking: true,
            error: '',
        });

        try {
            if (
                scheduleStatus !== 'success' ||
                !schedule
            ) {
                throw new Error(
                    'The schedule must finish loading before you continue.'
                );
            }

            let result = null;

            if (
                currentIndex > 0 &&
                schedule.state === 'DRAFT'
            ) {
                const response = await validateDraftSchedule(
                    studentId,
                    termId
                );

                result = response.data;

                if (
                    !result ||
                    !Array.isArray(result.issues)
                ) {
                    throw new Error(
                        'The server did not return the expected validation results.'
                    );
                }
            } else if (currentIndex > 0) {
                throw new Error(
                    'Step completion cannot be verified for this schedule state.'
                );
            }

            const error = getStepError(
                [0, 1, 4][currentIndex],
                result,
                schedule,
                unavailableMandatoryCourseCodes
            );

            const courseError = currentIndex === 1 ? getStepError(3, result, schedule, unavailableMandatoryCourseCodes) : "";
            if (error || courseError) {
                throw new Error(error || courseError);
            }

            setState({
                key: navigationKey,
                completedThrough: Math.max(
                    currentState.completedThrough,
                    currentIndex
                ),
                checking: false,
                error: '',
            });

            onTabChange(
                WORKSPACE_STEPS[currentIndex + 1].tab
            );
        } catch (error) {
            setState({
                ...currentState,
                key: navigationKey,
                checking: false,
                error:
                    error?.message ||
                    'Unable to verify this step.',
            });
        }
    }

    return {
        slotGate: slotGate.key === slotGateKey ? slotGate : { status: 'loading' },
        currentIndex,
        isProcessed,
        isReadOnly,
        completedThrough: isReadOnly ? WORKSPACE_STEPS.length - 1 : currentState.completedThrough,
        checking: currentState.checking,
        error: currentState.error,
        navigateTo,
        goBack,
        goNext,
    };
}

export default function SchedulingWorkspaceNavigation({
    activeTab,
    navigation,
}) {
    const currentIndex = getStepIndex(activeTab);

    return (
        <section
            className="scheduling-stepper"
            aria-label="Scheduling workflow"
        >
            <nav aria-label="Scheduling steps">
                <ol className="scheduling-stepper__list">
                    {WORKSPACE_STEPS.map((step, index) => {
                        const isActive =
                            index === currentIndex;

                        const isCompleted =
                            index <= navigation.completedThrough &&
                            index < currentIndex;

                        const isLocked = navigation.isProcessed && !navigation.isReadOnly &&
                            index < WORKSPACE_STEPS.length - 1;
                        const isAccessible = !isLocked && (
                            index <= currentIndex ||
                            index <= navigation.completedThrough + 1
                        );

                        return (
                            <li
                                key={step.id}
                                className="scheduling-stepper__item"
                            >
                                <button
                                    type="button"
                                    disabled={!isAccessible && !isLocked}
                                    aria-disabled={!isAccessible}
                                    
                                    onClick={() =>
                                        navigation.navigateTo(index)}
                                    className={[
                                        'scheduling-stepper__button',
                                        isLocked ? 'is-processed-locked' : '',
                                        isActive ? 'is-active' : '',
                                        isCompleted ? 'is-completed' : '',
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                    aria-current={
                                        isActive
                                            ? 'step'
                                            : undefined
                                    }
                                >
                                    <span className="scheduling-stepper__circle">
                                        {isLocked ? (
                                            <Lock size={16} />
                                        ) : isCompleted ? (
                                            <Check
                                                size={17}
                                                strokeWidth={2.5}
                                            />
                                        ) : (
                                            index + 1
                                        )}
                                    </span>

                                    <span className="scheduling-stepper__label">
                                        {step.label}
                                    </span>
                                    {isLocked && (<span className="processed-lock-tooltip" role="tooltip">
    <span className="processed-lock-tooltip__icon"><Lock size={16} /></span>
    <span className="processed-lock-tooltip__copy"><strong>Schedule locked</strong><span>Reopen the schedule to make changes.</span></span>
</span>)}
                                </button>

                                {index < WORKSPACE_STEPS.length - 1 && (
                                    <span
                                        aria-hidden="true"
                                        className={[
                                            'scheduling-stepper__connector',
                                            isCompleted
                                                ? 'is-completed'
                                                : '',
                                        ]
                                            .filter(Boolean)
                                            .join(' ')}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ol>
            </nav>


        </section>
    );
}

export function SchedulingBottomNavigation({
    navigation,
    onSaveDraft,
    savingDraft = false,
    saveDraftDisabled = false,
    draftSaveFeedback,
    schedule,
    scheduleStatus,
    mandatoryCoursesLoading = false,
    hasMissingMandatoryCourses = false,
    pendingMandatoryRemoval = false,
}) {
    const {
        currentIndex,
        checking,
        error,
    } = navigation;

    const isLastStep =
        currentIndex === WORKSPACE_STEPS.length - 1;
    // UI-only gate: do not change goNext or the existing server validation.
    const needsDraft = currentIndex === 0 &&
        scheduleStatus !== 'loading' &&
        !(scheduleStatus === 'success' && schedule);
    const draftGateMessage = scheduleStatus === 'error'
        ? 'The schedule could not be loaded. Retry loading before continuing.'
        : 'Create an open draft before continuing to Mandatory Courses.';
const needsMandatoryCourses =
    currentIndex === 1 &&
    (mandatoryCoursesLoading || hasMissingMandatoryCourses);

const needsAtLeastOneCourse =
    currentIndex === 1 &&
    scheduleStatus === 'success' &&
    schedule?.state === 'DRAFT' &&
    (schedule.courses ?? []).length === 0;

const needsSlots = currentIndex === 2 && schedule?.state === 'DRAFT' && (navigation.slotGate?.status === 'loading' || navigation.slotGate?.missing);
const nextBlocked = !navigation.isReadOnly && (needsSlots ||
    needsDraft || needsMandatoryCourses || needsAtLeastOneCourse || (currentIndex === 1 && pendingMandatoryRemoval));

const gateTitle = needsSlots ? (navigation.slotGate?.missing ? "Required slots missing" : "Checking slot assignments") : pendingMandatoryRemoval && currentIndex === 1 ? "Awaiting Coordinator decision" : needsMandatoryCourses
    ? mandatoryCoursesLoading
        ? 'Mandatory courses unavailable'
        : 'Mandatory courses required'
    : needsAtLeastOneCourse
        ? 'At least one course required'
    : scheduleStatus === 'error'
        ? 'Schedule unavailable'
        : 'Create a draft first';

const gateMessage = needsSlots ? (navigation.slotGate?.missing ? "Assign all required lecture, tutorial and lab groups before continuing." : "Wait until slot validation finishes.") : pendingMandatoryRemoval && currentIndex === 1 ? "A mandatory course removal request is pending." : needsMandatoryCourses
    ? mandatoryCoursesLoading
        ? 'Wait until mandatory courses are loaded, or retry if loading failed.'
        : 'Please select and add all mandatory courses before continuing.'
    : needsAtLeastOneCourse
        ? 'Add at least one course to the draft before proceeding.'
        : draftGateMessage;
    return (
        <section
            className="scheduling-bottom-navigation"
            aria-label="Step navigation"
        >
            {error && (
                <div
                    role="alert"
                    className="scheduling-bottom-navigation__error"
                >
                    <Lock size={16} />
                    <span>{error}</span>
                </div>
            )}

            {draftSaveFeedback?.status === 'error' && (
                <AdvisingErrorAlert title="Couldn’t confirm draft save" message={draftSaveFeedback.message} />
            )}

            <div className="scheduling-bottom-navigation__actions">
                <span className={(navigation.isProcessed && !navigation.isReadOnly) ? 'scheduling-processed-back' : undefined}
                    
                    tabIndex={(navigation.isProcessed && !navigation.isReadOnly) ? 0 : undefined}>
                <Button
                    type="button"
                    variant="outline"
                    onClick={navigation.goBack}
                    disabled={
                        (navigation.isProcessed && !navigation.isReadOnly) ||
                        currentIndex === 0 ||
                        checking
                    }
                >
                    <ArrowLeft className="size-4" />
                    Back
                </Button>
                {navigation.isProcessed && !navigation.isReadOnly && (<span className="processed-lock-tooltip" role="tooltip">
    <span className="processed-lock-tooltip__icon"><Lock size={16} /></span>
    <span className="processed-lock-tooltip__copy"><strong>Schedule locked</strong><span>Reopen the schedule to make changes.</span></span>
</span>)}
                </span>

                <span className="scheduling-bottom-navigation__progress">
                    Step {currentIndex + 1} of{' '}
                    {WORKSPACE_STEPS.length}
                </span>

                <div className="flex flex-wrap items-center justify-end gap-2">
    {onSaveDraft && (
        <Button
            type="button"
            variant="outline"
            onClick={onSaveDraft}
            disabled={checking || savingDraft || saveDraftDisabled || scheduleStatus !== 'success'}
        >
            {draftSaveFeedback?.status === 'success'
                ? 'Draft saved'
                : savingDraft
                    ? 'Saving…'
                    : 'Save Draft'}
        </Button>
    )}

   {!isLastStep && (
    <span
        className="scheduling-next-gate"
        tabIndex={nextBlocked ? 0 : undefined}
        aria-label={
            nextBlocked
                ? `Next unavailable. ${gateMessage}`
                : undefined
        }
    >
        <Button
            type="button"
            onClick={navigation.goNext}
            disabled={
                checking ||
                savingDraft ||
                nextBlocked
            }
        >
            {checking ? (
                <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Checking…
                </>
            ) : (
                <>
                    Next
                    <ArrowRight className="size-4" />
                </>
            )}
        </Button>

        {nextBlocked && (
            <span
                className="scheduling-next-gate__tooltip"
                role="tooltip"
            >
                <span
                    className="scheduling-next-gate__icon"
                    aria-hidden="true"
                >
                    <Lock size={16} />
                </span>

                <span className="scheduling-next-gate__copy">
                    <strong>{gateTitle}</strong>
                    <span>{gateMessage}</span>
                </span>
            </span>
        )}
    </span>
)}
</div>
            </div>
        </section>
    );
}
