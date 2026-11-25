import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { getStudent, getStudentRequests } from '../api/students.js';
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
import CoordinatorStudentSchedule from '../features/student-management/CoordinatorStudentSchedule.jsx';
import CoordinatorStudentOverview from '../features/student-management/CoordinatorStudentOverview.jsx';
import './coordinator-advising-details.css';
import { useCoordinatorReturn } from '../features/student-management/useCoordinatorReturn.js';

async function loadStudent(id, signal) {
  const general = (await getStudent(id, { signal })).data;
  if (general.studentType !== 'ADVISING') return general;
  const advising = toDirectoryView((await getAdvisingStudent(id, { signal })).data);
  return { ...general, ...advising, studentType: 'ADVISING', assignedAdvisor: general.assignedAdvisor ?? advising.assignedAdvisor };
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
    const normal = student?.studentType === 'NORMAL';
    const path = `/coordinator/students/${encodeURIComponent(studentId)}`;
    const tabQuery = new URLSearchParams({ returnTo });
    const termId = new URLSearchParams(search).get('termId');
    if (termId) tabQuery.set('termId', termId);
    const activeTab = pathname.slice(path.length).split('/').filter(Boolean)[0] || 'overview';
    const requests = useDirectoryResource(loadRequests, activeTab === 'requests' ? studentId ?? null : null,
        `${revision}:${requestAttempt}`, { keepPreviousData: true });
    const visibleTab = ['scheduling-review', 'schedule-activity-history'].includes(activeTab) ? 'schedule' : activeTab;
    const toTab = (id) => {
        // Both student types now access Transcript inside Academic Records.
        if (id === 'transcript') {
            const query = new URLSearchParams(tabQuery);
            query.set('tab', 'transcript');
            return `${path}/academic-records?${query}`;
        }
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
        { id: 'schedule', label: 'Schedule' },
        ...(advising ? [
            { id: 'graduation-plan', label: 'Graduation plan' }
        ] : []),
    ].map(tab => ({
        ...tab,
        to: toTab(tab.id),
        state: returnState
    }));
    const context = { student, coordinatorAdvising: advising, coordinatorNormal: normal, requests, retryRequests: () => setRequestAttempt(value => value + 1), toTab, returnState };
    const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

    const identityRef = useRef(null);
    useLayoutEffect(() => {
        const identity = identityRef.current;
        if (!advising || !identity) return;
        const measure = () => identity.parentElement.style.setProperty('--advising-identity-height', `${identity.offsetHeight}px`);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(identity);
        return () => observer.disconnect();
    }, [advising, studentId]);

    if (activeTab === 'mandatory-courses') {
        return <Navigate to={toTab('mandatory-courses')} state={returnState} replace />;
    }

    // Preserve old /transcript bookmarks for BOTH Coordinator student types.
    // Only redirect once the student is loaded to avoid routing during the skeleton.
    if (student && activeTab === 'transcript') {
        const query = new URLSearchParams(search);
        query.set('tab', 'transcript');
        if (!query.has('returnTo')) query.set('returnTo', returnTo);
        return <Navigate to={`${path}/academic-records?${query}`} state={returnState} replace />;
    }

    const navigation = <DirectoryTabs variant="workspace" views={tabs} selectedId={visibleTab} label="Student details sections" />;

    return <div className={`coordinator-group-one coordinator-profile-workspace${advising ? ' coordinator-advising-details' : normal ? ' coordinator-normal-details' : ''}`}>
        {detail.status === 'loading' && <StudentDetailsSkeleton compact />}
        {detail.status === 'error' && <div className="coordinator-feedback" role="alert">
            <h1>Student profile could not be loaded</h1>
            <p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p>
            <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button>
        </div>}
        {student && <>
            <header className={`student-workspace-header print:hidden${advising ? ' coordinator-advising-unified-header' : ''}`}>
                <div className="student-workspace-identity" ref={identityRef}>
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
                <div className="coordinator-student-nav-row">{navigation}</div>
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
    return <CoordinatorStudentOverview />;
}
