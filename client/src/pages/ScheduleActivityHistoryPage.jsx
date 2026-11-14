import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ArrowLeft, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import DirectoryFilters from "@/components/advising/DirectoryFilters.jsx";
import DirectorySearch from "@/components/advising/DirectorySearch.jsx";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants.js";

import {
  getScheduleActivityHistory,
  getStudentScheduleActivityHistory,
} from "../api/scheduleActivityHistory.js";

import { exportScheduleActivityHistory } from "../features/schedule-activity-history/exportScheduleActivityHistory.js";
import ScheduleActivityHistoryTable from "../components/ScheduleActivityHistoryTable.jsx";

const HISTORY_FILTER_FIELDS = [
  ["dateFrom", "From date (Cairo)"],
  ["dateTo", "To date (Cairo, inclusive)"],
  ["action", "Action", "All actions"],
];

const HISTORY_FILTER_OPTIONS = {
  action: [
    { value: "PROCESSED", label: "Processed" },
    { value: "REOPENED", label: "Reopened" },
  ],
};

const SEARCH_DELAY_MS = 220;

export default function ScheduleActivityHistoryPage() {
  const { studentId } = useParams();
  const isStudentHistory = Boolean(studentId);

  const [criteria, setCriteria] = useState({});
  const { dateFrom = "", dateTo = "", action = "" } = criteria;
  const [searchInput, setSearchInput] = useState("");
  const search = searchInput.trim();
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
        setLoadedRequestKey(requestKey);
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
        setLoadedRequestKey(requestKey);
        setStatus("error");
      }
    }

    const timer = window.setTimeout(loadHistory, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [studentId, isStudentHistory, action, dateFrom, dateTo, search, page, pageSize, reloadKey, requestKey]);

  const currentStatus = loadedRequestKey === requestKey ? status : "loading";
  const searchLabel = "Search by student ID, staff name or GUC email";

  function updateControls(event) {
    switch (event.type) {
      case "searchEdited":
        setSearchInput(event.value);
        break;
      case "filtersApplied":
        setCriteria(event.filters);
        break;
      case "criteriaCleared":
        setCriteria({});
        break;
      default:
        return;
    }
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
            disabled={currentStatus !== "success" || entries.length === 0}
            onClick={() => exportScheduleActivityHistory(entries)}
          >
            <Download aria-hidden="true" />
            Export current page
          </Button>
        </div>
      </header>

      <section className="guc-directory-controls guc-directory-filter-panel" aria-label="Search and filter schedule activity history">
        <div className="guc-directory-toolbar">
          <DirectorySearch
            id="schedule-history"
            state={{ searchInput }}
            dispatch={updateControls}
            placeholder={searchLabel}
            ariaLabel={searchLabel}
          />
          <DirectoryFilters
            id="schedule-history"
            state={{ criteria }}
            dispatch={updateControls}
            fields={HISTORY_FILTER_FIELDS}
            options={HISTORY_FILTER_OPTIONS}
            restrictDateRange={false}
          />
        </div>
      </section>

      <div className="schedule-history-card schedule-history-results">
        <div className="schedule-history-count">
          <p>
            {currentStatus === "success"
              ? `${meta?.total ?? 0} history entries`
              : "Schedule activity records"}
          </p>
        </div>

        {currentStatus === "loading" && (
          <DirectoryResultsSkeleton
            loadingLabel="Loading schedule activity history"
            columns={["Student ID", "Action", "Version", "Staff member", "GUC email", "Role", "Date & time (Cairo)", "Reopening reason"]}
            showPagination={false}
          />
        )}

        {currentStatus === "error" && (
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

        {currentStatus === "success" && <ScheduleActivityHistoryTable entries={entries} />}

        <div className="schedule-history-footer">
          {currentStatus === "success" && (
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

            {currentStatus === "success" && (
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
