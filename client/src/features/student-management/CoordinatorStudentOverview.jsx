import { Link, useOutletContext } from 'react-router-dom';
import { CalendarDays, Check, GraduationCap, Target, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import {
    displayBlockingStep, displayStatus, displayUpdatedAt, displayValue,
} from '../advising-directory/presentation.js';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { selectActiveAcademicTerm } from '../student-scheduling/selectActiveAcademicTerm.js';

function Field({ label, value, note }) {
    return <div>
        <dt>{label}</dt>
        <dd>{displayValue(value)}</dd>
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

function NormalStudentOverview({ student, activeTerm, assignmentQuery }) {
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
            <div className="student-overview-normal-actions">
                <Button className="student-overview-manage-button" nativeButton={false}
                    render={<Link to={`/coordinator/student-group-assignment?${assignmentQuery}`} />}>
                    Manage group assignment
                </Button>
            </div>
        </section>
    </div>;
}

export default function CoordinatorStudentOverview() {
    const { student } = useOutletContext();
    const { terms } = useAcademicTerms();
    const activeTerm = selectActiveAcademicTerm(terms);
    const assignmentQuery = new URLSearchParams(Object.entries({
        major: student.major, semester: student.currentSemester, search: student.studentNumber, termId: activeTerm?._id,
    }).filter(([, value]) => value != null));
    const advising = student.studentType === 'ADVISING';
    const eligibility = student.bachelorProjectEligibility;
    const allowance = student.creditHourAllowance?.allowedHours;

    if (!advising) {
        return <div className="student-overview">
            <NormalStudentOverview student={student} activeTerm={activeTerm} assignmentQuery={assignmentQuery} />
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
                    <Field label="Academic standing" value={displayStatus(student.academicStanding)} />
                    <Field label="Bachelor project"
                        value={eligibility?.eligible == null ? null : eligibility.eligible ? 'Eligible' : 'Ineligible'}
                        note={eligibility?.reason} />
                </dl>
            </section>
            <section className="student-overview-card student-overview-profile">
                <OverviewSectionHeading icon={UserRound}>Advising profile</OverviewSectionHeading>
                <dl className="student-overview-fields student-overview-profile-primary">
                    <Field label="Assigned advisor" value={student.assignedAdvisor?.fullName ?? 'Not assigned'}
                        note={student.assignedAdvisor?.gucEmail} />
                    <Field label="Advising reason" value={displayStatus(student.advisingReason)} />
                </dl>
                <dl className="student-overview-fields student-overview-profile-secondary">
                    <Field label="Calculated credit-hour allowance" value={allowance == null ? null : `${allowance} hours`} />
                    <Field label="Enrollment status" value={displayStatus(student.enrollmentStatus)} />
                    <Field label="Account status" value={displayStatus(student.accountStatus)} />
                </dl>
            </section>
            <ScheduleProgress student={student} advising={advising} activeTerm={activeTerm} />
        </div>
    </div>;
}
