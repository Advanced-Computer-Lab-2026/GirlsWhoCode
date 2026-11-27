
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/button.jsx';
import { StudentExtraHoursTable, studentExtraHoursColumns } from '../features/extra-hours/StudentExtraHoursTable.jsx';
import MatchedTableSkeleton from '../components/shared/MatchedTableSkeleton.jsx';
import DirectorySearch from '../components/advising/DirectorySearch.jsx';
import DirectoryFilters from '../components/advising/DirectoryFilters.jsx';
import DirectorySort from '../components/advising/DirectorySort.jsx';
import { requestHistoryFields, requestHistoryOptions, requestHistorySortOptions, selectRequestHistory } from '../features/extra-hours/studentRequestHistory.js';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import { StudentExtraHoursSidePanel } from '../features/extra-hours/StudentExtraHoursSidePanel.jsx';
import { getStudentExtraHours } from '../api/studentExtraHours.js';
import useViewportPageSize, { getEstimatedViewportPageSize } from '../features/shared/useViewportPageSize.js';
import '../features/extra-hours/student-extra-hours-ledger.css';

export const ExtraHoursRequestList = StudentExtraHoursTable;

// First estimate only; useViewportPageSize then measures the rendered row.
// Measured loaded row height (two-line request and status cells).
const EXTRA_HOURS_ROW_ESTIMATE = 59;
// Request and status cells are two lines when loaded; the placeholders match.
const extraHoursSkeletonColumns = studentExtraHoursColumns.map((column) => (
  column.key === 'request' || column.key === 'outcome' ? { ...column, skeletonLines: 2 } : column
));
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);

