import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import AdvisorAssignmentDialog from '../components/shared/AdvisorAssignmentDialog.jsx';
import { Button } from '../components/ui/button.jsx';
import { StudentDirectoryControls } from '../features/student-management/StudentDirectoryControls.jsx';
import { StudentDirectoryTable } from '../features/student-management/StudentDirectoryTable.jsx';
import { StudentDirectorySkeleton } from '../features/student-management/StudentDirectorySkeleton.jsx';
import { useStudentDirectory } from '../features/student-management/useStudentDirectory.js';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { directoryDefaults, directoryParams, readDirectoryCriteria, studentProfilePath } from '../features/student-management/coordinatorNavigation.js';
import { useCoordinatorReturn } from '../features/student-management/useCoordinatorReturn.js';

import CoordinatorPendingWorkPage from './CoordinatorPendingWorkPage.jsx';

export default function CoordinatorStudentDirectoryPage() {
  const [params] = useSearchParams();
  return params.get("workflows") === "1" ? <CoordinatorPendingWorkPage /> : <Directory />;
}

function Directory() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const workflowRevision = useStudentWorkflowRevision();
  const legacyReturn = useCoordinatorReturn(params.get('studentId'));
  const criteria = useMemo(() => readDirectoryCriteria(params), [params]);
  const resource = useStudentDirectory({ active: !params.has('studentId'), workflowRevision, criteria });
  const { students, meta, status, error, options, optionsStatus, optionsError, retryStudents, retryOptions } = resource;
  const restored = useRef(false);
  const results = useRef(null);
  const skeletonRows = criteria.pageSize;
  const activeParams = directoryParams(criteria);
  const returnTo = `/coordinator/students${activeParams.size ? `?${activeParams}` : ''}`;

  useLayoutEffect(() => {
    if (status !== 'success' || !students.length) return;
    const section = results.current;
    const viewport = section?.querySelector('.guc-reference-table-scroll');
    const header = viewport?.querySelector('thead');
    const firstRow = viewport?.querySelector('tbody tr');
    const pager = section?.querySelector('.guc-advisor-pagination');
    if (!header || !firstRow || !pager) return;

    const shellPage = section.closest('.guc-shell-page');
    const topbar = shellPage?.closest('.guc-shell-content')?.querySelector('.guc-shell-topbar');
    const visualViewport = window.visualViewport;
    let frame = 0;

    function fitTable() {
      const bounds = viewport.getBoundingClientRect();
      const tableTop = bounds.top + window.scrollY;
      const footerSpace = section.getBoundingClientRect().bottom - bounds.bottom;
      const bottomPadding = shellPage ? parseFloat(getComputedStyle(shellPage).paddingBlockEnd) : 0;
      const headerHeight = header.getBoundingClientRect().height;
      const available = (visualViewport?.height ?? window.innerHeight) - tableTop - footerSpace - bottomPadding;
      // Leave one full row readable on very short screens and let the page scroll.
      const minimum = headerHeight + firstRow.getBoundingClientRect().height;
      const height = `${Math.max(Math.ceil(minimum), Math.floor(available))}px`;
      const scrollPadding = `${headerHeight}px`;
      if (viewport.style.getPropertyValue('--coordinator-table-height') !== height) {
        viewport.style.setProperty('--coordinator-table-height', height);
      }
      if (viewport.style.getPropertyValue('--coordinator-table-header-height') !== scrollPadding) {
        viewport.style.setProperty('--coordinator-table-header-height', scrollPadding);
      }
    }

    function scheduleFit() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        fitTable();
      });
    }

    fitTable();
    const observer = new ResizeObserver(scheduleFit);
    for (const element of section.parentElement.children) {
      if (element !== section) observer.observe(element);
    }
    [header, firstRow, pager, topbar].filter(Boolean).forEach(element => observer.observe(element));
    window.addEventListener('resize', scheduleFit);
    visualViewport?.addEventListener('resize', scheduleFit);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleFit);
      visualViewport?.removeEventListener('resize', scheduleFit);
      viewport.style.removeProperty('--coordinator-table-height');
      viewport.style.removeProperty('--coordinator-table-header-height');
    };
  }, [status, students, optionsStatus]);

  useEffect(() => {
    if (restored.current || status !== 'success' || !location.state?.focusStudentId) return;
    restored.current = true;
    const row = results.current?.querySelector(`[data-row-id="${CSS.escape(String(location.state.focusStudentId))}"]`);
    row?.focus({ preventScroll: true });
    const viewport = results.current?.querySelector('.guc-reference-table-scroll');
    if (location.state.tableScroll) viewport?.scrollTo({ ...location.state.tableScroll, behavior: 'instant' });
    window.scrollTo({ top: location.state.directoryScroll ?? 0, behavior: 'instant' });
  }, [status, location.state]);

  function updateCriterion(key, value) {
    setParams(current => directoryParams({ ...readDirectoryCriteria(current), pageSize: criteria.pageSize, [key]: value, page: key === 'page' ? value : 1 }), { replace: key === 'search' });
  }
  function resetFilters() { setParams(directoryParams({ ...directoryDefaults, pageSize: criteria.pageSize })); }
  const hasCriteria = [...activeParams.keys()].some(key => !['sort', 'page', 'pageSize'].includes(key));
  const [assignmentTarget, setAssignmentTarget] = useState(null);
  function navigationState(id) {
    const viewport = results.current?.querySelector('.guc-reference-table-scroll');
    return {
      directoryScroll: window.scrollY,
      tableScroll: viewport ? { top: viewport.scrollTop, left: viewport.scrollLeft } : undefined,
      focusStudentId: id,
    };
  }

  // Keep legacy links from existing academic pages working, using the new stable profile URL.
  if (params.has('studentId')) return <Navigate replace to={studentProfilePath(params.get('studentId'), activeParams.size ? returnTo : legacyReturn.returnTo)} />;

  return (
    <main className="coordinator-directory advisor-directory-page guc-redesigned-directory guc-attention-page guc-advising-directory-listing student-management-directory">
      <AdvisorPageHeader eyebrow="" title="Student Directory" description="Find the right student. Review their academic record and scheduling progress." />
      <div className="guc-directory-controls acl-directory-controls">
        <StudentDirectoryControls criteria={criteria} options={options} optionsStatus={optionsStatus} updateCriterion={updateCriterion}
          updateCriteria={filters => setParams(current => directoryParams({ ...readDirectoryCriteria(current), pageSize: criteria.pageSize, ...filters, page: 1 }))}
          resetFilters={resetFilters} retryOptions={retryOptions} />
      </div>
      {optionsStatus === 'error' && <div className="coordinator-feedback" role="alert"><strong>Filters could not be loaded.</strong><p>{optionsError}</p><Button variant="outline" onClick={retryOptions}>Retry filters</Button></div>}
      <section ref={results}
        className={status === 'loading' || (status === 'success' && students.length) ? 'coordinator-results acl-directory-sheet' : 'coordinator-results'}
        aria-label="Student directory results" aria-busy={status === 'loading'}>
        <span className="sr-only" aria-live="polite">{status === 'success' ? `${meta.total.toLocaleString()} students` : ''}</span>
        {status === 'loading' && <StudentDirectorySkeleton rows={skeletonRows} />}
        {status === 'error' && <div className="coordinator-feedback" role="alert"><strong>Unable to load students</strong><p>{error}</p><Button variant="outline" onClick={retryStudents}>Retry loading students</Button></div>}
        {status === 'success' && (students.length ? <>
          <StudentDirectoryTable
            students={students}
            scrollLabel="Student directory table. Scroll horizontally to see every column."
            onViewStudent={id => navigate(studentProfilePath(id, returnTo), { state: navigationState(id) })}
            onAssignAdvisor={(student, mode) => setAssignmentTarget({ student, mode })}
          />
          <AdvisorDirectoryPagination page={meta.page} pageSize={meta.pageSize ?? criteria.pageSize} total={meta.total} onPageChange={page => updateCriterion('page', page)} />
        </> : <FilterResetEmptyState title={hasCriteria ? 'No matching students' : 'No students to display'} description={hasCriteria ? 'Try a different name, ID or email, or reset your filters.' : 'Student records will appear here when they are available. You can retry the directory.'} onReset={hasCriteria ? resetFilters : retryStudents} resetLabel={hasCriteria ? 'Reset Filters' : 'Retry directory'} />)}
      </section>
      <AdvisorAssignmentDialog
        open={Boolean(assignmentTarget)}
        student={assignmentTarget?.student}
        mode={assignmentTarget?.mode || 'assign'}
        advisors={options.advisors}
        onClose={() => setAssignmentTarget(null)}
        onSuccess={() => {
          retryStudents();
        }}
      />
    </main>
  );
}
