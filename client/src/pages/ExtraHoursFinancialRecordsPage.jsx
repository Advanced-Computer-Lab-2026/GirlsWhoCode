import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { RequestHeader, RequestBadge } from "../features/extra-hours/ExtraHoursUI.jsx";
import { Button } from "../components/ui/button.jsx";
import { buttonVariants } from "../components/ui/button-variants.js";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import { exportExtraHoursFinancialRecords, getAllExtraHoursFinancialRecords } from "../api/extraHours.js";

const PAGE_SIZE = 20;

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

const inputStyle = {
  width: "100%",
  padding: "0.75rem",
  border: "1px solid var(--border)",
  borderRadius: "8px",
  boxSizing: "border-box",
  background: "var(--card)",
  color: "var(--foreground)",
};

export default function ExtraHoursFinancialRecordsPage() {
  const location = useLocation();
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [fromDateInput, setFromDateInput] = useState("");
  const [toDateInput, setToDateInput] = useState("");
  const [settlementInput, setSettlementInput] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [settlementOption, setSettlementOption] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRecords() {
      setLoading(true);
      setError("");
      try {
        const result = await getAllExtraHoursFinancialRecords({
          page,
          pageSize: PAGE_SIZE,
          search,
          fromDate,
          toDate,
          settlementOption,
          status,
        });
        if (cancelled) return;
        setRecords(result.records ?? []);
        setPagination(result.pagination ?? null);
      } catch (err) {
        if (cancelled) return;
        setRecords([]);
        setPagination(null);
        setError(err?.message ?? "Failed to load extra-hours financial records.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadRecords();
    return () => { cancelled = true; };
  }, [page, search, fromDate, toDate, settlementOption, status]);

  function applyFilters(event) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
    setFromDate(fromDateInput);
    setToDate(toDateInput);
    setSettlementOption(settlementInput);
    setStatus(statusInput);
  }

  function clearFilters() {
    setSearchInput("");
    setFromDateInput("");
    setToDateInput("");
    setSettlementInput("");
    setStatusInput("");
    setSearch("");
    setFromDate("");
    setToDate("");
    setSettlementOption("");
    setStatus("");
    setPage(1);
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

  const hasActiveFilters = Boolean(
    search || fromDate || toDate || settlementOption || status ||
    searchInput || fromDateInput || toDateInput || settlementInput || statusInput
  );

  const detailsPrefix = location.pathname.startsWith("/admin")
    ? "/admin/extra-hours-financial-records"
    : "/coordinator/extra-hours-financial-records";

  const columns = [
    { key: "occurredAt", label: "Date", render: (record) => formatDate(record.occurredAt) },
    { key: "student", label: "Student", render: (record) => (
      <div className="eh-financial-student">
        <strong>{record.student?.name ?? "—"}</strong>
        <span>{record.student?.email ?? "—"}</span>
      </div>
    ) },
    { key: "studentNumber", label: "Student Number", render: (record) => record.student?.studentNumber ?? "—" },
    { key: "extraHoursRequestId", label: "Request ID", render: (record) => (
      <span className="eh-financial-reference" title={record.extraHoursRequestId ?? undefined}>
        {record.extraHoursRequestId ?? "—"}
      </span>
    ) },
    { key: "recordType", label: "Type", render: (record) => formatEnum(record.recordType) },
    { key: "status", label: "Status", render: (record) => (
      <span className="eh-financial-status"><RequestBadge value={record.status?.toLowerCase()} /></span>
    ) },
    { key: "settlementOption", label: "Settlement", render: (record) => formatEnum(record.settlementOption) },
    { key: "amount", label: "Amount", render: (record) => formatMoney(record.amount) },
    { key: "transactionReference", label: "Transaction Reference", render: (record) => (
      <span className="eh-financial-reference" title={record.transactionReference ?? undefined}>
        {record.transactionReference ?? "—"}
      </span>
    ) },
    { key: "deferredChargeReference", label: "Deferred Charge Reference", render: (record) => (
      <span className="eh-financial-reference" title={record.deferredChargeReference ?? undefined}>
        {record.deferredChargeReference ?? "—"}
      </span>
    ) },
  ];

  return (
    <main className="extra-hours eh-financial eh-financial-records space-y-4">
      <div className="eh-financial-content" style={{ width: "100%", minWidth: 0 }}>
        <RequestHeader
          title="Extra-Hours Financial Records"
          subtitle="View extra-hours payment, deferred-charge, refund, and cancellation records for all students."
        />

        <form className="eh-financial-filter-form" onSubmit={applyFilters}>
          <div className="eh-financial-filter-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))", gap: "0.75rem" }}>
            <label className="eh-filter-field">
              <span>Search student, request or reference</span>
              <input type="search" aria-label="Search student, request or reference"
                value={searchInput} onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search student / request / reference" style={inputStyle} />
            </label>
            <label className="eh-filter-field">
              <span>From date</span>
              <input type="date" aria-label="From date" value={fromDateInput}
                onChange={(event) => setFromDateInput(event.target.value)} style={inputStyle} />
            </label>
            <label className="eh-filter-field">
              <span>To date</span>
              <input type="date" aria-label="To date" value={toDateInput}
                onChange={(event) => setToDateInput(event.target.value)} style={inputStyle} />
            </label>
            <label className="eh-filter-field">
              <span>Settlement option</span>
              <select aria-label="Settlement option" value={settlementInput}
                onChange={(event) => setSettlementInput(event.target.value)} style={inputStyle}>
                <option value="">All settlement options</option>
                <option value="WALLET">Wallet</option>
                <option value="PAYMENT_GATEWAY">Payment Gateway</option>
                <option value="NEXT_UNIVERSITY_INSTALLMENT">Next University Installment</option>
              </select>
            </label>
            <label className="eh-filter-field">
              <span>Financial status</span>
              <select aria-label="Financial status" value={statusInput}
                onChange={(event) => setStatusInput(event.target.value)} style={inputStyle}>
                <option value="">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="SUCCEEDED">Succeeded</option>
                <option value="FAILED">Failed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </label>
          </div>
          <div className="eh-financial-filter-actions" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.75rem" }}>
            <Button type="submit">Apply Filters</Button>
            {hasActiveFilters && <Button variant="outline" type="button" onClick={clearFilters}>Clear Filters</Button>}
            <Button variant="outline" type="button" onClick={handleExport} disabled={exporting}>
              {exporting ? "Exporting..." : "Export CSV"}
            </Button>
          </div>
        </form>

        {exportError && <div className="eh-financial-error" role="alert">{exportError}</div>}

        {loading && <p role="status">Loading financial records...</p>}
        {!loading && error && <div className="eh-financial-error" role="alert">{error}</div>}

        {!loading && !error && (
          <>
            <section className="eh-financial-results" aria-label="Financial records" style={{ width: "100%", minWidth: 0, overflowX: "auto" }}>
              <TableWithoutCheckboxes
                columns={columns}
                rows={records}
                getRowId={(record) => record.id}
                emptyMessage="No extra-hours financial records found."
                renderActions={(record) => (
                  <Link className={`${buttonVariants({ variant: "outline", size: "sm" })} eh-financial-view-link`}
                    to={`${detailsPrefix}/${record.id}`}>View Details</Link>
                )}
              />
            </section>

            {pagination && pagination.totalPages > 1 && (
              <nav className="eh-financial-pagination" aria-label="Financial record pages">
                <Button variant="outline" type="button" disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <Button variant="outline" type="button" disabled={page >= pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}>Next</Button>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
