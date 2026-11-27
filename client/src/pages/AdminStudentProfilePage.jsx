import { Suspense, useLayoutEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { getStudent } from '../api/students.js';
import { getAdvisingStudent, toDirectoryView } from '../api/advisingStudents.js';
import { Button } from '../components/ui/button.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';
import StudentProfileSkeleton from '../features/student-management/StudentProfileSkeleton.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { displayStatus } from '../features/advising-directory/presentation.js';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import CoordinatorStudentSchedule from '../features/student-management/CoordinatorStudentSchedule.jsx';
import CoordinatorStudentOverview from '../features/student-management/CoordinatorStudentOverview.jsx';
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
  const detail = useDirectoryResource(loadStudent, studentId ?? null, `${revision}:${attempt}`, { keepPreviousData: true });
  const student = detail.status === 'success' ? detail.value : null;
  const advising = student?.studentType === 'ADVISING';
  const normal = student?.studentType === 'NORMAL';
  const path = `/admin/students/${encodeURIComponent(studentId)}`;
  const termId = new URLSearchParams(search).get('termId');
  const query = new URLSearchParams();
  if (termId) query.set('termId', termId);
  const suffix = query.toString() ? `?${query}` : '';
  const activeTab = pathname.slice(path.length).split('/').filter(Boolean)[0] || 'overview';
  const toTab = id => `${path}${id === 'overview' ? '' : `/${id}`}${suffix}`;

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [studentId, activeTab]);

  const overview = activeTab === 'overview';
  const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const context = {
    student, coordinatorAdvising: advising, coordinatorNormal: normal,
    toTab, returnState: null,
  };

  if (student && normal && activeTab === 'schedule-activity-history') {
    return <Navigate to={toTab('schedule')} replace />;
  }

  return <div className={`coordinator-group-one coordinator-profile-workspace coordinator-profile-redesign admin-student-profile${advising ? ' coordinator-advising-details' : normal ? ' coordinator-normal-details' : ''}`}>
    {detail.status === 'loading' && <StudentProfileSkeleton overview={overview} actionCount={1} showTerm={false} />}
    {detail.status === 'error' && <div className="coordinator-feedback" role="alert">
      <h1>Student profile could not be loaded</h1>
      <p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p>
      <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button>
    </div>}
    {student && <>
      <div className="student-workspace-header coordinator-profile-identity-card print:hidden">
        <div className="student-workspace-identity">
          <Breadcrumbs items={[
            { label: 'Students', to: '/admin/students' },
            { label: student.studentNumber ?? 'Student details', ...(!overview ? { to: toTab('overview') } : {}) },
            ...(!overview ? [{ label: activeTab === 'schedule-activity-history' ? 'Schedule Activity History' : 'Schedule' }] : []),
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
        {overview && <Suspense fallback={<PageLoadingFallback />}><Outlet context={context} /></Suspense>}
      </div>
      {!overview && <section className="coordinator-profile-content" aria-label="Student schedule">
        <CoordinatorStudentSchedule view={activeTab} advising={advising} toTab={toTab} returnState={null} isAdmin />
        <Suspense fallback={<PageLoadingFallback />}><Outlet context={context} /></Suspense>
      </section>}
    </>}
  </div>;
}

export function AdminStudentOverviewRoute() {
  return <CoordinatorStudentOverview isAdmin />;
}
