import SettlementReference from "../features/financial-records/SettlementReference.jsx";

import useViewportPageSize, { getEstimatedViewportPageSize, isViewportResizeRequest } from "../features/shared/useViewportPageSize.js";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import { Button } from "../components/ui/button.jsx";
import RequestStatusBadge from "../components/shared/RequestStatusBadge.jsx";
import "../features/financial-records/admin-financial-records.css";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import { exportExtraHoursFinancialRecords, getAllExtraHoursFinancialRecords } from "../api/extraHours.js";

const SEARCH_DELAY_MS = 220;
const FINANCIAL_ROW_HEIGHT = 58;

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(date);
}

function formatMoney(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toLocaleString("en-GB")} EGP` : "—";
}

function formatEnum(value) {
  if (!value) return "—";
  return String(value)
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

const filterFields = [
  ["dateFrom", "From date (Cairo)"],
  ["dateTo", "To date (Cairo)"],
  ["settlementOption", "Settlement option", "All settlement options"],
  ["status", "Financial status", "All statuses"],
];
const filterOptions = {
  settlementOption: ["WALLET", "PAYMENT_GATEWAY", "NEXT_UNIVERSITY_INSTALLMENT"]
    .map((value) => ({ value, label: formatEnum(value) })),
  status: ["PENDING", "SUCCEEDED", "FAILED", "CANCELLED"]
    .map((value) => ({ value, label: formatEnum(value) })),
};

export default function ExtraHoursFinancialRecordsPage() {
  const location = useLocation();
  const isAdministratorListing = /^\/admin\/extra-hours-financial-records\/?$/.test(location.pathname);
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const isCoordinatorView = location.pathname.startsWith("/coordinator/");
  const [adaptivePageSize, setPageSize] = useState(() =>
    getEstimatedViewportPageSize(FINANCIAL_ROW_HEIGHT),
  );
  const pageSize = isCoordinatorView ? 10 : adaptivePageSize;
  const [skeletonRows] = useState(pageSize);
  const resultsRef = useRef(null);
  const [pagination, setPagination] = useState(null);
  const [params, setParams] = useSearchParams();
  const searchInput = params.get("search") ?? "";
  const search = searchInput.trim();
  const fromDate = params.get("fromDate") ?? "";
  const toDate = params.get("toDate") ?? "";
  const settlementOption = params.get("settlementOption") ?? "";
  const status = params.get("status") ?? "";
  const requestedPage = Number(params.get("page"));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000
    ? requestedPage : 1;

  const [reload, setReload] = useState(0);
  const queryKey = JSON.stringify([page, pageSize, search, fromDate, toDate, settlementOption, status, reload]);
  const [loadedQueryKey, setLoadedQueryKey] = useState(null);
  const loading = loadedQueryKey !== queryKey;
  const [error, setError] = useState("");
  const resizing = loading && !error && pagination !== null
    && isViewportResizeRequest(loadedQueryKey, queryKey, 0, 1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecords() {
      setError("");
      try {
        const result = await getAllExtraHoursFinancialRecords({
          page,
          pageSize,
          search,
          fromDate,
          toDate,
          settlementOption,
          status,
        }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRecords(result.records ?? []);
        setPagination(result.pagination ?? null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setRecords([]);
        setPagination(null);
        setError(err?.message ?? "Failed to load extra-hours financial records.");
      } finally {
        if (!controller.signal.aborted) setLoadedQueryKey(queryKey);
      }
    }

    const timer = window.setTimeout(loadRecords, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, pageSize, search, fromDate, toDate, settlementOption, status, queryKey]);

  const resetPageForResize = useCallback((nextPage) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("page", String(nextPage));
      return next;
    }, { replace: true });
  }, [setParams]);

  useViewportPageSize({
    resultsRef,
    estimatedRowHeight: FINANCIAL_ROW_HEIGHT,
    enabled: !isCoordinatorView && !loading && !error && records.length > 0,
    pageSize,
    setPageSize,
    setPage: resetPageForResize,
  });

  function updateCriteria(action) {
    const next = new URLSearchParams(params);
    next.delete("page");
    const values = {
      searchEdited: { search: action.value },
      filtersApplied: {
        fromDate: action.filters?.dateFrom,
        toDate: action.filters?.dateTo,
        settlementOption: action.filters?.settlementOption,
        status: action.filters?.status,
      },
      criteriaCleared: { fromDate: "", toDate: "", settlementOption: "", status: "" },
    }[action.type];
    if (!values) return;
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setExportError("");
    setParams(next, { replace: true });
  }

  function changePage(nextPage) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next, { replace: true });
  }

  async function handleExport() {
    try {
      setExporting(true);
      setExportError("");
      await exportExtraHoursFinancialRecords({
        search,
        fromDate,
        toDate,
        settlementOption,
        status,
      });
    } catch (err) {
      setExportError(err?.message ?? "Failed to export extra-hours financial records.");
    } finally {
      setExporting(false);
    }
  }

  const detailsPrefix = location.pathname.startsWith("/admin")
    ? "/admin/extra-hours-financial-records"
    : "/coordinator/extra-hours-financial-records";

  const columns = [
    { key: "student", label: "Student", render: ({ student }) => (
      <div className="guc-directory-student-identity">
        <strong>{student?.name ?? "—"}</strong>
      </div>
    ) },
    { key: "studentNumber", label: "Student ID", render: ({ student }) => student?.studentNumber ?? "—" },
    { key: "occurredAt", label: "Date (Cairo)", render: (record) => formatDate(record.occurredAt) },
    { key: "amount", label: "Amount", render: (record) => formatMoney(record.amount) },
    { key: "recordType", label: "Type", render: (record) => formatEnum(record.recordType) },
    { key: "status", label: "Status", render: ({ status }) => (
      <RequestStatusBadge value={status} />
    ) },
    { key: "settlementOption", label: "Settlement", render: (record) => formatEnum(record.settlementOption) },
    { key: "requestNumber", label: "Request No." },
    { key: "reference", label: "Settlement reference", render: (record) => <SettlementReference record={record} /> },
  ];

  const table = (
          <TableWithoutCheckboxes
            columns={columns}
            rows={records}
            emptyMessage="No extra-hours financial records found."
            getRowLabel={(record) => `Open ${formatEnum(record.recordType).toLowerCase().replace("—", "record")} details for ${record.student?.name ?? record.student?.studentNumber ?? "this student"}, ${formatDate(record.occurredAt)}`}
            onRowClick={(record) => navigate({
              pathname: `${detailsPrefix}/${encodeURIComponent(record.id)}`,
              search: location.search,
            })}
          />
  );

  return (
    <main className={`advisor-directory-page guc-redesigned-directory guc-attention-page eh-financial-records${isAdministratorListing ? " admin-financial-records" : ""}`}>
      <AdvisorPageHeader
        eyebrow={isAdministratorListing ? "ADMINISTRATOR PORTAL" : "COORDINATOR PORTAL"}
        title="Extra-Hours Financial Records"
        description="Search by student ID, request number, settlement code, or original reference. Dates use Cairo time."
        action={
          <Button type="button" size="lg" onClick={handleExport} disabled={exporting || loading || Boolean(error)}>
            {exporting ? "Exporting…" : "Export filtered CSV"}
          </Button>
        }
      />

      <section className="guc-directory-controls guc-directory-filter-panel" aria-label="Search and filter financial records">
        <div className="guc-directory-toolbar flex-wrap">
          <DirectorySearch
            id="financial-records"
            state={{ searchInput }}
            dispatch={updateCriteria}
            placeholder="Search by student ID, request number, code, or reference"
            ariaLabel="Search financial records"
          />
          <DirectoryFilters
            id="financial-records"
            state={{ criteria: { dateFrom: fromDate, dateTo: toDate, settlementOption, status } }}
            dispatch={updateCriteria}
            fields={filterFields}
            options={filterOptions}
            restrictDateRange={false}
          />
        </div>
      </section>

      {exportError && <p className="text-destructive" role="alert">{exportError}</p>}

{loading && !resizing && (
  <MatchedTableSkeleton
    loadingLabel="Loading financial records"
    rows={skeletonRows}
    columns={columns.map((column, index) => ({
      ...column,
      skeletonWidth: [
        "18ch", "9ch", "19ch", "9ch", "15ch",
        "11ch", "23ch", "3ch", "14ch"
      ][index],
      skeletonPill: column.key === "status",
    }))}
    scrollClassName={
      isAdministratorListing
        ? "admin-financial-records-scroll"
        : ""
    }
    showPagination={!pagination || pagination.totalPages > 1}
    pageButtons={
      pagination
        ? Math.min(5, pagination.totalPages) + 2
        : 7
    }
  />
      )}

      {!loading && error && (
        <div className="space-y-2 rounded-lg border border-destructive/40 p-4" role="alert">
          <p>{error}</p>
          <Button type="button" variant="outline" onClick={() => setReload((attempt) => attempt + 1)}>Try again</Button>
        </div>
      )}

      {(!loading || resizing) && !error && (
        <section ref={resultsRef} className="guc-directory-results acl-directory-sheet" aria-label="Financial records" aria-busy={resizing || undefined} inert={resizing || undefined}>
          {isAdministratorListing ? (
            <div className="admin-financial-records-scroll" role="region" aria-label="Financial records table" tabIndex={0}>
              {table}
            </div>
          ) : table}

          {pagination?.totalPages > 1 && (
            <AdvisorDirectoryPagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              total={pagination.total}
              itemLabel="records"
              ariaLabel="Financial record pages"
              onPageChange={changePage}
            />
          )}
        </section>
      )}
    </main>
  );
}
