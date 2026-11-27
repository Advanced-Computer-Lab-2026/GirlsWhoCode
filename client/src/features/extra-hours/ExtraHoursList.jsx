import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AdvisorPageHeader from '../../components/advising/AdvisorPageHeader.jsx';
import PendingWorkBackLink from '../student-management/PendingWorkBackLink.jsx';
import { ExtraHoursGuidedCreate } from './ExtraHoursGuidedCreate.jsx';
import { RequestEmpty } from './ExtraHoursUI.jsx';
import { listExtraHours, getExtraHoursOptions } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { ExtraHoursListControls } from './ExtraHoursListControls.jsx';
import { ExtraHoursListSkeleton } from './ExtraHoursListSkeleton.jsx';
import { ExtraHoursRequestsTable } from './ExtraHoursRequestsTable.jsx';

const filterKeys = ['advisorId', 'decision', 'settlementOption', 'settlementStatus'];

function sortExtraHoursRows(rows = [], sortBy = 'submitted-desc') {
  if (!Array.isArray(rows) || rows.length <= 1) return rows;
  return [...rows].sort((a, b) => {
    if (sortBy === 'submitted-asc') {
      return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
    }
    if (sortBy === 'student-number') {
      return String(a.studentNumber ?? '').localeCompare(
        String(b.studentNumber ?? ''),
        undefined,
        { numeric: true }
      );
    }
    if (sortBy === 'name-asc') {
      return String(a.studentName ?? '').localeCompare(String(b.studentName ?? ''));
    }
    if (sortBy === 'name-desc') {
      return String(b.studentName ?? '').localeCompare(String(a.studentName ?? ''));
    }
    if (sortBy === 'hours-desc') {
      return (Number(b.requestedHours) || 0) - (Number(a.requestedHours) || 0);
    }
    if (a.submittedAt || b.submittedAt) {
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    }
    return 0;
  });
}

