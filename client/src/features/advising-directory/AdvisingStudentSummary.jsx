import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

import {
    StudentDetails,
    StudentDetailsSkeleton,
} from '../student-management/StudentDetails.jsx';

import { displayStatus } from './presentation.js';
import { StudentBreadcrumbs } from './StudentBreadcrumbs.jsx';

import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { listAdvisingStudents } from '../../api/advisingStudents.js';
import { getAdvisingCreditHours } from '../../api/studentFeatures.js';
import { useAuth } from '../../context/useAuth.js';

// Format credit hours for display.
function formatHours(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return 'Unavailable';
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number} hours`
        : 'Unavailable';
}

// Use the same default academic-term selection
// logic as StaffStudentSchedulingPage.jsx.
function useSelectedAcademicTerm() {
    const { terms } = useAcademicTerms();

    const now = new Date();

    const activeTerm = (terms ?? []).find(
        (term) =>
            term.termStartDate &&
            term.termEndDate &&
            new Date(term.termStartDate) <= now &&
            now <= new Date(term.termEndDate)
    );

    return activeTerm
        ? String(activeTerm._id)
        : String(terms?.[0]?._id ?? '');
}

function AdvisingStudentDetails({
    student,
    role,
    selectedTermId,
    refreshKey,
}) {
    const {
        id,
        bachelorProjectEligibility,
        creditHourAllowance,
    } = student;
       const isAssignedToCurrentAdvisor =
        student.isAssignedToCurrentAdvisor === true;

    const [accountStatus, setAccountStatus] = useState(student.accountStatus);

    const [creditHours, setCreditHours] = useState({
        status: 'idle',
        remainingHours: null,
    });

    // Fetch remaining credit hours from the same API
    // used by SchedulingHeaderCreditHours.jsx.
    useEffect(() => {
        if (!id || !selectedTermId) {
            setCreditHours({
                status: 'unavailable',
                remainingHours: null,
            });

            return undefined;
        }

        const controller = new AbortController();

        setCreditHours({
            status: 'loading',
            remainingHours: null,
        });

        getAdvisingCreditHours(id, selectedTermId, {
            signal: controller.signal,
        })
            .then((data) => {
                if (controller.signal.aborted) return;

                const rawRemaining = data?.remainingHours;

                const remainingHours =
                    rawRemaining !== null &&
                    rawRemaining !== undefined &&
                    rawRemaining !== '' &&
                    Number.isFinite(Number(rawRemaining))
                        ? Number(rawRemaining)
                        : null;

                setCreditHours({
                    status: 'success',
                    remainingHours,
                });
            })
            .catch((error) => {
                if (controller.signal.aborted) return;

                console.error(
                    'Failed to fetch remaining credit hours:',
                    error
                );

                setCreditHours({
                    status: 'error',
                    remainingHours: null,
                });
            });

        return () => controller.abort();
    }, [id, selectedTermId, refreshKey]);

    const isProbation =
        creditHourAllowance?.probation === true;

    const remainingHoursValue =
        creditHours.status === 'loading' ||
        creditHours.status === 'idle'
            ? 'Loading...'
            : formatHours(creditHours.remainingHours);

    const advisingFields = [
        {
            label: 'Remaining credit hours',
            value: remainingHoursValue,
            note: isProbation
                ? '25% probation reduction · No increase allowed'
                : null,
        },
        {
            label: 'Bachelor-project eligibility',
            value: bachelorProjectEligibility?.eligible == null
                ? 'Cannot determine'
                : bachelorProjectEligibility.eligible
                    ? 'Eligible'
                    : 'Not eligible',
            note: bachelorProjectEligibility?.reason,
        },
        {
            label: 'Advising reason',
            value: displayStatus(student.advisingReason),
        },
    ];

    const path =
        `/${role}/students/${encodeURIComponent(id)}`;

    const actions = role === 'admin'
        ? [
            {
                label: 'Weekly Schedule',
                to: `${path}/schedule`,
                primary: true,
            },
        ]
        : [
            {
                label: 'View Academic Records',
                to: `${path}/academic-records`,
                primary: true,
            },
        ];

    if (
        role !== 'admin' &&
        (role !== 'advisor' || isAssignedToCurrentAdvisor)
    ) {
        actions.push({
            label: 'Create A Schedule',
            to: `${path}/scheduling-review`,
        });
    }

        if (role === 'advisor') {
        actions.push(
            {
                label: 'Weekly Schedule',
                to: `${path}/schedule`,
            },
            {
                label: 'Manage Graduation Plan',
                to: `${path}/graduation-plan`,
                state: { from: path },
            }
        );
    }
        
     else if (role === 'coordinator') {
        actions.push({
            label: 'View mandatory courses',
            to: `${path}/mandatory-courses`,
        });
    }

    if (role === 'coordinator' || role === 'admin') {
        actions.push({
            label: 'View Schedule History',
            to: `${path}/schedule-activity-history`,
        });
    }

    return (
        <StudentDetails
            student={{
                ...student,
                accountStatus,
                studentType: 'ADVISING',
            }}
            actions={actions.map((action) => ({ ...action, primary: true }))}
            advisingFields={advisingFields}
            canManageAccount={role === 'admin'}
            onAccountStatusUpdated={(updatedUser) => {
                if (updatedUser?.accountStatus) {
                    setAccountStatus(updatedUser.accountStatus);
                }
            }}
        />
    );
}

export function AdvisingStudentSummary({
    student,
    role = 'advisor',
    onBack,
    loading = false,
    error = false,
    onRetry,
}) {
    // Automatically retrieve the academic term.
    // No changes to parent components are required.
    const selectedTermId = useSelectedAcademicTerm();

    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const refresh = () => {
            setRefreshKey((previous) => previous + 1);

            if (typeof onRetry === 'function') {
                onRetry();
            }
        };

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                refresh();
            }
        };

        window.addEventListener('focus', refresh);

        document.addEventListener(
            'visibilitychange',
            handleVisibility
        );

        window.addEventListener(
            'advising-credit-hours-updated',
            refresh
        );

        return () => {
            window.removeEventListener('focus', refresh);

            document.removeEventListener(
                'visibilitychange',
                handleVisibility
            );

            window.removeEventListener(
                'advising-credit-hours-updated',
                refresh
            );
        };
    }, [onRetry]);

    return (
        <section
            className="space-y-6"
            aria-label="Advising-student details"
        >
            {onBack && (
                <StudentBreadcrumbs
                    onDirectoryClick={onBack}
                    studentName={student?.fullName}
                />
            )}

            {loading ? (
                <StudentDetailsSkeleton />
            ) : error ? (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3"
                >
                    <p className="text-sm font-medium text-destructive">
                        Unable to load student advising details.
                    </p>

                    {onRetry && (
                        <Button
                            type="button"
                            size="sm"
                            onClick={onRetry}
                        >
                            Try again
                        </Button>
                    )}
                </div>
            ) : !student ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    Student details are not available.
                </div>
            ) : (
                <AdvisingStudentDetails
                    key={`${student.id}:${selectedTermId}`}
                    student={student}
                    role={role}
                    selectedTermId={selectedTermId}
                    refreshKey={refreshKey}
                />
            )}
        </section>
    );
}