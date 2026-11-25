import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AdvisorPageHeader from '../../components/advising/AdvisorPageHeader.jsx';
import { ExtraHoursGuidedCreate } from './ExtraHoursGuidedCreate.jsx';
import { RequestEmpty } from './ExtraHoursUI.jsx';
import { listExtraHours, getExtraHoursOptions } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { ExtraHoursListControls } from './ExtraHoursListControls.jsx';
import { ExtraHoursListSkeleton } from './ExtraHoursListSkeleton.jsx';
import { ExtraHoursRequestsTable } from './ExtraHoursRequestsTable.jsx';

const filterKeys = ['advisorId', 'decision', 'settlementOption', 'settlementStatus'];

export function ExtraHoursList({ role }) {
  const [search, setSearch] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const incomingPrefill = role === 'advisor' ? location.state?.extraHoursPrefill : null;
  const [guidedOpen, setGuidedOpen] = useState(Boolean(incomingPrefill));
  const [guidedPrefill, setGuidedPrefill] = useState(incomingPrefill);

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
  const loader = useCallback(signal => listExtraHours(Object.fromEntries(new URLSearchParams(query)), { signal }), [query]);
  const resource = useExtraHoursResource(loader);
  const optionLoader = useCallback(signal => role === 'coordinator'
    ? getExtraHoursOptions({ signal })
    : Promise.resolve({ data: { advisors: [] } }), [role]);
  const filterOptions = useExtraHoursResource(optionLoader);
  const page = resource.data?.meta.page ?? 1;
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
  const rows = resource.data?.data ?? [];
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
    <section className={`advisor-directory-page guc-redesigned-directory guc-attention-page guc-advising-directory-listing extra-hours-list ${role === 'coordinator' ? 'ceh-coordinator' : ''}`}>
      <AdvisorPageHeader
        eyebrow={`${role.toUpperCase()} PORTAL`}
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
        ) : null}
      />
      {role === 'coordinator' && (
        <ExtraHoursListControls
          search={search}
          dispatch={dispatch}
          advisors={filterOptions.data?.data.advisors}
          loading={filterOptions.loading}
          error={filterOptions.error}
          onRetry={filterOptions.retry}
        />
      )}

      {resource.loading ? <ExtraHoursListSkeleton role={role} /> : resource.error ? (
        <div className="eh-list-feedback" role="alert">
          <p>{resource.error}</p>
          <div className="eh-list-feedback-actions">
            <Button onClick={resource.retry}>Try again</Button>
            {query && <Button variant="outline" onClick={() => setSearch({})}>Clear Filters</Button>}
          </div>
        </div>
      ) : (
        <>
          {!rows.length ? (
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
            <section className="guc-directory-results acl-directory-sheet eh-request-list" aria-label="Extra-hours requests">
              {role !== 'coordinator' && <div className="eh-list-table-heading">
                <h2>Requests ({total})</h2>
                <span>Submitted times are in Cairo</span>
              </div>}
              <ExtraHoursRequestsTable rows={rows} role={role} onChanged={resource.retry} />
              {pagination}
            </section>
          )}
          {!rows.length && pagination}
        </>
      )}
    </section>
  );
}
