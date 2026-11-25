import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import './coordinator-advisor-workspace.css';
import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { pendingRequestPath, requestDestination, safePendingWorkReturn, studentProfilePath } from '../features/student-management/coordinatorNavigation.js';

import { ClipboardList, Users, UserCog, ChevronUp } from "lucide-react";
import DirectoryTabs from "@/components/advising/DirectoryTabs.jsx";
import { orderWorkloadGroups, canDrillIntoGroup, nextWorkflowAction } from '../features/student-management/pendingWorkPresentation.js';
import { Button } from "@/components/ui/button";
import { AdvisorManagementFormSkeleton } from "../components/Advisors/AdvisorManagementStates.jsx";
import { setAdvisorDraft } from "../components/Advisors/advisorDraftStore.js";

const AdvisorLookupForm = lazy(() => import('../components/Advisors/AdvisorLookupForm.jsx').then(module => ({ default: module.AdvisorLookupForm })));
const RemoveAdvisorForm = lazy(() => import('../components/Advisors/RemoveAdvisorForm.jsx').then(module => ({ default: module.RemoveAdvisorForm })));

import { getPendingWork } from "../api/pendingWork.js";
import { getStudentDirectoryOptions } from "../api/students.js";

const initialFilters = {
  studentType: "",
  advisorId: "",
  requestType: "",
  page: 1,
  pageSize: 20,
};

const requestTypes = [
  ["", "All request types"],
  ["any", "Any pending request"],
  ["group_swap", "Group swap"],
  ["slot_change", "Slot change"],
  ["extra_hours", "Extra hours"],
  ["mandatory_course_removal", "Mandatory course removal"],
  ["exit_exam", "Exit exam"],
];

const dashboardViews = [
  { id: "workflows", label: "Student Workflows", icon: Users },
  { id: "summary", label: "Grouped Summary", icon: ClipboardList },
  { id: "advisors", label: "Advisor Management", icon: UserCog },
];

const workflowColumns = ['Student & Advisor', 'Workflow status', 'Blocking step', 'Next action'];

