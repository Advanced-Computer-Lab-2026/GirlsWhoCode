import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";

import DirectoryFilters from "@/components/advising/DirectoryFilters.jsx";
import DirectorySearch from "@/components/advising/DirectorySearch.jsx";
import { Button } from "@/components/ui/button";
import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import AdvisorDirectoryPagination from "@/components/advising/AdvisorDirectoryPagination.jsx";

import {
  getScheduleActivityHistory,
  getStudentScheduleActivityHistory,
} from "../api/scheduleActivityHistory.js";

import { exportScheduleActivityHistory } from "../features/schedule-activity-history/exportScheduleActivityHistory.js";
import ScheduleActivityHistoryTable, {
  ScheduleActivityHistorySkeleton,
} from "../components/ScheduleActivityHistoryTable.jsx";

import useViewportPageSize, {
  getEstimatedViewportPageSize,
  isViewportResizeRequest,
} from "../features/shared/useViewportPageSize.js";

import "../features/schedule-activity-history/admin-schedule-history.css";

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
const HISTORY_ROW_HEIGHT = 58;

export default function ScheduleActivityHistoryPage({
  inStudentWorkspace = false,
}) {
  const { studentId } = useParams();
  const workspace = useOutletContext();
  const refined = inStudentWorkspace && workspace?.coordinatorAdvising;
  const isStudentHistory = Boolean(studentId);
  const { state, pathname } = useLocation();

  const isAdminHistory =
    /^\/admin\/(?:students\/[^/]+\/)?schedule-activity-history\/?$/.test(
      pathname,
    );

  const studentLabel = [
    state?.studentName,
    state?.studentNumber,
  ].filter(Boolean).join(" · ");

  const studentDescription = studentLabel
    ? `Processing and reopening history for ${studentLabel}.`
    : "Processing and reopening history for this advising student.";

  const [criteria, setCriteria] = useState({});
  const { dateFrom = "", dateTo = "", action = "" } = criteria;

  const [searchInput, setSearchInput] = useState("");
  const search = searchInput.trim();

  const [page, setPage] = useState(1);
  const isCoordinatorView = pathname.startsWith("/coordinator/");
  const [adaptivePageSize, setPageSize] = useState(() =>
    getEstimatedViewportPageSize(HISTORY_ROW_HEIGHT),
  );
  const pageSize = isCoordinatorView ? 10 : adaptivePageSize;
  const [skeletonRows] = useState(pageSize);
  const resultsRef = useRef(null);
  const [reloadKey, setReloadKey] = useState(0);

  const requestKey = JSON.stringify([
    studentId,
    action,
    dateFrom,
    dateTo,
    search,
    page,
    pageSize,
    reloadKey,
  ]);

  const [loadedRequestKey, setLoadedRequestKey] = useState(null);
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      setError("");

      if (dateFrom && dateTo && dateFrom > dateTo) {
        setEntries([]);
        setMeta(null);
        setError("From date must not be after To date.");
        setLoadedRequestKey(requestKey);
        setStatus("error");
        return;
      }

      const filters = {
        page,
        pageSize,
        action,
        dateFrom,
        dateTo,
        search,
      };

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
  }, [
    studentId,
    isStudentHistory,
    action,
    dateFrom,
    dateTo,
    search,
    page,
    pageSize,
    reloadKey,
    requestKey,
  ]);

  const currentStatus =
    loadedRequestKey === requestKey ? status : "loading";

  const resizing =
    currentStatus === "loading" &&
    status === "success" &&
    isViewportResizeRequest(
      loadedRequestKey,
      requestKey,
      5,
      6,
    );

  useViewportPageSize({
    resultsRef,
    estimatedRowHeight: HISTORY_ROW_HEIGHT,
    enabled: !isCoordinatorView && currentStatus === "success" && entries.length > 0,
    pageSize,
    setPageSize,
    setPage,
  });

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
    <main
      className={`advisor-directory-page guc-redesigned-directory guc-attention-page schedule-history${isAdminHistory ? " admin-schedule-history" : ""}`}
    >
      {isStudentHistory && !inStudentWorkspace && (
        <nav className="student-breadcrumbs" aria-label="Breadcrumb">
          <Link to=".." relative="path">
            {state?.studentName || "Student Details"}
          </Link>

          <span aria-hidden="true">/</span>

          <span aria-current="page">
            Schedule Activity History
          </span>
        </nav>
      )}

      <AdvisorPageHeader
        eyebrow={isAdminHistory ? "ADMINISTRATOR PORTAL" : "COORDINATOR PORTAL"}
        title="Schedule Activity History"
        description={
          isStudentHistory
            ? inStudentWorkspace
              ? "Processing and reopening history for this student."
              : studentDescription
            : "Processing and reopening history for all advising students."
        }
        action={
          <Button
            type="button"
            size="lg"
            disabled={
              currentStatus !== "success" || entries.length === 0
            }
            onClick={() => exportScheduleActivityHistory(entries)}
          >
            Export current page
          </Button>
        }
      />

      <section
        className="guc-directory-controls guc-directory-filter-panel"
        aria-label="Search and filter schedule activity history"
      >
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

      {currentStatus === "loading" && !resizing && (
        <ScheduleActivityHistorySkeleton
          loadingLabel="Loading schedule activity history"
          rows={skeletonRows}
          resultsClassName={
            refined ? "coordinator-advising-results-frame" : ""
          }
          scrollClassName={
            isAdminHistory ? "admin-schedule-history-table-region" : ""
          }
          footerClassName="schedule-history-footer"
          pageButtons={
            meta
              ? Math.min(
                  5,
                  Math.max(1, Math.ceil(meta.total / skeletonRows)),
                ) + 2
              : 7
          }
        />
      )}

      {currentStatus === "error" && (
        <div
          role="alert"
          className="guc-directory-results acl-directory-sheet p-6"
        >
          <p className="text-sm text-destructive">
            {error}
          </p>

          <Button
            type="button"
            variant="outline"
            className="mt-3"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Try again
          </Button>
        </div>
      )}

      {(currentStatus === "success" || resizing) && (
        <section
          ref={resultsRef}
          className={`guc-directory-results acl-directory-sheet${refined ? " coordinator-advising-results-frame" : ""}`}
          aria-label="Schedule activity records"
          aria-busy={resizing || undefined}
          inert={resizing || undefined}
        >
          {isAdminHistory ? (
            <div
              className="admin-schedule-history-table-region"
              role="region"
              aria-label="Schedule activity history table"
              tabIndex={0}
            >
              <ScheduleActivityHistoryTable entries={entries} />
            </div>
          ) : (
            <ScheduleActivityHistoryTable
              entries={entries}
              scrollLabel={
                refined ? "Schedule activity history table" : undefined
              }
            />
          )}

          <div className="schedule-history-footer">
            <AdvisorDirectoryPagination
              page={meta?.page ?? page}
              pageSize={
                resizing
                  ? JSON.parse(loadedRequestKey)[6]
                  : pageSize
              }
              total={meta?.total ?? 0}
              itemLabel={
                refined && meta?.total === 1
                  ? "history entry"
                  : "history entries"
              }
              ariaLabel="Schedule activity history pages"
              onPageChange={setPage}
            />
          </div>
        </section>
      )}
    </main>
  );
}