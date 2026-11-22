import { Link, useOutletContext } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import {
    displayBlockingStep, displayStatus, displayUpdatedAt, displayValue,
} from '../advising-directory/presentation.js';
import StandardSchedulePreview from './StandardSchedulePreview.jsx';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { selectActiveAcademicTerm } from '../student-scheduling/selectActiveAcademicTerm.js';

function Field({ label, value, note }) {
    return <div>
        <dt>{label}</dt>
        <dd>{displayValue(value)}</dd>
        {note && <dd className="student-overview-note">{note}</dd>}
    </div>;
}

const reviewStatuses = new Set([
    'ready_for_student_review', 'change_request_pending', 'pending_approval',
    'awaiting_payment_choice', 'deferred_to_next_installment', 'ready_to_process',
]);

function ScheduleProgress({ student, advising }) {
    const status = student.workflowStatus;
    const stage = status === 'processed' ? 2 : reviewStatuses.has(status) ? 1 : 0;
    const steps = ['Draft', 'Student review', 'Processed'];

    return <section className="student-overview-card">
        <h2>Schedule progress</h2>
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
        <dl className="student-overview-fields">
            {!advising && <Field label="Workflow status" value={displayStatus(status)} />}
            <Field label="Blocking step" value={displayBlockingStep(student.blockingStep)} />
            <Field label="Last updated (Cairo time)" value={displayUpdatedAt(student.workflowLastUpdatedAt)} />
        </dl>
    </section>;
}

export default function CoordinatorStudentOverview({ draftHours }) {
    const { student, toTab, returnState } = useOutletContext();
    const { terms } = useAcademicTerms();
    const activeTerm = selectActiveAcademicTerm(terms);
    const assignmentQuery = new URLSearchParams(Object.entries({
        major: student.major, semester: student.currentSemester, search: student.studentNumber, termId: activeTerm?._id,
    }).filter(([, value]) => value != null));
    const advising = student.studentType === 'ADVISING';
    const eligibility = student.bachelorProjectEligibility;
    const allowance = student.creditHourAllowance?.allowedHours;

    return <div className="student-overview">
        <header className="student-workspace-heading">
            <h2>Student overview</h2>
            {activeTerm && <p className="student-overview-term">Academic term <strong>{displayStatus(activeTerm.season)} {activeTerm.academicYear}</strong></p>}
        </header>
        <div className="student-overview-grid">
            <ScheduleProgress student={student} advising={advising} />
            <section className="student-overview-card student-overview-profile">
                <h2>{advising ? 'Advising profile' : 'Student details'}</h2>
                <dl className="student-overview-fields">
                    {advising && <>
                        <Field label="Assigned advisor" value={student.assignedAdvisor?.fullName ?? 'Not assigned'}
                            note={student.assignedAdvisor?.gucEmail} />
                        <Field label="Advising reason" value={displayStatus(student.advisingReason)} />
                        <Field label="Calculated credit-hour allowance" value={allowance == null ? null : `${allowance} hours`} />
                    </>}
                    <Field label="Enrollment status" value={displayStatus(student.enrollmentStatus)} />
                    <Field label="Account status" value={displayStatus(student.accountStatus)} />
                </dl>
                <div className="student-overview-links">
                    <Button variant="outline" nativeButton={false} render={<Link to={toTab(advising ? 'scheduling-review' : 'schedule')} state={returnState} />}>
                        {advising ? 'Open schedule' : 'View standard schedule'}
                    </Button>
                    <Button variant="outline" nativeButton={false} render={<Link to={toTab('mandatory-courses')} state={returnState} />}>
                        View mandatory courses
                    </Button>
                    {!advising && <Button variant="outline" nativeButton={false} render={<Link to={`/coordinator/student-group-assignment?${assignmentQuery}`} />}>
                        Manage group assignment
                    </Button>}
                </div>
                {draftHours && <details>
                    <summary>Draft credit hours by term</summary>
                    {draftHours}
                </details>}
            </section>
            {!advising && <StandardSchedulePreview studentId={student.id}
                termId={activeTerm?._id ?? terms[0]?._id}
                toSchedule={toTab('schedule')} returnState={returnState} />}
            <section className="student-overview-card">
                <h2>Academic snapshot</h2>
                <dl className="student-overview-metrics">
                    <Field label="Major" value={student.major} />
                    <Field label="Semester" value={student.currentSemester} />
                    <Field label="GPA" value={student.gpa} />
                    <Field label="Completed hours" value={student.completedHours} />
                </dl>
                <dl className="student-overview-fields">
                    <Field label="Academic standing" value={displayStatus(student.academicStanding)} />
                    {advising && <Field label="Bachelor project"
                        value={eligibility?.eligible == null ? null : eligibility.eligible ? 'Eligible' : 'Ineligible'}
                        note={eligibility?.reason} />}
                </dl>
            </section>
        </div>
    </div>;
}
