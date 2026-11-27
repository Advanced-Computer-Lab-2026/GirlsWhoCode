import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, GraduationCap, UserRound, BookOpen, ChevronRight, Layers, ShieldCheck, Clock, CircleAlert, Award, CalendarPlus } from 'lucide-react';
import ScheduleStatusBadge from '../../components/advising/ScheduleStatusBadge.jsx';
import StudentProfileSkeleton from '../student-management/StudentProfileSkeleton.jsx';
import { WorkspaceStatus } from '../student-management/advisingWorkspacePresentation.jsx';
import '../../pages/coordinator-advising-details.css';
import { Button } from '@/components/ui/button';

import {
    StudentDetails,
    StudentDetailsSkeleton,
} from '../student-management/StudentDetails.jsx';

import { displayStatus, displayBlockingStep, displayUpdatedAt, displayValue } from './presentation.js';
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

function AdvisorProfileField({ icon: Icon, label, value, note, status }) {
    return <div className="coordinator-profile-field">
        <Icon size={21} aria-hidden="true" />
        <div><dt>{label}</dt><dd>{status ? <WorkspaceStatus value={status} label={value} /> : displayValue(value)}</dd>
            {note && <dd className="coordinator-profile-field-note">{note}</dd>}
        </div>
    </div>;
}

function AdvisorProfile({ student, actions, advisingFields, accountStatus, onBack }) {
    const initials = student.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    const icons = { 'View Academic Records': BookOpen, 'Create A Schedule': CalendarPlus, 'Weekly Schedule': CalendarDays, 'Manage Graduation Plan': GraduationCap };
    return <div className="coordinator-group-one coordinator-profile-workspace coordinator-profile-redesign coordinator-advising-details">
        <div className="student-workspace-header coordinator-profile-identity-card">
            <div className="student-workspace-identity">
                {onBack && <StudentBreadcrumbs onDirectoryClick={onBack} studentName={student.fullName} />}
                <div className="student-workspace-person">
                    <span className="student-workspace-avatar" aria-hidden="true">{initials}</span>
                    <div><h1>{student.fullName ?? 'Student details'}</h1><p>{[student.studentNumber, student.gucEmail].filter(Boolean).join(' · ')}</p></div>
                    <div className="student-workspace-status"><ScheduleStatusBadge status={student.workflowStatus} /><p>{displayStatus('ADVISING')} student</p></div>
                </div>
            </div>
            <div className="coordinator-profile-landing-body">
                <div className="coordinator-profile-field-grid coordinator-profile-independent-columns">
                    <dl className="coordinator-profile-field-column">
                        <AdvisorProfileField icon={Layers} label="Major" value={student.major} />
                        <AdvisorProfileField icon={Award} label="Academic standing" value={displayStatus(student.academicStanding)} status={student.academicStanding} />
                        <AdvisorProfileField icon={Layers} label="Workflow status" value={displayStatus(student.workflowStatus)} />
                        <AdvisorProfileField icon={GraduationCap} label="GPA" value={student.gpa} />
                        <AdvisorProfileField icon={Clock} {...advisingFields[0]} />
                    </dl>
                    <dl className="coordinator-profile-field-column">
                        <AdvisorProfileField icon={CalendarDays} label="Current semester" value={student.currentSemester} />
                        <AdvisorProfileField icon={ShieldCheck} label="Account status" value={displayStatus(accountStatus)} status={accountStatus} />
                        <AdvisorProfileField icon={CircleAlert} label="Blocking step" value={displayBlockingStep(student.blockingStep)} />
                        <AdvisorProfileField icon={Layers} label="Completed hours" value={student.completedHours} />
                        <AdvisorProfileField icon={GraduationCap} {...advisingFields[1]} />
                    </dl>
                    <dl className="coordinator-profile-field-column">
                        <AdvisorProfileField icon={UserRound} label="Assigned advisor" value={student.assignedAdvisor?.fullName} />
                        <AdvisorProfileField icon={Clock} label="Last workflow update (Cairo time)" value={displayUpdatedAt(student.workflowLastUpdatedAt)} />
                        <AdvisorProfileField icon={ShieldCheck} label="Enrollment status" value={displayStatus(student.enrollmentStatus)} status={student.enrollmentStatus} />
                        <AdvisorProfileField icon={CircleAlert} {...advisingFields[2]} />
                        <AdvisorProfileField icon={GraduationCap} label="Faculty" value={student.faculty} />
                    </dl>
                </div>
                <nav className="coordinator-profile-actions" aria-label="Student actions">
                    {actions.map(({ label, to, state }) => { const Icon = icons[label] ?? BookOpen; return <Link key={label} to={to} state={state} className="coordinator-profile-action"><Icon size={24} aria-hidden="true" /><span>{label}</span><ChevronRight size={18} aria-hidden="true" /></Link>; })}
                </nav>
            </div>
        </div>
    </div>;
}

function AdvisingStudentDetails({
    student,
    role,
    selectedTermId,
    refreshKey,
    onBack,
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

    if (role === 'advisor') return <AdvisorProfile student={student} actions={actions} advisingFields={advisingFields} accountStatus={accountStatus} onBack={onBack} />;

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
            {onBack && (role !== 'advisor' || loading || error || !student) && (
                <StudentBreadcrumbs
                    onDirectoryClick={onBack}
                    studentName={student?.fullName}
                />
            )}

            {loading ? (
                role === 'advisor' ? <div className="coordinator-group-one coordinator-profile-workspace coordinator-profile-redesign coordinator-advising-details"><StudentProfileSkeleton actionCount={3} showTerm={false} /></div> : <StudentDetailsSkeleton />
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
                    onBack={onBack}
                    refreshKey={refreshKey}
                />
            )}
        </section>
    );
}