export function ExtraHoursList({ role }) {
  const [search, setSearch] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const incomingPrefill = role === 'advisor' ? location.state?.extraHoursPrefill : null;
  const [guidedOpen, setGuidedOpen] = useState(Boolean(incomingPrefill));
  const [guidedPrefill, setGuidedPrefill] = useState(incomingPrefill);
  const [sortBy, setSortBy] = useState('submitted-desc');

  useEffect(() => {
    if (!incomingPrefill) return;
    setGuidedPrefill(incomingPrefill);
    setGuidedOpen(true);
    // Consume the one-time navigation state so refresh/back won't reopen the dialog.
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [incomingPrefill, navigate, location.pathname, location.search]);

  function handleGuidedOpenChange(open) {
    setGuidedOpen(open);
    if (!open) setGuidedPrefill(null);
  }

  const query = search.toString();
  const requestedPageSize = role === 'coordinator' || role === 'advisor' ? 10 : 20;
  const loader = useCallback(signal => listExtraHours({ ...Object.fromEntries(new URLSearchParams(query)), pageSize: requestedPageSize }, { signal }), [query, requestedPageSize]);
  const resource = useExtraHoursResource(loader);
  const optionLoader = useCallback(signal => role === 'coordinator'
    ? getExtraHoursOptions({ signal })
    : Promise.resolve({ data: { advisors: [] } }), [role]);
  const filterOptions = useExtraHoursResource(optionLoader);
  const page = resource.data?.meta.page ?? 1;
  const pageSize = resource.data?.meta.pageSize ?? requestedPageSize;
  const active = ['studentNumber', ...filterKeys].some(key => search.has(key));

  function dispatch(action) {
    if (action.type === 'criteriaCleared') {
      setSearch({});
      return;
    }
    if (action.type === 'searchEdited' || action.type === 'searchApplied') {
      const value = String(action.value ?? search.get('studentNumber') ?? '').trim();
      setSearch(previous => {
        const next = new URLSearchParams(previous);
        if (value) next.set('studentNumber', value);
        else next.delete('studentNumber');
        next.delete('page');
        return next;
      }, { replace: true });
      return;
    }
    if (action.type === 'filtersApplied') {
      // Commit the four filter values in one URL update, retaining the search.
      setSearch(previous => {
        const next = new URLSearchParams(previous);
        for (const name of filterKeys) {
          const value = action.filters[name] ?? '';
          if (value) next.set(name, value);
          else next.delete(name);
        }
        next.delete('page');
        return next;
      });
    }
  }

  function changePage(nextPage) {
    setSearch(previous => {
      const next = new URLSearchParams(previous);
      next.set('page', String(nextPage));
      return next;
    });
  }

  const title = role === 'student' ? 'Approved extra-hours requests' : 'Extra-hours requests';
  const description = role === 'student'
    ? 'Review your Coordinator-approved requests, including cancelled and refunded history.'
    : role === 'advisor'
      ? 'Manage requests for your advising students and track Coordinator decisions.'
      : 'Review Advisor submissions, verify eligibility and record your decision.';
  const rows = sortExtraHoursRows(resource.data?.data ?? [], sortBy);
  const total = resource.data?.meta.total ?? 0;
  const totalPages = Math.max(1, resource.data?.meta.totalPages ?? 1);
  const pagination = (
    <div className="eh-list-pagination">
                <span>{total} requests | Page {page} of {totalPages}</span>
                <nav aria-label="Request pages">
                  <Button variant="outline" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</Button>
                  <Button variant="outline" disabled={page >= totalPages} onClick={() => changePage(page + 1)}>Next</Button>
                </nav>
              </div>
  );

  return (
    <section className={`space-y-6 advisor-directory-page guc-redesigned-directory guc-attention-page guc-advising-directory-listing extra-hours-list ${role === 'coordinator' || role === 'advisor' ? 'ceh-coordinator' : ''} ${role === 'coordinator' ? 'acl-coordinator-request-tables' : ''}`}>
      <AdvisorPageHeader
        eyebrow={role === 'coordinator' ? '' : `${role.toUpperCase()} PORTAL`}
        title={title}
        description={description}
        action={role === 'advisor' ? (
          <ExtraHoursGuidedCreate
            open={guidedOpen}
            onOpenChange={handleGuidedOpenChange}
            initialStudentId={guidedPrefill?.studentId ?? ''}
            initialTermId={guidedPrefill?.termId ?? ''}
            bachelorCourses={guidedPrefill?.bachelorCourses}
            preselectedCourseIds={guidedPrefill?.courseIds ?? []}
            showTrigger
          />
        ) : role === 'coordinator' ? (
          <PendingWorkBackLink />
        ) : null}
      />
      <div className="ceh-request-panel grid min-w-0 gap-3">
      {(role === 'coordinator' || role === 'advisor') && (
        <ExtraHoursListControls
          search={search}
          dispatch={dispatch}
          advisors={filterOptions.data?.data.advisors}
          loading={filterOptions.loading}
          error={filterOptions.error}
          onRetry={filterOptions.retry}
          sortBy={sortBy}
          onSortChange={setSortBy}
          role={role}
        />
      )}

      <div className="ceh-list-results overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm min-w-0">
        {resource.error && (
          <div className="eh-list-feedback m-5 flex items-center justify-between rounded-lg border border-[#EACFB2] bg-[#FDF3E7] p-4 text-sm text-[#7A3E1D] shadow-sm animate-in fade-in duration-200" role="alert">
            <p>{resource.error}</p>
            <div className="eh-list-feedback-actions flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={resource.retry}>Try again</Button>
              {query && <Button type="button" variant="outline" size="sm" onClick={() => setSearch({})}>Clear Filters</Button>}
            </div>
          </div>
        )}

        {resource.loading ? (
          <ExtraHoursListSkeleton role={role} />
        ) : !rows.length ? (
          <RequestEmpty title={active ? 'No requests match these filters' : role === 'student' ? 'No approved requests yet' : 'No requests yet'}>
            <p className="text-sm text-muted-foreground">
              {active ? 'Try a different student ID or clear the filters to see all requests.'
                : role === 'student' ? 'Only requests approved by the Coordinator for your student account appear here, including cancelled or refunded history. Pending and rejected requests are not shown.'
                  : role === 'advisor' ? 'Choose New request to select an assigned advising student and get started.'
                    : 'Advisor submissions will appear here for review.'}
            </p>
            {active && <Button variant="outline" onClick={() => setSearch({})}>Clear Filters</Button>}
            {!active && total > 0 && <Button variant="outline" onClick={() => setSearch({})}>Return to first page</Button>}
          </RequestEmpty>
        ) : (
          <section className="eh-request-list" aria-label="Extra-hours requests">
            {role !== 'coordinator' && role !== 'advisor' && (
              <div className="eh-list-table-heading">
                <h2>Requests ({total})</h2>
                <span>Submitted times are in Cairo</span>
              </div>
            )}
            <ExtraHoursRequestsTable rows={rows} role={role} onChanged={resource.retry} />
          </section>
        )}

        <footer className="eh-list-pagination flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {total
              ? `${(page - 1) * pageSize + 1}–${Math.min(
                  page * pageSize,
                  total
                )} of ${total}`
              : '0 requests'}
          </span>

          <nav aria-label="Request pages" className="flex items-center gap-3">
            <span>
              Page {page} of {totalPages}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={resource.loading || page <= 1}
              onClick={() => changePage(page - 1)}
            >
              Previous
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={resource.loading || page >= totalPages}
              onClick={() => changePage(page + 1)}
            >
              Next
            </Button>
          </nav>
        </footer>
      </div>
      </div>
    </section>
  );
}