function formatLabel(value) {
  if (!value) return "None";

  return String(value).toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function PendingWorkSkeleton({ view }) {
  if (view === 'summary') return <section className="coordinator-analysis-loading" role="status" aria-label="Loading grouped summary" aria-busy="true"><span className="sr-only">Loading workload groups</span>{['Student types', 'Request types', 'Advisors'].map(title => <div key={title} aria-hidden="true"><h2>{title}</h2>{[0, 1].map(row => <div className="coordinator-loading-row" key={row}><span className="acl-skeleton-line" /><span className="acl-skeleton-line" /><span className="acl-skeleton-line" /></div>)}</div>)}</section>;

  return (
    <section
      className="acl-directory-skeleton"
      role="status"
      aria-label="Loading student workflows"
      aria-busy="true"
    >
      <div className="overflow-x-auto" aria-hidden="true">
        <table className="acl-skeleton-table text-left text-sm">
          <thead>
            <tr>
              {workflowColumns.map((heading) => (
                <th key={heading} scope="col" className="p-3">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }, (_, row) => (
              <tr key={row}>
                {workflowColumns.map((heading) => (
                  <td key={heading} className="p-3">
                    <span className="acl-skeleton-line w-3/4" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WorkloadGroup({ title, description, dimension, items, advisorNames, onSelect }) {
  const ordered = orderWorkloadGroups(items);
  const largest = Math.max(1, ...ordered.map(item => item.pendingRequestCount));
  return <section className="coordinator-summary-section" aria-label={title}>
    <header><div><h2>{title}</h2><p>{description}</p></div><span>{ordered.length} {dimension === 'advisorId' ? ordered.length === 1 ? 'group' : 'groups' : ordered.length === 1 ? 'category' : 'categories'}</span></header>
    {!ordered.length ? <p className="coordinator-summary-empty">No outstanding requests in this grouping. Student workflows remain available in the other view.</p> : <>
      <div className="coordinator-summary-scroll" role="region" tabIndex={0} aria-label={`${title} workload. Scroll horizontally for all counts and actions.`}>
        <table className="coordinator-analysis-table">
          <thead><tr><th scope="col">{title}</th><th scope="col">Students</th><th scope="col">Outstanding requests</th><th scope="col"><span className="sr-only">Drill-down action</span></th></tr></thead>
          <tbody>{ordered.map(item => {
            const label = dimension === 'advisorId' ? item.key === 'unassigned' ? 'Unassigned Advisor' : advisorNames.get(item.key) ?? 'Advisor information unavailable' : formatLabel(item.key);
            const supported = canDrillIntoGroup(dimension, item.key);
            return <tr key={item.key}>
              <th scope="row"><span>{label}</span><meter min={0} max={largest} value={item.pendingRequestCount} aria-label={`${label}: ${item.pendingRequestCount} outstanding requests`} /></th>
              <td>{item.studentCount}</td><td><strong>{item.pendingRequestCount}</strong></td>
              <td>{supported ? <button className="coordinator-group-drill" type="button" onClick={() => onSelect(item.key)} aria-label={`Show workflows: ${label}`}>View workflows <span aria-hidden="true">→</span></button> : <span className="coordinator-filter-limitation">Unassigned-Advisor filtering is unavailable.</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>;
}

export default function CoordinatorPendingWorkPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const [params, setParams] = useSearchParams();
  const view = ['summary', 'advisors'].includes(params.get('view')) ? params.get('view') : 'workflows';
  const advisorTask = params.get('advisorTask') === 'remove' ? params.get('advisorTask') : 'add';
  const [advisorFormExpanded, setAdvisorFormExpanded] = useState(false);
  const advisorWorkspaceRef = useRef(null);
  const reduceMotion = useReducedMotion();
  function setAdvisorTask(task) {
    setAdvisorFormExpanded(true);
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set('view', 'advisors');
      next.set('advisorTask', task);
      return next;
    });
  }
  const filters = useMemo(() => ({
    ...initialFilters,
    studentType: ['NORMAL', 'ADVISING'].includes(params.get('studentType')) ? params.get('studentType') : '',
    advisorId: /^[a-f0-9]{24}$/i.test(params.get('advisorId') ?? '') ? params.get('advisorId') : '',
    requestType: requestTypes.some(([key]) => key === params.get('requestType')) ? params.get('requestType') : '',
    page: /^[1-9]\d{0,5}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 1,
  }), [params]);
  function setView(value) {
    setParams(current => { const next = new URLSearchParams(current); next.set('view', value); if (value === 'summary') next.delete('summaryReturnTo'); return next; });
  }
  function setFilters(value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      const updated = typeof value === 'function' ? value(filters) : value;
      for (const [key, item] of Object.entries(updated)) {
        if (item === '' || item === initialFilters[key]) next.delete(key);
        else next.set(key, String(item));
      }
      return next;
    });
  }
  const returnTo = `/coordinator/pending-work${params.size ? `?${params}` : ''}`;

  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [groups, setGroups] = useState(null);

  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] =
    useState(true);
  const [advisorsError, setAdvisorsError] = useState("");
  const [advisorRetry, setAdvisorRetry] = useState(0);

  const [expandedStudent, setExpandedStudent] =
    useState(null);

  const advisorNames = useMemo(
    () =>
      new Map(
        advisors.map((advisor) => [
          advisor.value,
          advisor.label,
        ]),
      ),
    [advisors],
  );

  const [advisorSearch, setAdvisorSearch] = useState('');
  const [advisorPrefillKey, setAdvisorPrefillKey] = useState(0);

  function handleSelectAdvisorForAction(task, email) {
    if (task === 'remove') {
      setAdvisorDraft('remove', { gucEmail: email, error: '', advisor: null });
    } else if (task === 'add') {
      setAdvisorDraft('add', { gucEmail: email ?? '', advisor: null, error: '', success: '' });
    }
    setAdvisorPrefillKey((k) => k + 1);
    setAdvisorTask(task);
    requestAnimationFrame(() => {
      advisorWorkspaceRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      advisorWorkspaceRef.current?.focus({ preventScroll: true });
    });
  }

  const activeAdvisors = useMemo(() => {
    return advisors.filter((a) => a.advisorMembershipActive !== false);
  }, [advisors]);

  const activeAdvisorCount = activeAdvisors.length;

  const assignedStudentCount = useMemo(() => {
    if (!groups?.byAdvisor) return 0;
    return groups.byAdvisor
      .filter((g) => g.key !== 'unassigned')
      .reduce((sum, g) => sum + (g.studentCount || 0), 0);
  }, [groups]);

  const unassignedStudentCount = useMemo(() => {
    if (!groups?.byAdvisor) return 0;
    const unassigned = groups.byAdvisor.find((g) => g.key === 'unassigned');
    return unassigned?.studentCount ?? 0;
  }, [groups]);

  const filteredRoster = useMemo(() => {
    const q = advisorSearch.trim().toLowerCase();
    if (!q) return activeAdvisors;
    return activeAdvisors.filter((a) => {
      const name = a.label?.toLowerCase() || '';
      const email = (a.gucEmail || '').toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [activeAdvisors, advisorSearch]);

  const inputClass =
    "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  // Load advisor options from the existing student directory API.
  useEffect(() => {
    const controller = new AbortController();

    async function loadAdvisors() {
      setAdvisorsLoading(true);
      setAdvisorsError("");

      try {
        const response = await getStudentDirectoryOptions({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setAdvisors(response.data?.advisors ?? []);
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setAdvisorsError(
          requestError?.response?.data?.error?.message ?? requestError?.message ??
            "Unable to load advisors.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setAdvisorsLoading(false);
        }
      }
    }

    loadAdvisors();

    return () => controller.abort();
  }, [advisorRetry]);

  // Fetch dashboard records when filters or refresh change.
  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      setStatus("loading");
      setError("");

      try {
        const response = await getPendingWork(filters, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setStudents(response.data ?? []);
        setMeta(response.meta ?? null);
        setGroups(response.groups ?? null);
        setStatus("success");
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setStudents([]);
        setMeta(null);
        setGroups(null);
        setError(
          requestError?.response?.data?.error?.message ?? requestError?.message ??
            "Unable to load the pending-work dashboard.",
        );
        setStatus("error");
      }
    }

    loadDashboard();

    return () => controller.abort();
  }, [filters, reloadKey, workflowRevision]);

  function updateFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
      page: 1,
    }));

    setExpandedStudent(null);
  }

  function drillDown(field, value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set(field, value);
      next.set('view', 'workflows');
      next.set('summaryReturnTo', `/coordinator/pending-work?${params}`);
      next.delete('page');
      return next;
    });
    setExpandedStudent(null);
  }

  function resetFilters() {
    setFilters({ ...initialFilters });
    setExpandedStudent(null);
  }

  function retryDashboard() {
    setReloadKey((value) => value + 1);
  }

  const totalRequests = Array.isArray(groups?.byStudentType)
    ? groups.byStudentType.reduce((sum, group) => sum + group.pendingRequestCount, 0) : null;
  const categoryCount = Array.isArray(groups?.byRequestType)
    ? groups.byRequestType.filter(group => group.pendingRequestCount > 0).length : null;
  const requestTo = (request, studentId) => {
    return pendingRequestPath(request, studentId, returnTo);
  };
  const summaryOrigin = safePendingWorkReturn(params.get('summaryReturnTo'));
  const summaryReturn = summaryOrigin && new URL(summaryOrigin, 'https://portal.invalid').searchParams.get('view') === 'summary' ? summaryOrigin : null;

  return <main className="coordinator-group-one coordinator-pending guc-redesigned-directory">
    <AdvisorPageHeader eyebrow="COORDINATOR WORKSPACE" title="Home" description="Review pending work and manage advisor membership and student assignments." />
    {view !== 'advisors' && <section className="coordinator-work-summary" aria-label="Matching workflow totals" aria-busy={status === 'loading'}>
      <div className="coordinator-overview-title"><span className="coordinator-section-kicker">Workload overview</span><p>Across the current filters</p></div>
      <dl>
        <div><dt>Outstanding requests</dt><dd>{status === 'success' ? totalRequests ?? 'Unavailable' : '—'}</dd></div>
        <div><dt>Matching students</dt><dd>{status === 'success' ? meta?.total ?? 'Unavailable' : '—'}</dd></div>
        <div><dt>Request categories with work</dt><dd>{status === 'success' ? categoryCount ?? 'Unavailable' : '—'}</dd></div>
      </dl>
      <p className="coordinator-overview-note">Requests and students are counted separately. A student may have more than one request.{filters.requestType && filters.requestType !== 'any' && ' The request-type filter selects students; totals include all their outstanding requests.'}</p>
    </section>}
    <div className="coordinator-work-view-heading"><DirectoryTabs views={dashboardViews} selectedId={view} onSelect={setView} label="Home views" />
    </div>
    {view === 'workflows' && summaryReturn && <Link className="coordinator-text-link" to={summaryReturn}>← Back to Grouped Summary</Link>}
    {view !== 'advisors' && <section className="coordinator-pending-filters" aria-label="Pending work filters">
      <div><label htmlFor="pending-student-type">Student type</label><select id="pending-student-type" className={inputClass} value={filters.studentType} onChange={event => updateFilter('studentType', event.target.value)}>
        <option value="">All students</option><option value="NORMAL">Normal</option><option value="ADVISING">Advising</option>
      </select></div>
      <div><label htmlFor="pending-request-type">Request type</label><select id="pending-request-type" className={inputClass} value={filters.requestType} onChange={event => updateFilter('requestType', event.target.value)}>
        {requestTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></div>
      <div><label htmlFor="pending-advisor">Advisor</label><select id="pending-advisor" className={inputClass} value={filters.advisorId} disabled={advisorsLoading || Boolean(advisorsError)} onChange={event => updateFilter('advisorId', event.target.value)}>
        <option value="">{advisorsLoading ? 'Loading Advisors…' : 'All Advisors'}</option>{advisors.map(advisor => <option key={advisor.value} value={advisor.value}>{advisor.label}</option>)}
      </select></div>
      <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>Reset Filters</Button>
      {advisorsError && <p role="alert">{advisorsError} <button type="button" className="coordinator-text-link" onClick={() => setAdvisorRetry(value => value + 1)}>Retry Advisors</button></p>}
    </section>}
    {view !== 'advisors' && status === 'loading' && <PendingWorkSkeleton view={view} />}
    {view !== 'advisors' && status === 'error' && <div className="coordinator-feedback" role="alert"><h2>Workload could not be loaded</h2><p>{error}</p><Button variant="outline" onClick={retryDashboard}>Try Again</Button></div>}
    {status === 'success' && view === 'summary' && <div className="coordinator-workload-analysis">
      <header className="coordinator-analysis-heading"><h2>Where is the workload concentrated?</h2><p>Groups are ordered by outstanding requests. Each section describes the same matching population; do not add totals across sections.</p></header>
      {!meta?.total ? <FilterResetEmptyState title="No matching workflows" onReset={resetFilters} /> : <>
        <WorkloadGroup title="Student types" description="How work is distributed between Normal and Advising Students." dimension="studentType" items={groups?.byStudentType ?? []} advisorNames={advisorNames} onSelect={key => drillDown('studentType', key)} />
        <WorkloadGroup title="Request types" description="Which requests need attention. Students can appear in more than one category." dimension="requestType" items={groups?.byRequestType ?? []} advisorNames={advisorNames} onSelect={key => drillDown('requestType', key)} />
        <WorkloadGroup title="Advisors" description="Outstanding requests grouped by the student's assigned Advisor." dimension="advisorId" items={groups?.byAdvisor ?? []} advisorNames={advisorNames} onSelect={key => drillDown('advisorId', key)} />
      </>}
    </div>}
    {status === 'success' && view === 'workflows' && <section className="coordinator-workflow-results" aria-label="Student workflows">
      <header><div><h2>Workflow attention list</h2><p>Review outstanding requests, or open the student’s workflow for context.</p></div><span>{meta?.total ?? 0} matching students</span></header>
      {!students.length ? <FilterResetEmptyState title="No matching workflows" description="Try another student type, Advisor or request type." onReset={resetFilters} /> : <>
        <p className="coordinator-scroll-hint">Scroll horizontally for workflow details and actions. Closed records are reference only.</p>
        <div className="coordinator-workflow-scroll" tabIndex={0} role="region" aria-label="Student workflows table. Scroll horizontally for all columns.">
          <table className="coordinator-workflow-table"><thead><tr>{workflowColumns.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
          <tbody>{students.map(student => {
            const action = nextWorkflowAction(student);
            const expanded = expandedStudent === student.id;
            const profile = studentProfilePath(student.id, returnTo);
            const schedule = `/coordinator/students/${encodeURIComponent(student.id)}/schedule?${new URLSearchParams({ returnTo })}`;
            return <Fragment key={student.id}>
              <tr data-needs-attention={action.count > 0}>
                <td><Link className="coordinator-workflow-student" to={profile}>{student.fullName ?? 'Unknown student'}</Link><p className="coordinator-student-meta">{student.studentNumber} · {formatLabel(student.studentType)}</p><p className="coordinator-advisor-meta">Advisor: {student.assignedAdvisor?.fullName ?? 'Unassigned'}</p></td>
                <td><ScheduleStatusBadge status={student.workflowStatus} /><span className={action.count ? 'coordinator-work-count' : 'coordinator-work-clear'}>{action.count ? `${action.count} outstanding ${action.count === 1 ? 'request' : 'requests'}` : 'No outstanding requests'}</span></td>
                <td><span className={student.blockingStep ? 'coordinator-blocker' : 'coordinator-work-clear'}>{student.blockingStep ? formatLabel(student.blockingStep) : 'No blocking step'}</span></td>
                <td><div className="coordinator-workflow-next-action">
                  {action.kind === 'destination' ? <Link className="coordinator-row-primary" to={requestTo(student.requests.find(request => request.isPending === true), student.id)}>{action.label} →</Link>
                    : action.kind === 'requests' ? <button type="button" className="coordinator-row-primary" aria-expanded={expanded} aria-controls={`requests-${student.id}`} onClick={() => setExpandedStudent(expanded ? null : student.id)}>Review {action.count} requests →</button>
                      : <Link className="coordinator-row-primary coordinator-row-primary--quiet" to={profile}>{action.label} →</Link>}
                  <div className="coordinator-row-secondary"><Link to={profile}>View Profile</Link><Link to={schedule}>View Schedule</Link><button type="button" aria-expanded={expanded} aria-controls={`requests-${student.id}`} aria-label={`${expanded ? 'Hide' : 'View'} requests for ${student.fullName ?? student.studentNumber}`} onClick={() => setExpandedStudent(expanded ? null : student.id)}>{expanded ? 'Hide Records' : 'Request Records'}</button></div>
                </div></td>
              </tr>
              {expanded && <tr className="coordinator-request-detail-row"><td colSpan={4}><div id={`requests-${student.id}`} className="coordinator-request-records" role="region" aria-label={`Requests for ${student.fullName ?? student.studentNumber}`}>
                <header><h3>Request records · {student.studentNumber}</h3><p>Outstanding requests appear first. Completed or closed records do not require action.</p></header>
                {!(student.requests ?? []).length ? <p>No recorded requests.</p> : [...student.requests].sort((a, b) => Number(b.isPending) - Number(a.isPending)).map(request => {
                  const destination = requestDestination(request, student.id);
                  return <div className="coordinator-request-record" key={`${request.requestType}-${request.id}`} data-pending={request.isPending}>
                    <strong>{formatLabel(request.requestType)}</strong><span data-request-status={String(request.status ?? '').toUpperCase()} className={request.isPending ? 'coordinator-request-pending' : 'coordinator-work-clear'}>{request.isPending ? 'Outstanding' : 'Completed/closed'} · {formatLabel(request.status)}</span>
                    {request.submittedAt && <time dateTime={request.submittedAt}>{new Date(request.submittedAt).toLocaleString('en-EG', { timeZone: 'Africa/Cairo' })}</time>}
                    {destination && <Link className="coordinator-text-link" to={requestTo(request, student.id)}>{request.isPending ? destination.label : request.requestType === 'group_swap' ? 'View student schedule' : 'View request workflow'} →</Link>}
                  </div>;
                })}
              </div></td></tr>}
            </Fragment>;
          })}</tbody></table>
        </div>
      </>}
      <AdvisorDirectoryPagination page={meta?.page ?? filters.page} pageSize={meta?.pageSize ?? filters.pageSize} total={meta?.total ?? 0} onPageChange={page => { setExpandedStudent(null); setFilters(current => ({ ...current, page })); }} />
    </section>}
    {view === 'advisors' && (
      <div className="space-y-6 pt-1" aria-label="Advisor management">
        <section ref={advisorWorkspaceRef} tabIndex={-1} className="home-advisor-management overflow-hidden rounded-2xl border border-border bg-card shadow-xs" aria-label="Advisor management workspace">
          <div className="home-advisor-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
            <h2 className="m-0 text-base font-bold">Advisor management</h2>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={advisorFormExpanded && advisorTask === 'add' ? 'secondary' : 'outline'}
                size="sm"
                aria-controls="home-advisor-action-form"
                aria-expanded={advisorFormExpanded && advisorTask === 'add'}
                onClick={() => handleSelectAdvisorForAction('add', '')}
              >
                + Add Advisor
              </Button>
              <button
                type="button"
                onClick={() => handleSelectAdvisorForAction('remove', '')}
                className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
                aria-controls="home-advisor-action-form"
                aria-expanded={advisorFormExpanded && advisorTask === 'remove'}
              >
                − Remove Advisor
              </button>
            </div>
          </div>
          <div className="grid gap-5 p-4 lg:grid-cols-2">
            <section aria-labelledby="home-committee-heading">
              <h3 id="home-committee-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Committee snapshot</h3>
              <dl className="grid grid-cols-3 gap-4">
                <div><dt className="text-xs text-muted-foreground">Active advisors</dt><dd className="mt-1 text-xl font-semibold">{activeAdvisorCount}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Assigned students</dt><dd className="mt-1 text-xl font-semibold">{assignedStudentCount}</dd><p className="mt-1 text-xs text-muted-foreground">{activeAdvisorCount ? `~${(assignedStudentCount / activeAdvisorCount).toFixed(1)} per advisor` : '—'}</p></div>
                <div><dt className="text-xs text-muted-foreground">Unassigned advising students</dt><dd className="mt-1 text-xl font-semibold">{unassignedStudentCount}</dd></div>
              </dl>
            </section>
            <section aria-labelledby="home-advisor-policy-heading" className="lg:border-l lg:border-border lg:pl-5">
              <h3 id="home-advisor-policy-heading" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coordinator policy</h3>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                <li>Advisors must be active academic staff holding an official <code>@guc.edu.eg</code> email.</li>
                <li>Adding an advisor grants them immediate access to review schedule petitions and view student graduation plans.</li>
                <li>When removing an advisor, any assigned students must be transferred to prevent workflow lockouts.</li>
              </ul>
            </section>
          </div>
          <AnimatePresence initial={false}>
          {advisorFormExpanded && <motion.div key="advisor-action-form" id="home-advisor-action-form" className="border-t border-border"
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: 'hidden' }}>
            <div className="flex items-center justify-between gap-3 px-4 pt-4">
              <h3 className="text-sm font-semibold">{advisorTask === 'remove' ? 'Remove Advisor' : 'Add Advisor'}</h3>
              <button
                type="button"
                aria-label="Collapse advisor form"
                aria-expanded={advisorFormExpanded}
                aria-controls="home-advisor-action-form"
                title="Collapse form"
                className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  setAdvisorFormExpanded(false);
                  advisorWorkspaceRef.current?.focus({ preventScroll: true });
                }}
              >
                <ChevronUp size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="advisor-management-content p-4">
              <Suspense fallback={<AdvisorManagementFormSkeleton />}>
                {advisorTask === 'add' && <AdvisorLookupForm key={advisorPrefillKey} sideBySide />}
                {advisorTask === 'remove' && <RemoveAdvisorForm key={advisorPrefillKey} />}
              </Suspense>
            </div>
          </motion.div>}
          </AnimatePresence>
        </section>

        {/* BOTTOM SECTION: ACTIVE ADVISING COMMITTEE ROSTER */}
        <section className="grid min-w-0 gap-3" aria-label="Active Advising Committee Roster">
          {/* Header & Filter */}
          <div className="guc-directory-filter-panel flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Active Advising Committee Roster</h3>
              <p className="text-xs text-slate-500">Current faculty serving as academic advisors and their assigned student caseloads.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Search advisors by name or email"
                placeholder="Search advisor by name or email..."
                value={advisorSearch}
                onChange={e => setAdvisorSearch(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white min-w-[240px] focus:outline-none focus:ring-2 focus:ring-[#364B62]/20 focus:border-[#364B62]"
              />
              {advisorSearch && (
                <button
                  type="button"
                  onClick={() => setAdvisorSearch('')}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-xl bg-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-2xl border border-[#EADACD] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Advisor Name</th>
                  <th className="p-3.5">GUC Email</th>
                  <th className="p-3.5">Assigned Students</th>
                  <th className="p-3.5">Outstanding Requests</th>
                  <th className="p-3.5">Committee Status</th>
                  <th className="p-3.5 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      {advisorsLoading ? 'Loading advising committee roster...' : 'No advisors found matching your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map(advisorItem => {
                    const advisorStats = groups?.byAdvisor?.find(g => g.key === advisorItem.value);
                    const studentCount = advisorStats?.studentCount ?? 0;
                    const pendingRequests = advisorStats?.pendingRequestCount ?? 0;
                    const email = advisorItem.gucEmail || `${advisorItem.label.toLowerCase().replace(/[^a-z0-9]/g, '.')}@guc.edu.eg`;

                    return (
                      <tr key={advisorItem.value} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 font-bold text-slate-900">
                          {advisorItem.label}
                        </td>
                        <td className="p-3.5 font-mono text-slate-600">
                          {advisorItem.gucEmail || email}
                        </td>
                        <td className="p-3.5">
                          <span className="font-semibold text-slate-900">{studentCount} students</span>
                        </td>
                        <td className="p-3.5">
                          {pendingRequests > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF3D7] text-[#B45309] border border-amber-200">
                              {pendingRequests} pending
                            </span>
                          ) : (
                            <span className="text-slate-400">No pending</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#EAF3ED] text-[#2D5A43] border border-emerald-200">
                            ● Active Advisor
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-controls="home-advisor-action-form"
                              aria-expanded={advisorFormExpanded && advisorTask === 'add'}
                              onClick={() => handleSelectAdvisorForAction('add', advisorItem.gucEmail || email)}
                            >
                              + Add Advisor
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleSelectAdvisorForAction('remove', advisorItem.gucEmail || email)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
                            >
                              − Remove Advisor
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Attached Footer */}
          <div className="p-3.5 border-t border-[#EADACD] bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {filteredRoster.length} of {activeAdvisorCount} active advisors</span>
            <span className="font-medium text-slate-600">All advisors synchronized with staff directory</span>
          </div>
          </div>
        </section>
      </div>
    )}
  </main>;
}
