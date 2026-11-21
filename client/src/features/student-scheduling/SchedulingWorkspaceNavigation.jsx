import { useState } from 'react';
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
        id: 'mandatory',
        label: 'Mandatory',
        description: 'Required courses',
        tab: 'mandatory',
    },
    {
        id: 'bachelor',
        label: 'Bachelor Project',
        description: 'Eligibility and extra hours',
        tab: 'bachelor',
    },
    {
        id: 'courses',
        label: 'Courses',
        description: 'Build the draft',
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

const TAB_TO_STEP = {
    preferences: 0,
    mandatory: 1,
    bachelor: 2,
    eligible: 3,
    'credit-hours': 3,
    slots: 4,
    'assign-slots': 4,
    schedule: 5,
};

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

function getStepError(index, result, schedule, unavailableMandatoryCourseCodes = []) {
    if (index === 0) {
        return schedule?.state
            ? ''
            : 'Create or load an advising draft before continuing.';
    }

    if (index === 1) {
        const missing = getIssues(result).filter(
            (item) =>
                item.code === 'MISSING_MANDATORY_COURSE' &&
                !unavailableMandatoryCourseCodes.includes(item.courseCode ?? item.course ?? item.codeValue)
        );

        return missing.length
            ? 'Some mandatory courses are still missing from the draft.'
            : '';
    }

    if (index === 2) {
        // Eligibility is informational; ineligible students can continue.
        return '';
    }

    if (index === 3) {
        const issues = getIssues(result).filter(
            (item) => !SLOT_ISSUES.has(item.code)
        );

        return issues.length
            ? 'Resolve the course, prerequisite, or credit-hour issues before continuing.'
            : '';
    }

    if (index === 4) {
        return result?.valid === true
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
        return 'mandatory';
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
}) {
    const currentIndex = getStepIndex(activeTab);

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
        if (
            index < 0 ||
            index >= WORKSPACE_STEPS.length
        ) {
            return;
        }

        if (
            index > currentIndex &&
            index > currentState.completedThrough + 1
        ) {
            return;
        }

        onTabChange(WORKSPACE_STEPS[index].tab);
    }

    function goBack() {
        if (currentIndex > 0) {
            navigateTo(currentIndex - 1);
        }
    }

    async function goNext() {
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
                currentIndex,
                result,
                schedule,
                unavailableMandatoryCourseCodes
            );

            if (error) {
                throw new Error(error);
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
        currentIndex,
        completedThrough: currentState.completedThrough,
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

                        const isAccessible =
                            index <= currentIndex ||
                            index <= navigation.completedThrough + 1;

                        return (
                            <li
                                key={step.id}
                                className="scheduling-stepper__item"
                            >
                                <button
                                    type="button"
                                    disabled={!isAccessible}
                                    onClick={() =>
                                        navigation.navigateTo(index)}
                                    className={[
                                        'scheduling-stepper__button',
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
                                        {isCompleted ? (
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

            <div className="scheduling-stepper__current">
                <span className="scheduling-stepper__eyebrow">
                    Step {currentIndex + 1} of{' '}
                    {WORKSPACE_STEPS.length}
                </span>

                <h2>
                    {WORKSPACE_STEPS[currentIndex].label}
                </h2>

                <p>
                    {WORKSPACE_STEPS[currentIndex].description}
                </p>
            </div>
        </section>
    );
}

export function SchedulingBottomNavigation({
    navigation,
    onSaveDraft,
    savingDraft = false,
    draftSaveFeedback,
}) {
    const {
        currentIndex,
        checking,
        error,
    } = navigation;

    const isLastStep =
        currentIndex === WORKSPACE_STEPS.length - 1;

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

            {draftSaveFeedback?.message && (
    <p
        role={draftSaveFeedback.status === 'error' ? 'alert' : 'status'}
        className={
            draftSaveFeedback.status === 'error'
                ? 'mb-3 text-sm text-destructive'
                : 'mb-3 text-sm font-medium text-foreground'
        }
    >
        {draftSaveFeedback.message}
    </p>
)}

            <div className="scheduling-bottom-navigation__actions">
                <Button
                    type="button"
                    variant="outline"
                    onClick={navigation.goBack}
                    disabled={
                        currentIndex === 0 ||
                        checking
                    }
                >
                    <ArrowLeft className="size-4" />
                    Back
                </Button>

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
            disabled={checking || savingDraft}
        >
            {draftSaveFeedback?.status === 'success'
                ? 'Draft saved'
                : savingDraft
                    ? 'Saving…'
                    : 'Save Draft'}
        </Button>
    )}

    {!isLastStep && (
        <Button
            type="button"
            onClick={navigation.goNext}
            disabled={checking || savingDraft}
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
    )}
</div>
            </div>
        </section>
    );
}