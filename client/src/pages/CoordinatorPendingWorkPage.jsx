import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import ScheduleStatusBadge from '../components/advising/ScheduleStatusBadge.jsx';
import { pendingRequestPath, requestDestination, safePendingWorkReturn, studentProfilePath } from '../features/student-management/coordinatorNavigation.js';

import { ClipboardList, Users } from "lucide-react";
import DirectoryTabs from "@/components/advising/DirectoryTabs.jsx";
import { orderWorkloadGroups, canDrillIntoGroup, nextWorkflowAction } from '../features/student-management/pendingWorkPresentation.js';
import { Button } from "@/components/ui/button";

import { getPendingWork } from "../api/pendingWork.js";
import { getStudentDirectoryOptions } from "../api/students.js";

const initialFilters = {
  studentType: "",
  advisorId: "",
  requestType: "",
  page: 1,
  pageSize: 10,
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
  const [page, setPage] = useState(1);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(ordered.length / 10)));
  const largest = Math.max(1, ...ordered.map(item => item.pendingRequestCount));
  return <section className="coordinator-summary-section" aria-label={title}>
    <header><div><h2>{title}</h2><p>{description}</p></div><span>{ordered.length} {dimension === 'advisorId' ? ordered.length === 1 ? 'group' : 'groups' : ordered.length === 1 ? 'category' : 'categories'}</span></header>
    {!ordered.length ? <p className="coordinator-summary-empty">No outstanding requests in this grouping. Student workflows remain available in the other view.</p> : <>
      <div className="coordinator-summary-scroll" role="region" tabIndex={0} aria-label={`${title} workload. Scroll horizontally for all counts and actions.`}>
        <table className="coordinator-analysis-table">
          <thead><tr><th scope="col">{title}</th><th scope="col">Students</th><th scope="col">Outstanding requests</th><th scope="col"><span className="sr-only">Drill-down action</span></th></tr></thead>
          <tbody>{ordered.slice((currentPage - 1) * 10, currentPage * 10).map(item => {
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
      {ordered.length > 10 && <AdvisorDirectoryPagination page={currentPage} pageSize={10} total={ordered.length} onPageChange={setPage} itemLabel="groups" ariaLabel={`${title} pagination`} />}
    </>}
  </section>;
}

export default function CoordinatorPendingWorkPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'summary' ? 'summary' : 'workflows';

  useEffect(() => {
    if (params.get('view') === 'advisors') {
      navigate('/coordinator/advisors', { replace: true });
    }
  }, [params, navigate]);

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

  const returnTo = `/coordinator/students?${new URLSearchParams({...Object.fromEntries(params), workflows:"1"})}`;

  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [groups, setGroups] = useState(null);

  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] = useState(true);
  const [advisorsError, setAdvisorsError] = useState("");
  const [advisorRetry, setAdvisorRetry] = useState(0);

  const [expandedStudent, setExpandedStudent] = useState(null);
  const [collapsed, setCollapsed] = useState(new Set());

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
      next.set('summaryReturnTo', `/coordinator/students?${params}`);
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
    <AdvisorPageHeader eyebrow="COORDINATOR WORKSPACE" title="Student workflows" description="Review requests, blockers and student workflow progress." />
    <div className="coordinator-work-view-heading"><Link to="/coordinator/students">← Student directory</Link><Link to="/coordinator/home">Home</Link></div>
    {view === "summary" && <section className="coordinator-work-summary" aria-label="Matching workflow totals" aria-busy={status === 'loading'}>
      <div className="coordinator-overview-title"><span className="coordinator-section-kicker">Workload overview</span><p>Across the current filters</p></div>
      <dl>
        <div><dt>Outstanding requests</dt><dd>{status === 'success' ? totalRequests ?? 'Unavailable' : '—'}</dd></div>
        <div><dt>Matching students</dt><dd>{status === 'success' ? meta?.total ?? 'Unavailable' : '—'}</dd></div>
        <div><dt>Request categories with work</dt><dd>{status === 'success' ? categoryCount ?? 'Unavailable' : '—'}</dd></div>
      </dl>
      <p className="coordinator-overview-note">Requests and students are counted separately. A student may have more than one request.{filters.requestType && filters.requestType !== 'any' && ' The request-type filter selects students; totals include all their outstanding requests.'}</p>
    </section>}
    <div className="coordinator-work-view-heading"><DirectoryTabs views={dashboardViews} selectedId={view} onSelect={setView} label="Student workflow views" />
    </div>
    {view === 'workflows' && summaryReturn && <Link className="coordinator-text-link" to={summaryReturn}>← Back to Grouped Summary</Link>}
    <section className="coordinator-pending-filters" aria-label="Pending work filters">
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
    </section>
    {status === 'loading' && <PendingWorkSkeleton view={view} />}
    {status === 'error' && <div className="coordinator-feedback" role="alert"><h2>Workload could not be loaded</h2><p>{error}</p><Button variant="outline" onClick={retryDashboard}>Try Again</Button></div>}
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
            const expanded = params.get("attention") === "1" ? !collapsed.has(student.id) : expandedStudent === student.id;
            const toggleExpanded = () => params.get("attention") === "1" ? setCollapsed(old => { const next = new Set(old); if (next.has(student.id)) next.delete(student.id); else next.add(student.id); return next; }) : setExpandedStudent(expanded ? null : student.id);
            const profile = studentProfilePath(student.id, returnTo);
            const schedule = `/coordinator/students/${encodeURIComponent(student.id)}/schedule?${new URLSearchParams({ returnTo })}`;
            return <Fragment key={student.id}>
              <tr data-needs-attention={action.count > 0}>
                <td><Link className="coordinator-workflow-student" to={profile}>{student.fullName ?? 'Unknown student'}</Link><p className="coordinator-student-meta">{student.studentNumber} · {formatLabel(student.studentType)}</p><p className="coordinator-advisor-meta">Advisor: {student.assignedAdvisor?.fullName ?? 'Unassigned'}</p></td>
                <td><ScheduleStatusBadge status={student.workflowStatus} /><span className={action.count ? 'coordinator-work-count' : 'coordinator-work-clear'}>{action.count ? `${action.count} outstanding ${action.count === 1 ? 'request' : 'requests'}` : 'No outstanding requests'}</span></td>
                <td><span className={student.blockingStep ? 'coordinator-blocker' : 'coordinator-work-clear'}>{student.blockingStep ? formatLabel(student.blockingStep) : 'No blocking step'}</span></td>
                <td><div className="coordinator-workflow-next-action">
                  {action.kind === 'destination' ? <Link className="coordinator-row-primary" to={requestTo(student.requests.find(request => request.isPending === true), student.id)}>{action.label} →</Link>
                    : action.kind === 'requests' ? <button type="button" className="coordinator-row-primary" aria-expanded={expanded} aria-controls={`requests-${student.id}`} onClick={toggleExpanded}>Review {action.count} requests →</button>
                      : <Link className="coordinator-row-primary coordinator-row-primary--quiet" to={profile}>{action.label} →</Link>}
                  <div className="coordinator-row-secondary"><Link to={profile}>View Profile</Link><Link to={schedule}>View Schedule</Link><button type="button" aria-expanded={expanded} aria-controls={`requests-${student.id}`} aria-label={`${expanded ? 'Hide' : 'View'} requests for ${student.fullName ?? student.studentNumber}`} onClick={toggleExpanded}>{expanded ? 'Hide Records' : 'Request Records'}</button></div>
                </div></td>
              </tr>
              {expanded && <tr className="coordinator-request-detail-row"><td colSpan={4}><div id={`requests-${student.id}`} className="coordinator-request-records" role="region" aria-label={`Requests for ${student.fullName ?? student.studentNumber}`}>
                <header><h3>Request records · {student.studentNumber}</h3><p>Outstanding requests appear first. Completed or closed records do not require action.</p></header>
                {!(student.requests ?? []).length ? <p>No recorded requests.</p> : [...student.requests].filter(r => params.get("attention") !== "1" || (r.isPending && r.requestType !== "group_swap")).sort((a, b) => Number(b.isPending) - Number(a.isPending)).map(request => {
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
  </main>;
}
