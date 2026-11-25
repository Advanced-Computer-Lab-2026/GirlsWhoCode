import { Suspense, useLayoutEffect, useState } from 'react';
import { Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { getStudent } from '../api/students.js';
import { getAdvisingStudent, toDirectoryView } from '../api/advisingStudents.js';
import { Button } from '../components/ui/button.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';
import { StudentDetailsSkeleton } from '../features/student-management/StudentDetails.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { displayStatus } from '../features/advising-directory/presentation.js';
import DirectoryTabs from '../components/advising/DirectoryTabs.jsx';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import CoordinatorStudentOverview from '../features/student-management/CoordinatorStudentOverview.jsx';
import AccountStatusAction from '../features/student-management/AccountStatusAction.jsx';
import './coordinator-advising-details.css';

async function loadStudent(id, signal) {
  const general = (await getStudent(id, { signal })).data;
  if (general.studentType !== 'ADVISING') return general;
  const advising = toDirectoryView((await getAdvisingStudent(id, { signal })).data);
  return { ...general, ...advising, studentType: 'ADVISING', assignedAdvisor: general.assignedAdvisor ?? advising.assignedAdvisor };
}

export default function AdminStudentProfilePage() {
  const { studentId } = useParams();
  const { pathname, search } = useLocation();
  const revision = useStudentWorkflowRevision();
  const [attempt, setAttempt] = useState(0);
  const [accountOverride, setAccountOverride] = useState(null);
  const detail = useDirectoryResource(loadStudent, studentId ?? null, `${revision}:${attempt}`, { keepPreviousData: true });
  const loadedStudent = detail.status === 'success' ? detail.value : null;
  const student = loadedStudent && accountOverride?.id === studentId
    ? { ...loadedStudent, accountStatus: accountOverride.status }
    : loadedStudent;
  const advising = student?.studentType === 'ADVISING';
  const normal = student?.studentType === 'NORMAL';
  const path = `/admin/students/${encodeURIComponent(studentId)}`;
  const termId = new URLSearchParams(search).get('termId');
  const query = new URLSearchParams();
  if (termId) query.set('termId', termId);
  const suffix = query.toString() ? `?${query}` : '';
  const activeTab = pathname.slice(path.length).split('/').filter(Boolean)[0] || 'overview';
  const visibleTab = activeTab === 'schedule-activity-history' ? 'schedule' : activeTab;
  const toTab = id => `${path}${id === 'overview' ? '' : `/${id}`}${suffix}`;

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [studentId, activeTab]);

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'schedule', label: 'Schedule' },
  ].map(tab => ({ ...tab, to: toTab(tab.id) }));
  const navigation = <DirectoryTabs variant="workspace" views={tabs} selectedId={visibleTab} label="Student details sections" />;
  const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const context = {
    student, coordinatorAdvising: advising, coordinatorNormal: normal,
    toTab, returnState: null,
    onAccountUpdated: updated => setAccountOverride({ id: studentId, status: updated.accountStatus }),
  };

  return <div className={`coordinator-group-one coordinator-profile-workspace admin-student-profile${advising ? ' coordinator-advising-details' : normal ? ' coordinator-normal-details' : ''}`}>
    {detail.status === 'loading' && <StudentDetailsSkeleton compact />}
    {detail.status === 'error' && <div className="coordinator-feedback" role="alert">
      <h1>Student profile could not be loaded</h1>
      <p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p>
      <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button>
    </div>}
    {student && <>
      <header className={`student-workspace-header print:hidden${advising ? ' coordinator-advising-unified-header' : ''}`}>
        <div className="student-workspace-identity">
          <Breadcrumbs items={[
            { label: 'Students', to: '/admin/students' },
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
        <div className="coordinator-student-nav-row">{navigation}</div>
      </header>
      <section className="coordinator-profile-content" aria-label={tabs.find(tab => tab.id === visibleTab)?.label ?? 'Student records'}>
        <Suspense fallback={<PageLoadingFallback />}>
          {visibleTab === 'schedule' && <div className="workspace-records-heading student-schedule-navigation">
            <DirectoryTabs variant="workspace" selectedId="schedule" label="Student schedule sections"
              views={[{ id: 'schedule', label: advising ? 'Weekly schedule' : 'Standard schedule', to: toTab('schedule') }]} />
          </div>}
          <Outlet context={context} />
        </Suspense>
      </section>
    </>}
  </div>;
}

export function AdminStudentOverviewRoute() {
  const { student, onAccountUpdated } = useOutletContext();
  return <>
    <CoordinatorStudentOverview isAdmin />
    <section className="admin-student-account-card" aria-label="Account management">
      <h2>Account management</h2>
      <p>Activate or deactivate this student's account without deleting their academic or scheduling history.</p>
      <AccountStatusAction userId={student.userId} accountStatus={student.accountStatus}
        onUpdated={onAccountUpdated} />
    </section>
  </>;
}
