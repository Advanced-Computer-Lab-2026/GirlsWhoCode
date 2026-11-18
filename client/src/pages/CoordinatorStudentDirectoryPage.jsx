import { useEffect, useMemo, useRef, useState } from 'react';
import { getPendingWork } from '../api/pendingWork.js';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import CoordinatorWorkspaceNav from '../features/student-management/CoordinatorWorkspaceNav.jsx';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import { Button } from '../components/ui/button.jsx';
import { StudentDirectoryControls } from '../features/student-management/StudentDirectoryControls.jsx';
import { StudentDirectoryTable, studentDirectoryColumnLabels } from '../features/student-management/StudentDirectoryTable.jsx';
import { DirectoryResultsSkeleton } from '../features/advising-directory/DirectorySkeletons.jsx';
import { useStudentDirectory } from '../features/student-management/useStudentDirectory.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { directoryDefaults, directoryParams, readDirectoryCriteria, studentProfilePath } from '../features/student-management/coordinatorNavigation.js';
import { useCoordinatorReturn } from '../features/student-management/useCoordinatorReturn.js';

const filterLabels = {
  studentType: 'Student type', advisorId: 'Advisor', major: 'Major', currentSemester: 'Semester',
  academicStanding: 'Standing', workflowStatus: 'Workflow', blockingStep: 'Blocking step', accountStatus: 'Account',
};
const optionKeys = { studentType: 'studentTypes', advisorId: 'advisors', major: 'majors', currentSemester: 'semesters', academicStanding: 'academicStandings', workflowStatus: 'workflowStatuses', blockingStep: 'blockingSteps', accountStatus: 'accountStatuses' };

export default function CoordinatorStudentDirectoryPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const workflowRevision = useStudentWorkflowRevision();
  const [workloadCount, setWorkloadCount] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    // A one-row read keeps the payload small; grouped totals cover all matching
    // students, independent of pagination. Never use the student total here.
    getPendingWork({ requestType: 'any', pageSize: 1 }, { signal: controller.signal }).then(response => {
      const groups = response.groups?.byStudentType;
      if (!controller.signal.aborted && Array.isArray(groups) && groups.every(group => Number.isSafeInteger(group.pendingRequestCount) && group.pendingRequestCount >= 0)) {
        setWorkloadCount({ revision: workflowRevision, total: groups.reduce((sum, group) => sum + group.pendingRequestCount, 0) });
      }
    }).catch(() => { /* Navigation remains available if its optional count fails. */ });
    return () => controller.abort();
  }, [workflowRevision]);
  const legacyReturn = useCoordinatorReturn(params.get('studentId'));
  const criteria = useMemo(() => readDirectoryCriteria(params), [params]);
  const resource = useStudentDirectory({ active: !params.has('studentId'), workflowRevision, criteria });
  const { students, meta, status, error, options, optionsStatus, optionsError, retryStudents, retryOptions } = resource;
  const restored = useRef(false);
  const results = useRef(null);
  const returnTo = `/coordinator/students${directoryParams(criteria).size ? `?${directoryParams(criteria)}` : ''}`;

  useEffect(() => {
    if (restored.current || status !== 'success' || !location.state?.focusStudentId) return;
    restored.current = true;
    const link = results.current?.querySelector(`[data-profile-id="${CSS.escape(String(location.state.focusStudentId))}"]`);
    link?.focus({ preventScroll: true });
    window.scrollTo({ top: location.state.directoryScroll ?? 0, behavior: 'instant' });
  }, [status, location.state]);

  function updateCriterion(key, value) {
    setParams(current => directoryParams({ ...readDirectoryCriteria(current), [key]: value, page: key === 'page' ? value : 1 }), { replace: key === 'search' });
  }
  function resetFilters() { setParams(directoryParams(directoryDefaults)); }
  const applied = Object.entries(filterLabels).filter(([key]) => criteria[key]);
  const hasCriteria = Boolean(criteria.search || applied.length);
  const navigationState = id => ({ directoryScroll: window.scrollY, focusStudentId: id });

  // Keep legacy links from existing academic pages working, using the new stable profile URL.
  if (params.has('studentId')) return <Navigate replace to={studentProfilePath(params.get('studentId'), directoryParams(criteria).size ? returnTo : legacyReturn.returnTo)} />;

  return (
    <main className="coordinator-group-one coordinator-directory advisor-directory-page guc-redesigned-directory student-management-directory">
      <AdvisorPageHeader eyebrow="STUDENT RECORDS" title="Student Directory" description="Find the right student. Review their academic record and scheduling progress." />
      <CoordinatorWorkspaceNav current="directory" directoryTo={returnTo} pendingCount={workloadCount?.revision === workflowRevision ? workloadCount.total : undefined} />
      <StudentDirectoryControls criteria={criteria} options={options} optionsStatus={optionsStatus} updateCriterion={updateCriterion}
        updateCriteria={filters => setParams(current => directoryParams({ ...readDirectoryCriteria(current), ...filters, page: 1 }))}
        resetFilters={resetFilters} retryOptions={retryOptions} />
      <div className="coordinator-criteria" aria-label="Applied search and filters">
        <div>{!hasCriteria && <span>All student types · All advisors</span>}
          {criteria.search && <span className="coordinator-filter-chip">Search: “{criteria.search}”</span>}
          {applied.map(([key, label]) => <span className="coordinator-filter-chip" key={key}>{label}: {options[optionKeys[key]]?.find(item => String(item.value) === String(criteria[key]))?.label ?? String(criteria[key]).replaceAll('_', ' ')}</span>)}
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={resetFilters} disabled={!hasCriteria && criteria.sort === directoryDefaults.sort}>Reset Filters</Button>
      </div>
      {optionsStatus === 'error' && <div className="coordinator-feedback" role="alert"><strong>Filters could not be loaded.</strong><p>{optionsError}</p><Button variant="outline" onClick={retryOptions}>Retry filters</Button></div>}
      <section ref={results} className="coordinator-results" aria-label="Student directory results" aria-busy={status === 'loading'}>
        <div className="coordinator-results-heading"><h2>Students <span aria-live="polite">{status === 'success' ? `(${meta.total.toLocaleString()})` : ''}</span></h2><p>Open a profile to review details and academic actions.</p></div>
        {status === 'loading' && <DirectoryResultsSkeleton columns={[...studentDirectoryColumnLabels, 'Profile']} loadingLabel="Loading students" />}
        {status === 'error' && <div className="coordinator-feedback" role="alert"><strong>Unable to load students</strong><p>{error}</p><Button variant="outline" onClick={retryStudents}>Retry loading students</Button></div>}
        {status === 'success' && (students.length ? <>
          <p className="coordinator-scroll-hint" id="coordinator-directory-scroll-hint">Scroll horizontally to see every column. Profile actions stay on the right.</p>
          <StudentDirectoryTable students={students} profileHref={id => studentProfilePath(id, returnTo)} profileState={navigationState}
            onViewStudent={id => navigate(studentProfilePath(id, returnTo), { state: navigationState(id) })} />
          <AdvisorDirectoryPagination page={meta.page} pageSize={meta.pageSize ?? criteria.pageSize} total={meta.total} onPageChange={page => updateCriterion('page', page)} />
        </> : <FilterResetEmptyState title={hasCriteria ? 'No matching students' : 'No students to display'} description={hasCriteria ? 'Try a different name, ID or email, or reset your filters.' : 'Student records will appear here when they are available. You can retry the directory.'} onReset={hasCriteria ? resetFilters : retryStudents} resetLabel={hasCriteria ? 'Reset Filters' : 'Retry directory'} />)}
      </section>
    </main>
  );
}