export default function StudentExtraHoursPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [returningPaymentId, setReturningPaymentId] = useState(null);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(() => {
    const id = searchParams.get('request');
    return id && /^[a-f\d]{24}$/i.test(id) ? id : null;
  });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [criteria, setCriteria] = useState({});
  const [sort, setSort] = useState('date-desc');
  const [historyMode, setHistoryMode] = useState(false);
  const hasCriteria = Boolean(search.trim()) || Object.values(criteria).some(Boolean) || sort !== 'date-desc';
  function updateCriteria(action) {
    if (!['searchEdited', 'filtersApplied', 'criteriaCleared'].includes(action.type)) return;
    if (action.type === 'searchEdited') setSearch(action.value);
    if (action.type === 'filtersApplied') setCriteria(action.filters ?? {});
    if (action.type === 'criteriaCleared') setCriteria({});
    setHistoryMode(true);
    setPage(1);
  }
  function changeSort(value) { setSort(value); setHistoryMode(true); setPage(1); }

  const [pageSize, setPageSize] = useState(() => getEstimatedViewportPageSize(EXTRA_HOURS_ROW_ESTIMATE));
  const resultsRef = useRef(null);
  // The API serves fixed-size pages. Cache them and slice to the viewport size,
  // so resizing re-slices loaded rows instead of refetching or flashing a skeleton.
  const [store, setStore] = useState({ attempt: null, serverPageSize: null, total: 0, pages: {}, failure: null });
  const location = useLocation();
  // Wallet & Payments deep-links a ledger row to its request drawer.
  // The drawer loads by ID, so the request need not be on the current page.
  const [deepLink] = useState(() => {
    const id = searchParams.get('request');
    if (!id || !/^[a-f\d]{24}$/i.test(id)) return null;
    const returnTo = location.state?.returnTo;
    return {
      id,
      tab: searchParams.get('tab') === 'history' ? 'history' : 'overview',
      returnTo: typeof returnTo === 'string' && returnTo.startsWith('/student/wallet') ? returnTo : null,
    };
  });
  const [initialTab, setInitialTab] = useState(deepLink?.tab ?? 'overview');
  const [walletReturn, setWalletReturn] = useState(deepLink?.returnTo ?? null);

  useEffect(() => {
    if (!searchParams.has('request') && !searchParams.has('tab')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('request');
    next.delete('tab');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Stripe returns here rather than to the old standalone Pay Now route.
  // The request ID is only navigation state; the payment service verifies ownership and settlement.
  useEffect(() => {
    const id = searchParams.get('paymentReturn');
    if (!id) return;
    const next = new URLSearchParams(searchParams);
    next.delete('paymentReturn');
    setSearchParams(next, { replace: true });
    if (!/^[a-f\d]{24}$/i.test(id)) return;
    setReturningPaymentId(id);
    setSelectedId(id);
  }, [searchParams, setSearchParams]);

  const serverPageSize = store.serverPageSize;
  const lastServerPage = serverPageSize ? Math.max(1, Math.ceil(store.total / serverPageSize)) : 1;
  const defaultPage = Math.min(page, Math.max(1, Math.ceil(store.total / pageSize)));
  const firstIndex = (defaultPage - 1) * pageSize;
  const firstServerPage = serverPageSize ? Math.floor(firstIndex / serverPageSize) + 1 : 1;
  const wanted = serverPageSize
    ? range(firstServerPage, Math.min(lastServerPage, Math.ceil((firstIndex + pageSize) / serverPageSize))) : [1];
  const allPages = range(1, lastServerPage);
  const stale = store.attempt !== attempt;
  const failed = store.failure?.key === `${attempt}`;
  const targetPages = historyMode ? allPages : wanted;
  // Refresh from page one in history mode to discover the current total before loading remaining pages.
  const toFetch = failed ? [] : !serverPageSize ? [1] : stale ? (historyMode ? [1] : wanted) : targetPages.filter(number => !store.pages[number]).slice(0, 4);
  const fetchKey = toFetch.join(',');

  useEffect(() => {
    if (!fetchKey) return;
    const controller = new AbortController();
    const numbers = fetchKey.split(',').map(Number);
    Promise.all(numbers.map(number => getStudentExtraHours({ page: number, signal: controller.signal }))).then(responses => {
      if (controller.signal.aborted) return;
      setStore(previous => {
        // A refresh replaces cached pages; otherwise newly loaded pages are added.
        const pages = previous.attempt === attempt ? { ...previous.pages } : {};
        responses.forEach((response, index) => { pages[numbers[index]] = response.items; });
        const latest = responses[responses.length - 1];
        return { attempt, serverPageSize: latest.pageSize, total: latest.total, pages, failure: null };
      });
    }).catch(error => {
      if (controller.signal.aborted) return;
      setStore(previous => ({ ...previous, failure: {
        key: `${attempt}`,
        message: error.response?.data?.error?.message || 'Unable to load your Extra Hours requests. Please try again.',
      } }));
    });
    return () => controller.abort();
  }, [fetchKey, attempt]);

  const available = [];
  for (const number of wanted) { if (!store.pages[number]) break; available.push(number); }
  const complete = available.length === wanted.length;
  const fullHistoryReady = !stale && Boolean(serverPageSize) && allPages.every(number => Array.isArray(store.pages[number]));
  const historyItems = useMemo(() => Object.values(store.pages).flat(), [store.pages]);
  const filterOptions = useMemo(() => requestHistoryOptions(historyItems), [historyItems]);
  const filtered = useMemo(() => selectRequestHistory(historyItems, search, criteria, sort), [historyItems, search, criteria, sort]);
  const effectivePage = hasCriteria ? Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) : defaultPage;
  const offset = serverPageSize ? firstIndex - (firstServerPage - 1) * serverPageSize : 0;
  const items = hasCriteria ? filtered.slice((effectivePage - 1) * pageSize, effectivePage * pageSize)
    : available.flatMap(number => store.pages[number]).slice(offset, offset + pageSize);
  const loading = !failed && (hasCriteria ? !fullHistoryReady : !available.length);
  const busy = !failed && (loading || Boolean(fetchKey));
  const data = !loading && !(failed && (hasCriteria || !complete)) ? { items, total: hasCriteria ? filtered.length : store.total } : null;
  useEffect(() => { if (data && effectivePage !== page) setPage(effectivePage); }, [data, effectivePage, page]);

  // Same hook as Wallet: measures the rendered header, row and pagination
  // footer, and only recalculates when the viewport changes.
  useViewportPageSize({ resultsRef, enabled: page === 1 && !loading && !failed && items.length > 0,
    pageSize, setPageSize, setPage });

  function handleRequestUpdated(update) {
    // The backend has confirmed settlement: reflect that result immediately.
    // Refetch afterwards, since the server remains authoritative.
    if (update?.requestId && update?.settlementStatus) {
      setStore(previous => ({
        ...previous,
        pages: Object.fromEntries(Object.entries(previous.pages).map(([number, rows]) => [number,
          rows.map(item => item.requestId === update.requestId
            ? { ...item, settlementStatus: update.settlementStatus.toUpperCase() }
            : item)])),
      }));
    }
    setAttempt(value => value + 1);
  }

  // Returning to an already-mounted page must not leave old financial statuses visible.
  useEffect(() => {
    const refresh = () => setAttempt(value => value + 1);
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  function changePage(nextPage) {
    setSelectedId(null);
    setPage(nextPage);
  }

  return <section className="eh-student-workspace" aria-busy={busy}>
    <header className="eh-student-workspace-header">
      <h1>Extra Hours</h1>
    </header>

    <section className="guc-directory-controls guc-directory-filter-panel mt-4" aria-label="Search and filter Extra Hours requests">
      <div className="guc-directory-toolbar flex-wrap">
        <DirectorySearch id="extra-hours-history" state={{ searchInput: search }} dispatch={updateCriteria}
          maxLength={100} placeholder="Search course or request reference" ariaLabel="Search your Extra Hours requests" />
        <DirectoryFilters id="extra-hours-history" state={{ criteria }} dispatch={updateCriteria}
          fields={requestHistoryFields} options={filterOptions} onOpen={() => setHistoryMode(true)}
          loading={historyMode && !fullHistoryReady && !failed} disabled={!fullHistoryReady}
          error={historyMode && failed} onRetry={() => setAttempt(value => value + 1)} />
        <DirectorySort value={sort} onChange={changeSort} options={requestHistorySortOptions} />
      </div>
    </section>
    <div className="eh-student-list-workspace">
        <section ref={resultsRef} className="guc-directory-results acl-directory-sheet" aria-label="Extra Hours results">
        {loading ? <MatchedTableSkeleton embedded loadingLabel="Loading your Extra Hours requests" columns={extraHoursSkeletonColumns} rows={pageSize} tableClassName="eh-student-ledger-table" scrollClassName="eh-student-ledger acl-directory-table-scroll" />
          : !data ? <div role="alert" className="eh-student-workspace-feedback">
              <p>{store.failure?.message}</p>
              <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Try again</Button>
            </div>
          : <StudentExtraHoursTable items={data.items} onOpenDetails={setSelectedId} selectedId={selectedId} emptyMessage={hasCriteria ? <div className="space-y-2"><p>No matching requests.</p><Button type="button" variant="outline" onClick={() => { setSearch(''); setCriteria({}); setSort('date-desc'); setPage(1); }}>Clear search and filters</Button></div> : undefined} />}
        {failed && data && <div role="alert" className="eh-student-workspace-feedback"><p>{store.failure?.message}</p><Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Try again</Button></div>}

        {data && data.total > 0 && <AdvisorDirectoryPagination
          page={effectivePage} pageSize={pageSize} total={data.total}
          itemLabel="requests" ariaLabel="Extra Hours pages" onPageChange={changePage}
        />}
        </section>
    </div>
    <StudentExtraHoursSidePanel requestId={selectedId}
      initialPaymentStep={selectedId === returningPaymentId ? 'wallet' : 'details'}
      initialTab={initialTab} returnTo={walletReturn}
      onClose={() => { setSelectedId(null); setReturningPaymentId(null); setInitialTab('overview'); setWalletReturn(null); }}
      onRequestUpdated={handleRequestUpdated} />
  </section>;
}
