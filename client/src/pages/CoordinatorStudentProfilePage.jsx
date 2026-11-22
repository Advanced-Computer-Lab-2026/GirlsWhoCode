import { Suspense, useLayoutEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { getStudent, getStudentRequests } from '../api/students.js';
import { getAdvisingStudent, toDirectoryView } from '../api/advisingStudents.js';
import { getAdvisingCreditHours } from '../api/studentFeatures.js';
import { Button } from '../components/ui/button.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';
import { StudentDetailsSkeleton } from '../features/student-management/StudentDetails.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { displayStatus } from '../features/advising-directory/presentation.js';
import DirectoryTabs from '../components/advising/DirectoryTabs.jsx';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import CoordinatorStudentSchedule from '../features/student-management/CoordinatorStudentSchedule.jsx';
import CoordinatorStudentOverview from '../features/student-management/CoordinatorStudentOverview.jsx';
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

const loadRequests = (studentId, signal) => getStudentRequests(studentId, { signal });

export default function CoordinatorStudentProfilePage() {
    const { studentId } = useParams();
    const { pathname, search } = useLocation();
    const { returnTo, returnState } = useCoordinatorReturn(studentId);
    const revision = useStudentWorkflowRevision();
    const [attempt, setAttempt] = useState(0);
    const [requestAttempt, setRequestAttempt] = useState(0);
    const detail = useDirectoryResource(loadStudent, studentId ?? null, `${revision}:${attempt}`, { keepPreviousData: true });
    const student = detail.status === 'success' ? detail.value : null;
    const advising = student?.studentType === 'ADVISING';
    const path = `/coordinator/students/${encodeURIComponent(studentId)}`;
    const tabQuery = new URLSearchParams({ returnTo });
    const termId = new URLSearchParams(search).get('termId');
    if (termId) tabQuery.set('termId', termId);
    const activeTab = pathname.slice(path.length).split('/').filter(Boolean)[0] || 'overview';
    const requests = useDirectoryResource(loadRequests, activeTab === 'requests' ? studentId ?? null : null,
        `${revision}:${requestAttempt}`, { keepPreviousData: true });
    const visibleTab = activeTab === 'scheduling-review' ? 'schedule' : activeTab;
    const toTab = (id) => {
        if (id === 'mandatory-courses') {
            const query = new URLSearchParams(tabQuery);
            query.set('tab', id);
            return `${path}/academic-records?${query}`;
        }
        return `${path}${id === 'overview' ? '' : `/${id}`}?${tabQuery}`;
    };

    useLayoutEffect(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }, [studentId, activeTab]);

    const tabs = [
        { id: 'overview', label: 'Overview' },
        { id: 'academic-records', label: 'Academic records' },
        { id: 'schedule', label: advising ? 'Schedule' : 'Standard schedule' },
        { id: 'requests', label: 'Requests' },
        ...(advising ? [
            { id: 'graduation-plan', label: 'Graduation plan' },
            { id: 'schedule-activity-history', label: 'Schedule history' },
        ] : []),
    ].map(tab => ({ ...tab, to: toTab(tab.id), state: returnState }));
    const context = { student, requests, retryRequests: () => setRequestAttempt(value => value + 1), toTab, returnState };
    const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

    if (activeTab === 'mandatory-courses') {
        return <Navigate to={toTab('mandatory-courses')} state={returnState} replace />;
    }

    return <div className="coordinator-group-one coordinator-profile-workspace">
        {detail.status === 'loading' && <StudentDetailsSkeleton compact />}
        {detail.status === 'error' && <div className="coordinator-feedback" role="alert">
            <h1>Student profile could not be loaded</h1>
            <p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p>
            <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button>
        </div>}
        {student && <>
            <header className="student-workspace-header print:hidden">
                <div className="student-workspace-identity">
                    <Breadcrumbs items={[
                        { label: returnTo.startsWith('/coordinator/pending-work') ? 'Home' : 'Students', to: returnTo, state: returnState },
                        { label: student.studentNumber ?? 'Student details' },
                    ]} />
                    <div className="student-workspace-person">
                        <span className="student-workspace-avatar" aria-hidden="true">{initials}</span>
                        <div>
                            <h1>{student.fullName ?? 'Student details'}</h1>
                            <p>{[student.studentNumber, student.gucEmail].filter(Boolean).join(' · ')}</p>
                        </div>
                        <div className="student-workspace-status">
                            <ScheduleStatusBadge status={student.workflowStatus} />
                            <p>{displayStatus(student.studentType)} student</p>
                        </div>
                    </div>
                </div>
                <DirectoryTabs variant="workspace" views={tabs} selectedId={visibleTab} label="Student details sections" />
            </header>
            <section className="coordinator-profile-content" aria-label={tabs.find(tab => tab.id === visibleTab)?.label ?? 'Student records'}>
                <Suspense fallback={<PageLoadingFallback />}>
                    {visibleTab === 'schedule' && <CoordinatorStudentSchedule view={activeTab}
                        advising={advising} toTab={toTab} returnState={returnState} />}
                    <Outlet context={context} />
                </Suspense>
            </section>
        </>}
    </div>;
}

export function CoordinatorStudentOverviewRoute() {
    const { studentId } = useParams();
    const { student } = useOutletContext();
    return <CoordinatorStudentOverview draftHours={student.studentType === 'ADVISING' ? <DraftHours studentId={studentId} /> : null} />;
}
