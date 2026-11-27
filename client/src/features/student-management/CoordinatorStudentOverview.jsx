import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { CalendarDays, GraduationCap, UserRound, BookOpen, UserRoundCog, ChevronRight, Layers, ShieldCheck, Clock, CircleAlert, Award } from 'lucide-react';
import AdvisorAssignmentDialog from '@/components/shared/AdvisorAssignmentDialog.jsx';
import { getStudentDirectoryOptions } from '@/api/students.js';
import { notifyStudentWorkflowUpdated } from '@/api/studentWorkflowUpdates.js';
import {
    countWithNoun, displayBlockingStep, displayStatus, displayUpdatedAt, displayValue,
} from '../advising-directory/presentation.js';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import { WorkspaceStatus } from './advisingWorkspacePresentation.jsx';
import { selectActiveAcademicTerm } from '../student-scheduling/selectActiveAcademicTerm.js';

function ProfileField({ icon: Icon, label, value, note, status, children }) {
    const details = <><dt>{label}</dt><dd>{status ? <WorkspaceStatus value={status} label={value} /> : displayValue(value)}</dd>
        {note && <dd className="coordinator-profile-field-note">{note}</dd>}</>;
    return <div className="coordinator-profile-field">
        <Icon size={21} aria-hidden="true" />
        {children ? <div className="coordinator-profile-field-with-action"><div>{details}</div>{children}</div> : <div>{details}</div>}
    </div>;
}

export default function CoordinatorStudentOverview({ isAdmin = false } = {}) {
    const { student, toTab, returnState } = useOutletContext();
    const { terms } = useAcademicTerms();
    const [advisors, setAdvisors] = useState([]);
    const [isAssignOpen, setIsAssignOpen] = useState(false);
    const advising = student.studentType === 'ADVISING';
    useEffect(() => {
        if (!advising || isAdmin) return;
        getStudentDirectoryOptions().then(res => setAdvisors(res?.data?.advisors || [])).catch(() => {});
    }, [advising, isAdmin]);
    const activeTerm = selectActiveAcademicTerm(terms);
    const assignmentQuery = new URLSearchParams(Object.entries({
        major: student.major, semester: student.currentSemester, search: student.studentNumber, termId: activeTerm?._id,
    }).filter(([, value]) => value != null));
    const eligibility = student.bachelorProjectEligibility;
    const allowance = student.creditHourAllowance?.allowedHours;
    const hasAdvisor = Boolean(student.assignedAdvisor?.fullName || student.assignedAdvisor?.gucEmail);
    const actions = isAdmin ? [
        { label: 'Schedule', icon: CalendarDays, to: toTab('schedule') },
    ] : [
        { label: 'Academic Records', icon: BookOpen, to: toTab('academic-records') },
        { label: 'Schedule', icon: CalendarDays, to: toTab('schedule') },
        ...(advising ? [
            { label: 'Graduation Plan', icon: GraduationCap, to: toTab('graduation-plan') },
        ] : [{ label: 'Manage group assignment', icon: UserRound, to: `/coordinator/student-group-assignment?${assignmentQuery}` }]),
    ];
    return <div className="coordinator-profile-landing-body">
        <div className="coordinator-profile-field-grid coordinator-profile-independent-columns">
            <dl className="coordinator-profile-field-column">
                <ProfileField icon={Layers} label="Major" value={student.major} />
                <ProfileField icon={Award} label="Academic standing" value={displayStatus(student.academicStanding)} status={student.academicStanding} />
                <ProfileField icon={Layers} label="Workflow status" value={displayStatus(student.workflowStatus)} />
                <ProfileField icon={GraduationCap} label="Cumulative GPA" value={student.gpa} />
                {advising && <ProfileField icon={Clock} label="Calculated credit-hour allowance" value={allowance == null ? null : countWithNoun(allowance, 'hour')} />}
            </dl>
            <dl className="coordinator-profile-field-column">
                <ProfileField icon={CalendarDays} label="Current semester" value={student.currentSemester} />
                <ProfileField icon={ShieldCheck} label="Account status" value={displayStatus(student.accountStatus)} status={student.accountStatus} />
                <ProfileField icon={CircleAlert} label="Blocking step" value={displayBlockingStep(student.blockingStep)} />
                <ProfileField icon={Layers} label="Completed hours" value={student.completedHours} />
                {advising && <ProfileField icon={GraduationCap} label="Bachelor project eligibility" value={eligibility?.eligible == null ? null : eligibility.eligible ? 'Eligible' : 'Ineligible'} status={eligibility?.eligible == null ? null : eligibility.eligible ? 'ELIGIBLE' : 'INELIGIBLE'} />}
            </dl>
            <dl className="coordinator-profile-field-column">
                {advising ? <ProfileField icon={UserRound} label="Assigned advisor" value={student.assignedAdvisor?.fullName ?? 'Not assigned'} note={student.assignedAdvisor?.gucEmail}>
                    {!isAdmin && <button type="button" className="coordinator-profile-inline-action" onClick={() => setIsAssignOpen(true)}><UserRoundCog size={15} aria-hidden="true" />{hasAdvisor ? 'Reassign Advisor' : 'Assign Advisor'}</button>}
                </ProfileField> : <ProfileField icon={GraduationCap} label="Faculty" value={student.faculty} />}
                <ProfileField icon={Clock} label="Last updated (Cairo time)" value={displayUpdatedAt(student.workflowLastUpdatedAt)} />
                <ProfileField icon={ShieldCheck} label="Enrollment status" value={displayStatus(student.enrollmentStatus)} status={student.enrollmentStatus} />
                {advising && <ProfileField icon={CircleAlert} label="Advising reason" value={displayStatus(student.advisingReason)} />}
            </dl>
        </div>
        {!advising && activeTerm && <p className="coordinator-profile-term">Academic term: {displayStatus(activeTerm.season)} {activeTerm.academicYear}</p>}
        <nav className="coordinator-profile-actions" aria-label="Student actions">
            {actions.map(({ label, icon: Icon, to }) => <Link key={label} to={to} state={returnState} className="coordinator-profile-action"><Icon size={24} aria-hidden="true" /><span>{label}</span><ChevronRight size={18} aria-hidden="true" /></Link>)}
        </nav>
        {advising && !isAdmin && <AdvisorAssignmentDialog open={isAssignOpen} student={student} mode={hasAdvisor ? 'reassign' : 'assign'} advisors={advisors} onClose={() => setIsAssignOpen(false)} onSuccess={() => notifyStudentWorkflowUpdated()} />}
    </div>;
}
