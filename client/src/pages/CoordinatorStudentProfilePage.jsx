import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getStudent } from '../api/students.js';
import { getAdvisingStudent, toDirectoryView } from '../api/advisingStudents.js';
import { getAdvisingCreditHours } from '../api/studentFeatures.js';
import { Button } from '../components/ui/button.jsx';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { StudentDetails, StudentDetailsSkeleton } from '../features/student-management/StudentDetails.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { displayStatus, displayBlockingStep, displayUpdatedAt } from '../features/advising-directory/presentation.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useCoordinatorReturn } from '../features/student-management/useCoordinatorReturn.js';

async function loadStudent(id, signal) {
  const general = (await getStudent(id, { signal })).data;
  if (general.studentType !== 'ADVISING') return general;
  const advising = toDirectoryView((await getAdvisingStudent(id, { signal })).data);
  return { ...general, ...advising, studentType: 'ADVISING', assignedAdvisor: general.assignedAdvisor ?? advising.assignedAdvisor };
}

const loadDraftHours = (key, signal) => {
  const [id, term] = JSON.parse(key);
  return getAdvisingCreditHours(id, term, { signal });
};

function DraftHours({ studentId }) {
  const { terms, status, error, retry } = useAcademicTerms();
  const [chosenTerm, setChosenTerm] = useState('');
  const [attempt, setAttempt] = useState(0);
  const termId = chosenTerm || String(selectActiveAcademicTerm(terms)?._id ?? '');
  const draft = useDirectoryResource(loadDraftHours, termId ? JSON.stringify([studentId, termId]) : null, attempt);
  const noDraft = draft.status === 'error' && draft.error?.response?.status === 404;
  return <div className="coordinator-draft-hours">
    <label htmlFor="profile-draft-term">Remaining draft hours by academic term</label>
    {status === 'loading' ? <p role="status">Loading academic terms…</p> : status === 'error' ? <div role="alert"><p>{error}</p><Button variant="outline" size="sm" onClick={retry}>Retry academic terms</Button></div> : <>
      <select id="profile-draft-term" value={termId} onChange={event => setChosenTerm(event.target.value)}>
        <option value="">Select an academic term</option>
        {terms.map(term => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
      </select>
      {!terms.length && <p>No academic terms are available. The calculated allowance above still applies.</p>}
      {draft.status === 'loading' && <p role="status">Loading remaining draft hours…</p>}
      {noDraft && <p>No draft hours are available for this term. The calculated allowance is shown above.</p>}
      {draft.status === 'error' && !noDraft && <div role="alert"><p>Remaining draft hours could not be loaded. Your calculated allowance is unaffected.</p><Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>Retry draft hours</Button></div>}
      {draft.status === 'success' && <p role="status">{draft.value?.scheduleState === 'DRAFT' && draft.value?.remainingHours != null ? <><strong>{draft.value.remainingHours} hours</strong> remaining in this term’s draft.</> : 'No draft hours are available for this term.'}</p>}
    </>}
  </div>;
}

export default function CoordinatorStudentProfilePage() {
  const { studentId } = useParams();
  const { returnTo, returnState } = useCoordinatorReturn(studentId);
  const revision = useStudentWorkflowRevision();
  const [attempt, setAttempt] = useState(0);
  const detail = useDirectoryResource(loadStudent, studentId ?? null, `${revision}:${attempt}`);
  const student = detail.status === 'success' ? detail.value : null;
  const advising = student?.studentType === 'ADVISING';
  const path = `/coordinator/students/${encodeURIComponent(studentId)}`;
  const query = `?${new URLSearchParams({ returnTo })}`;
  const actions = [
    { label: 'View Schedule', to: `${path}/schedule${query}`, primary: true, state: returnState },
    { label: 'Academic Records', to: `${path}/academic-records${query}`, state: returnState },
  ];
  if (advising) actions.push(
    { label: 'Scheduling Review', to: `${path}/scheduling-review${query}`, state: returnState },
    { label: 'Mandatory Courses', to: `${path}/mandatory-courses${query}`, state: returnState },
    { label: 'Schedule History', to: `${path}/schedule-activity-history${query}`, state: returnState },
  );
  const allowance = student?.creditHourAllowance;
  const eligibility = student?.bachelorProjectEligibility;
  const sections = student ? [
    { title: 'Academic overview', kind: 'academic', fields: [
      { label: 'Faculty', value: student.faculty }, { label: 'Major', value: student.major },
      { label: 'Current semester', value: student.currentSemester }, { label: 'GPA', value: student.gpa },
      { label: 'Completed credit hours', value: student.completedHours },
      { label: 'Academic standing', value: displayStatus(student.academicStanding) },
      { label: 'Enrollment status', value: displayStatus(student.enrollmentStatus) },
      ...(advising || student.assignedAdvisor ? [{ label: 'Assigned Advisor', value: student.assignedAdvisor?.fullName ?? 'Not assigned', note: student.assignedAdvisor?.gucEmail }] : []),
    ] },
    ...(advising ? [{ title: 'Advising & eligibility', kind: 'advising', description: 'Academic rules and eligibility supplied by the system.', fields: [
      { label: 'Calculated credit-hour allowance', value: allowance?.allowedHours != null ? `${allowance.allowedHours} hours` : 'Not available', note: allowance?.probation ? '25% probation reduction applied. Credit-hour increases are not permitted.' : allowance?.increaseAllowed === false ? 'Credit-hour increases are not permitted.' : 'System-calculated allowance; separate from hours remaining in a draft.' },
      { label: 'Advising reason', value: displayStatus(student.advisingReason) },
      { label: 'Bachelor-project eligibility', value: eligibility?.eligible == null ? 'Cannot determine' : eligibility.eligible ? 'Eligible' : 'Not eligible', note: eligibility?.reason ?? 'Eligibility information is not available.' },
    ], content: <DraftHours studentId={studentId} /> }] : []),
    { title: 'Scheduling workflow', kind: 'workflow', description: 'Automatically updated as workflow actions are completed.', fields: [
      { label: 'Workflow status', value: student.workflowStatus ? <ScheduleStatusBadge status={student.workflowStatus} /> : 'Not available' },
      { label: 'Blocking step', value: displayBlockingStep(student.blockingStep) },
      { label: 'Last update · Cairo time', value: displayUpdatedAt(student.workflowLastUpdatedAt) },
      { label: 'Account status', value: displayStatus(student.accountStatus) },
    ] },
  ] : [];
  return <main className="coordinator-group-one coordinator-profile">
    <nav className="coordinator-journey-nav" aria-label="Profile navigation">
      <Link to={returnTo} state={returnState}>← {returnTo.startsWith('/coordinator/pending-work') ? 'Back to Pending Work' : 'Back to Student Directory'}</Link>
      {returnTo.startsWith('/coordinator/pending-work') && <Link to="/coordinator/students">Student Directory</Link>}
    </nav>
    {detail.status === 'loading' && <StudentDetailsSkeleton compact />}
    {detail.status === 'error' && <div className="coordinator-feedback" role="alert"><h1>Student profile could not be loaded</h1><p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p><Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button></div>}
    {student && <StudentDetails student={student} actions={actions} sections={sections} />}
  </main>;
}
