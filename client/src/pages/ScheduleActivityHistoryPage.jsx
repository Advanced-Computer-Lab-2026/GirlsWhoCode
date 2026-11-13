
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ArrowLeft, ChevronLeft, ChevronRight, Download, RefreshCw } from "lucide-react";
import DirectorySearch from "@/components/advising/DirectorySearch.jsx";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants.js";

import {
  getScheduleActivityHistory,
  getStudentScheduleActivityHistory,
} from "../api/scheduleActivityHistory.js";

import { exportScheduleActivityHistory } from "../features/schedule-activity-history/exportScheduleActivityHistory.js";
import ScheduleActivityHistoryTable from "../components/ScheduleActivityHistoryTable.jsx";

export default function ScheduleActivityHistoryPage() {
  const { studentId } = useParams();
  const isStudentHistory = Boolean(studentId);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reloadKey, setReloadKey] = useState(0);

  const requestKey = JSON.stringify([studentId, action, dateFrom, dateTo, search, page, pageSize, reloadKey]);
  const [loadedRequestKey, setLoadedRequestKey] = useState(null);
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      setStatus("loading");
      setError("");

      if (dateFrom && dateTo && dateFrom > dateTo) {
        setEntries([]);
        setMeta(null);
        setError("From date must not be after To date.");
        setStatus("error");
        return;
      }
      const filters = { page, pageSize, action, dateFrom, dateTo, search };

      try {
        const result = isStudentHistory
          ? await getStudentScheduleActivityHistory(
              studentId,
              filters,
              { signal: controller.signal },
            )
          : await getScheduleActivityHistory(
              filters,
              { signal: controller.signal },
            );

        if (controller.signal.aborted) return;

        setLoadedRequestKey(requestKey);
        setEntries(result.data ?? []);
        setMeta(result.meta ?? null);
        setStatus("success");
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setEntries([]);
        setMeta(null);
        setError(
          requestError.response?.data?.error?.message ??
            requestError.message ??
            "Unable to load schedule history.",
        );
        setStatus("error");
      }
    }

    loadHistory();

    return () => controller.abort();
  }, [studentId, isStudentHistory, action, dateFrom, dateTo, search, page, pageSize, reloadKey, requestKey]);

  const searchLabel = "Search by student ID, staff name or GUC email";

  function updateSearch(event) {
    if (event.type === "searchEdited") {
      setSearchInput(event.value);
    } else if (event.type === "searchApplied") {
      setSearch(searchInput.trim());
      setPage(1);
    }
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setAction("");
    setPage(1);
  }

  return (
    <section className="schedule-history">
      {isStudentHistory && (
        <Link
          to=".."
          relative="path"
          className={buttonVariants({ variant: "outline", className: "schedule-history-back" })}
        >
          <ArrowLeft aria-hidden="true" />
          Back to student details
        </Link>
      )}
      <header className="schedule-history-header">
        <div>
          <h1 className="schedule-history-title">
            Schedule Activity History
          </h1>

          <p className="schedule-history-description">
            {isStudentHistory
              ? "Processing and reopening history for this advising student."
              : "Processing and reopening history for all advising students."}
          </p>
        </div>

        <div className="schedule-history-actions">
          <Button
            type="button"
            className="schedule-history-primary"
            disabled={status !== "success" || loadedRequestKey !== requestKey || entries.length === 0}
            onClick={() => exportScheduleActivityHistory(entries)}
          >
            <Download aria-hidden="true" />
            Export current page
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            <RefreshCw aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      <div className="schedule-history-card schedule-history-controls">
        <DirectorySearch
          id="schedule-history"
          state={{ searchInput }}
          dispatch={updateSearch}
          placeholder={searchLabel}
          ariaLabel={searchLabel}
          submitAction={
            <Button type="submit" className="schedule-history-primary">Search</Button>
          }
        />

        <div className="schedule-history-filters">
          <label className="flex flex-col gap-2 text-sm font-medium">
            From date (Cairo)
            <input type="date" className="schedule-history-input" value={dateFrom}
              max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            To date (Cairo, inclusive)
            <input type="date" className="schedule-history-input" value={dateTo}
              min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            Action
            <select
              className="schedule-history-input"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All actions</option>
              <option value="PROCESSED">Processed</option>
              <option value="REOPENED">Reopened</option>
            </select>
          </label>
          <Button type="button" variant="outline" className="schedule-history-clear" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </div>

      <div className="schedule-history-card schedule-history-results">
        <div className="schedule-history-count">
          <p>
            {status === "success"
              ? `${meta?.total ?? 0} history entries`
              : "Schedule activity records"}
          </p>
        </div>

        {status === "loading" && (
          <p role="status" className="p-8 text-center text-muted-foreground">
            Loading history...
          </p>
        )}

        {status === "error" && (
          <div role="alert" className="p-6">
            <p className="text-sm text-destructive">{error}</p>

            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Try Again
            </Button>
          </div>
        )}

        {status === "success" && <ScheduleActivityHistoryTable entries={entries} />}

        <div className="schedule-history-footer">
          {status === "success" && (
            <p>Page {meta?.page ?? page} of {Math.max(meta?.totalPages ?? 0, 1)}</p>
          )}

          <div className="schedule-history-pagination">
            <label className="flex items-center gap-2">
              Rows per page
              <select
                className="schedule-history-input"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>

            {status === "success" && (
              <nav aria-label="History pages" className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= (meta?.totalPages ?? 0)}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                  <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
