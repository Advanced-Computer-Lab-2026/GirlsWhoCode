import { Suspense, useLayoutEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/useAuth.js';
import { assignmentReceiptReturn } from '../features/student-group-assignment/receiptNavigation.js';
import { getStudent, getStudentRequests } from '../api/students.js';
import { getAdvisingStudent, toDirectoryView } from '../api/advisingStudents.js';
import { Button } from '../components/ui/button.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { displayStatus } from '../features/advising-directory/presentation.js';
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
    const { pathname, search, state } = useLocation();
    const { user } = useAuth();
    const returnToReceipt = assignmentReceiptReturn(user, studentId, state);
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

    const pageLabels = {
        'academic-records': 'Academic Records', schedule: 'Schedule',
        'scheduling-review': 'Schedule & preferences', 'graduation-plan': 'Graduation Plan',
        'schedule-activity-history': 'Schedule Activity History',
    };
    const overview = activeTab === 'overview';
    const context = { student, coordinatorAdvising: advising, coordinatorNormal: normal, requests, retryRequests: () => setRequestAttempt(value => value + 1), toTab, returnState };
    const initials = student?.fullName?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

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

    return <div className={`coordinator-group-one coordinator-profile-workspace coordinator-profile-redesign${advising ? ' coordinator-advising-details' : normal ? ' coordinator-normal-details' : ''}`}>
        {returnToReceipt && <div>
            <Button variant="outline" nativeButton={false} render={<Link to={returnToReceipt} replace />}>
                <ArrowLeft aria-hidden="true" /> Back to Assignment Results
            </Button>
        </div>}
        {detail.status === 'loading' && <section className="student-workspace-header coordinator-profile-identity-card coordinator-profile-new-skeleton" role="status" aria-busy="true">
            <span className="sr-only">Loading student details...</span>
            <div className="student-workspace-identity" aria-hidden="true">
                <span className="acl-skeleton-line coordinator-profile-skeleton-crumb" />
                <div className="student-workspace-person">
                    <span className="student-workspace-avatar acl-skeleton-line" />
                    <div className="coordinator-profile-skeleton-person">
                        <span className="acl-skeleton-line coordinator-profile-skeleton-name" />
                        <span className="acl-skeleton-line coordinator-profile-skeleton-email" />
                    </div>
                    <div className="student-workspace-status">
                        <span className="acl-skeleton-line coordinator-profile-skeleton-status" />
                        <span className="acl-skeleton-line coordinator-profile-skeleton-type" />
                    </div>
                </div>
            </div>
            {overview && <div className="coordinator-profile-landing-body" aria-hidden="true">
                <div className="coordinator-profile-field-grid coordinator-profile-independent-columns">
                    {[4, 4, 3].map((count, column) => <div key={column} className="coordinator-profile-field-column">
                        {Array.from({ length: count }, (_, field) => <div key={field} className="coordinator-profile-field coordinator-profile-skeleton-field">
                            <span className="acl-skeleton-line coordinator-profile-skeleton-icon" />
                            <div>
                                <span className="acl-skeleton-line coordinator-profile-skeleton-label" />
                                <span className="acl-skeleton-line coordinator-profile-skeleton-value" />
                            </div>
                        </div>)}
                    </div>)}
                </div>
                <span className="acl-skeleton-line coordinator-profile-skeleton-term" />
                <div className="coordinator-profile-actions">
                    {Array.from({ length: 3 }, (_, i) => <span key={i} className="acl-skeleton-line" />)}
                </div>
            </div>}
        </section>}
        {detail.status === 'error' && <div className="coordinator-feedback" role="alert">
            <h1>Student profile could not be loaded</h1>
            <p>{detail.error?.response?.data?.error?.message ?? detail.error?.message ?? 'Please try again.'}</p>
            <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry student profile</Button>
        </div>}
        {student && <>
            <div className="student-workspace-header coordinator-profile-identity-card print:hidden">
                <div className="student-workspace-identity">
                    <Breadcrumbs items={[
                        { label: returnTo.startsWith('/coordinator/pending-work') ? 'Home' : 'Students', to: returnTo, state: returnState },
                        { label: student.studentNumber ?? 'Student details', ...(!overview ? { to: toTab('overview'), state: returnState } : {}) },
                        ...(!overview ? [{ label: pageLabels[activeTab] ?? 'Student records' }] : []),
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
            {!overview && <section className="coordinator-profile-content" aria-label={pageLabels[activeTab] ?? 'Student records'}>
                <Suspense fallback={<PageLoadingFallback />}>
                    {visibleTab === 'schedule' && <CoordinatorStudentSchedule view={activeTab}
                        advising={advising} toTab={toTab} returnState={returnState} />}
                    <Outlet context={context} />
                </Suspense>
            </section>}
        </>}
    </div>;
}

export function CoordinatorStudentOverviewRoute() {
    return <CoordinatorStudentOverview />;
}
