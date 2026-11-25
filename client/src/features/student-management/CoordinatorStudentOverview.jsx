import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { CalendarDays, Check, GraduationCap, RefreshCw, Target, UserPlus, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import AdvisorAssignmentDialog from '@/components/shared/AdvisorAssignmentDialog.jsx';
import { getStudentDirectoryOptions } from '@/api/students.js';
import { notifyStudentWorkflowUpdated } from '@/api/studentWorkflowUpdates.js';
import {
    countWithNoun, displayBlockingStep, displayStatus, displayUpdatedAt, displayValue,
} from '../advising-directory/presentation.js';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { WorkspaceStatus } from './advisingWorkspacePresentation.jsx';
import { selectActiveAcademicTerm } from '../student-scheduling/selectActiveAcademicTerm.js';

function Field({ label, value, note, className, status }) {
    return <div className={className}>
        <dt>{label}</dt>
        <dd>{status ? <WorkspaceStatus value={status} label={value} /> : displayValue(value)}</dd>
        {note && <dd className="student-overview-note">{note}</dd>}
    </div>;
}

function OverviewSectionHeading({ icon: Icon, children }) {
    return <h2 className="student-overview-section-title">
        <Icon size={21} aria-hidden="true" />
        {children}
    </h2>;
}

const reviewStatuses = new Set([
    'ready_for_student_review', 'change_request_pending', 'pending_approval',
    'awaiting_payment_choice', 'deferred_to_next_installment', 'ready_to_process',
]);

function ScheduleProgress({ student, advising, activeTerm }) {
    const status = student.workflowStatus;
    const stage = status === 'processed' ? 2 : reviewStatuses.has(status) ? 1 : 0;
    const steps = ['Draft', 'Student review', 'Processed'];
    const blockingStep = displayBlockingStep(student.blockingStep);

    return <section className="student-overview-card student-overview-schedule-card">
        <header className="student-overview-progress-header">
            <OverviewSectionHeading icon={CalendarDays}>Schedule progress</OverviewSectionHeading>
            {activeTerm && <span className="student-overview-progress-term">
                {displayStatus(activeTerm.season)} {activeTerm.academicYear}
            </span>}
        </header>
        {advising && <ol className="student-overview-progress">
            {steps.map((label, index) => {
                const complete = index < stage || (status === 'processed' && index === stage);
                const current = index === stage && status !== 'processed' && status !== 'not_started';
                return <li key={label} data-state={complete ? 'complete' : current ? 'current' : 'upcoming'}
                    aria-current={current ? 'step' : undefined}>
                    <span aria-hidden="true">{complete ? <Check size={16} /> : index + 1}</span>
                    <strong>{label}</strong>
                    <small>{complete ? 'Complete' : current ? 'Current' : 'Upcoming'}</small>
                </li>;
            })}
        </ol>}
        {advising && <div className="student-overview-next-action">
            <span className="student-overview-next-action-icon" aria-hidden="true">
                <Target size={27} />
            </span>
            <div className="student-overview-next-action-copy">
                <h3>Next action</h3>
                <p>{blockingStep === '—' ? 'Not specified' : blockingStep}</p>
            </div>
        </div>}
        <dl className={`student-overview-fields${advising ? ' student-overview-workflow-meta' : ''}`}>
            {!advising && <Field label="Workflow status" value={displayStatus(status)} />}
            <Field label="Blocking step" value={blockingStep} />
            <Field label="Last updated (Cairo time)" value={displayUpdatedAt(student.workflowLastUpdatedAt)} />
        </dl>
    </section>;
}

function NormalStudentOverview({ student, activeTerm, assignmentQuery, isAdmin }) {
    return <div className="student-overview-grid student-overview-grid--normal">
        <section className="student-overview-card student-overview-normal-card student-overview-normal-academic">
            <OverviewSectionHeading icon={GraduationCap}>Academic snapshot</OverviewSectionHeading>
            <dl className="student-overview-metrics">
                <Field label="Major" value={student.major} />
                <Field label="Semester" value={student.currentSemester} />
                <Field label="GPA" value={student.gpa} />
                <Field label="Completed hours" value={student.completedHours} />
            </dl>
            <dl className="student-overview-fields student-overview-normal-secondary">
                <Field label="Academic standing" value={displayStatus(student.academicStanding)} />
                <Field label="Faculty" value={student.faculty} />
            </dl>
        </section>
        <section className="student-overview-card student-overview-normal-card student-overview-normal-status">
            <header className="student-overview-progress-header">
                <OverviewSectionHeading icon={CalendarDays}>Student status &amp; scheduling</OverviewSectionHeading>
                {activeTerm && <span className="student-overview-progress-term">
                    {displayStatus(activeTerm.season)} {activeTerm.academicYear}
                </span>}
            </header>
            <dl className="student-overview-fields student-overview-normal-primary">
                <Field label="Workflow status" value={displayStatus(student.workflowStatus)} />
                <Field label="Blocking step" value={displayBlockingStep(student.blockingStep)} />
            </dl>
            <dl className="student-overview-fields student-overview-normal-secondary">
                <Field label="Enrollment status" value={displayStatus(student.enrollmentStatus)} />
                <Field label="Account status" value={displayStatus(student.accountStatus)} />
            </dl>
            <dl className="student-overview-fields student-overview-normal-updated">
                <Field label="Last updated (Cairo time)" value={displayUpdatedAt(student.workflowLastUpdatedAt)} />
            </dl>
            {!isAdmin && <div className="student-overview-normal-actions">
                <Button className="student-overview-manage-button" nativeButton={false}
                    render={<Link to={`/coordinator/student-group-assignment?${assignmentQuery}`} />}>
                    Manage group assignment
                </Button>
            </div>}
        </section>
    </div>;
}

export default function CoordinatorStudentOverview({ studentOverride, isAdmin = false } = {}) {
    const outletContext = useOutletContext();
    const student = studentOverride ?? outletContext?.student;
    const { terms } = useAcademicTerms();
    const [advisors, setAdvisors] = useState([]);
    const [isAssignOpen, setIsAssignOpen] = useState(false);

    useEffect(() => {
        if (isAdmin) return;
        getStudentDirectoryOptions()
            .then(res => setAdvisors(res?.data?.advisors || []))
            .catch(() => {});
    }, [isAdmin]);

    const activeTerm = selectActiveAcademicTerm(terms);
    const assignmentQuery = new URLSearchParams(Object.entries({
        major: student.major, semester: student.currentSemester, search: student.studentNumber, termId: activeTerm?._id,
    }).filter(([, value]) => value != null));
    const advising = student.studentType === 'ADVISING';
    const eligibility = student.bachelorProjectEligibility;
    const allowance = student.creditHourAllowance?.allowedHours;
    const hasAdvisor = Boolean(student.assignedAdvisor?.fullName || student.assignedAdvisor?.gucEmail);

    if (!advising) {
        return <div className="student-overview">
            <NormalStudentOverview student={student} activeTerm={activeTerm} assignmentQuery={assignmentQuery} isAdmin={isAdmin} />
        </div>;
    }

    return <div className="student-overview">
        <div className="student-overview-grid student-overview-grid--advising">
            <section className="student-overview-card student-overview-academic-card">
                <OverviewSectionHeading icon={GraduationCap}>Academic snapshot</OverviewSectionHeading>
                <dl className="student-overview-metrics">
                    <Field label="Major" value={student.major} />
                    <Field label="Semester" value={student.currentSemester} />
                    <Field label="GPA" value={student.gpa} />
                    <Field label="Completed hours" value={student.completedHours} />
                </dl>
                <dl className="student-overview-fields">
                    <Field label="Academic standing" value={displayStatus(student.academicStanding)} status={student.academicStanding} />
                    <Field label="Bachelor project"
                        value={eligibility?.eligible == null ? null : eligibility.eligible ? 'Eligible' : 'Ineligible'}
                        status={eligibility?.eligible == null ? null : eligibility.eligible ? 'ELIGIBLE' : 'INELIGIBLE'}
                        note={eligibility?.reason} />
                </dl>
            </section>
            <section className="student-overview-card student-overview-profile">
                <header className="student-overview-profile-header">
                    <OverviewSectionHeading icon={UserRound}>Advising profile</OverviewSectionHeading>
                    {!isAdmin && <button
                        type="button"
                        onClick={() => setIsAssignOpen(true)}
                        className={`student-overview-advisor-btn ${
                            hasAdvisor
                                ? 'student-overview-advisor-btn--reassign'
                                : 'student-overview-advisor-btn--assign'
                        }`}
                        aria-label={`${hasAdvisor ? 'Reassign' : 'Assign'} academic advisor`}
                    >
                        {hasAdvisor ? (
                            <>
                                <RefreshCw size={13} aria-hidden="true" />
                                <span>Reassign Advisor</span>
                            </>
                        ) : (
                            <>
                                <UserPlus size={13} aria-hidden="true" />
                                <span>Assign Advisor</span>
                            </>
                        )}
                    </button>}
                </header>
                <dl className="student-overview-fields student-overview-profile-primary">
                    <div className="student-overview-profile-advisor-col">
                        <dt>Assigned advisor</dt>
                        <dd>
                            {student.assignedAdvisor?.fullName ?? (
                                <span className="text-slate-400 italic">Not assigned</span>
                            )}
                        </dd>
                        {student.assignedAdvisor?.gucEmail && (
                            <dd className="student-overview-note">{student.assignedAdvisor.gucEmail}</dd>
                        )}
                    </div>
                    <Field
                        className="student-overview-profile-reason-col"
                        label="Advising reason"
                        value={displayStatus(student.advisingReason)}
                    />
                </dl>
                <dl className="student-overview-fields student-overview-profile-secondary">
                    <Field label="Calculated credit-hour allowance" value={allowance == null ? null : countWithNoun(allowance, 'hour')} />
                    <Field label="Enrollment status" value={displayStatus(student.enrollmentStatus)} status={student.enrollmentStatus} />
                    <Field label="Account status" value={displayStatus(student.accountStatus)} status={student.accountStatus} />
                </dl>
            </section>
            <ScheduleProgress student={student} advising={advising} activeTerm={activeTerm} />
        </div>
        {!isAdmin && <AdvisorAssignmentDialog
            open={isAssignOpen}
            student={student}
            mode={hasAdvisor ? 'reassign' : 'assign'}
            advisors={advisors}
            onClose={() => setIsAssignOpen(false)}
            onSuccess={() => {
                notifyStudentWorkflowUpdated();
            }}
        />}
    </div>;
}
