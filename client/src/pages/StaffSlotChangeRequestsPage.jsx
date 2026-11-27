import PendingWorkBackLink from "../features/student-management/PendingWorkBackLink.jsx";
import { useMemo, useState } from "react";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySort from "../components/advising/DirectorySort.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";

import { Button } from "../components/ui/button.jsx";
import TableEmptyState from "../components/shared/TableEmptyState.jsx";import { useStaffSlotChangeRequests } from "../features/slot-change-requests/useStaffSlotChangeRequests.js";
import { StaffSlotChangeRequestDetails } from "../features/slot-change-requests/StaffSlotChangeRequestDetails.jsx";

const COMMON_FILTER_FIELDS = [
  ["status", "Request Status", "All Statuses"],
  ["courseCode", "Course", "All Courses"],
  ["dateFrom", "Submitted From", "Select start date"],
  ["dateTo", "Submitted To", "Select end date"],
];

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

const SORT_OPTIONS = [
  { value: "submitted-desc", label: "Submitted Date (Newest)" },
  { value: "submitted-asc", label: "Submitted Date (Oldest)" },
  { value: "student-number", label: "Student number" },
  { value: "name-asc", label: "Student Name (A–Z)" },
  { value: "name-desc", label: "Student Name (Z–A)" },
];

const COMPONENT_LABELS = {
  LECTURE: "Lecture",
  TUTORIAL: "Tutorial",
  LAB: "Lab",
};

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function StaffSlotChangeRequestsPage({ role }) {
  const isCoordinator =
    String(role).toLowerCase() === "coordinator";

  const [selectedRequestId, setSelectedRequestId] = useState(() => { const id = new URLSearchParams(window.location.search).get("requestId"); return isCoordinator && /^[a-f0-9]{24}$/i.test(id ?? "") ? id : null; });

  function openDetails(request) {
    setSelectedRequestId(request.id);
  }

 const requestColumns = [
  {
  key: "studentNumber",
  label: "Student ID",
  render: (request) => (
    <span>{request.studentNumber ?? "—"}</span>
  ),
},
{
  key: "studentName",
  label: "Student Name",
  render: (request) => (
    <button
      type="button"
      className="guc-directory-student-link text-left hover:underline cursor-pointer font-semibold"
      onClick={(event) => {
        event.stopPropagation();
        openDetails(request);
      }}
    >
      {request.studentName ?? "Name unavailable"}
    </button>
  ),
},
  {
    key: "advisorName",
    label: "Advisor",
    render: (request) => (
      <span>{request.advisorName ?? "Unassigned"}</span>
    ),
  },
  {
    key: "courseCode",
    label: "Course",
    render: (request) => (
      <span className="guc-directory-student-identity">
        <strong>
          {request.courseCode ?? "Code unavailable"}
        </strong>

        <small>
          {request.courseName ?? "Name unavailable"}
        </small>
      </span>
    ),
  },
  {
    key: "submittedAt",
    label: "Submitted (Cairo)",
    render: (request) => formatDate(request.submittedAt),
  },
  {
    key: "status",
    label: "Status",
    render: (request) => {
      const isPending = request.status === "PENDING";
      const isApproved = request.status === "APPROVED";
      const isRejected = request.status === "REJECTED";

      const pillClass = isPending
        ? "slot-change-status--pending"
        : isApproved
          ? "slot-change-status--approved"
          : isRejected
            ? "slot-change-status--rejected"
            : "slot-change-status--neutral";

      return (
        <span
          data-request-status={request.status}
          className={`slot-change-status-badge inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${pillClass}`}
        >
          {request.status
            ? request.status.charAt(0) +
              request.status.slice(1).toLowerCase()
            : "Unknown"}
        </span>
      );
    },
  },
];
  const filterFields = isCoordinator
    ? [
        COMMON_FILTER_FIELDS[0],
        ["advisorId", "Advisor", "All Advisors"],
        ...COMMON_FILTER_FIELDS.slice(1),
      ]
    : COMMON_FILTER_FIELDS;

  const [searchInput, setSearchInput] = useState("");
  const [sortBy, setSortBy] = useState("submitted-desc");

  const {
    status,
    data,
    meta,
    error,
    page,
    filters,
    filterError,
    options,
    applyFilters,
    clearFilters,
    setPage,
    refresh,
  } = useStaffSlotChangeRequests(role, searchInput);

  const sortedData = useMemo(() => {
    return [...(data ?? [])].sort((a, b) => {
      if (sortBy === "submitted-asc") {
        return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
      }
      if (sortBy === "student-number") {
        return String(a.studentNumber ?? "").localeCompare(
          String(b.studentNumber ?? ""),
          undefined,
          { numeric: true }
        );
      }
      if (sortBy === "name-asc") {
        return String(a.studentName ?? "").localeCompare(
          String(b.studentName ?? "")
        );
      }
      if (sortBy === "name-desc") {
        return String(b.studentName ?? "").localeCompare(
          String(a.studentName ?? "")
        );
      }
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    });
  }, [data, sortBy]);

  const loading = status === "loading";
  const hasFilters = Object.values(filters).some(Boolean);

  const directoryState = {
    searchInput,
    criteria: filters,
  };

  const directoryOptions = {
    status: STATUS_OPTIONS,
    advisorId: isCoordinator ? options.advisors ?? [] : [],
    courseCode: options.courses ?? [],
  };

  function dispatch(action) {
    switch (action.type) {
      case "searchEdited":
        setSearchInput(action.value);
        break;

      case "searchApplied":
        break;

      case "filtersApplied":
        applyFilters(action.filters);
        break;

      case "criteriaCleared":
        clearFilters();
        break;

      default:
        break;
    }
  }

  function handleClearSearchAndFilters() {
    setSearchInput("");
    clearFilters();
    setPage(1);
  }

  const totalRequests = meta?.total ?? 0;
  const hasCriteria = Boolean(searchInput.trim() || hasFilters);

  return (
    <section className={`space-y-6 ${isCoordinator ? "acl-coordinator-request-footer" : ""}`} aria-label="Slot-Change Requests">
      {isCoordinator && <PendingWorkBackLink />}

      <AdvisorPageHeader
        eyebrow={isCoordinator ? "" : "ADVISOR PORTAL"}
        title="Slot-Change Requests"
        description={
          isCoordinator
            ? "Review and manage slot-change requests from all advising students."
            : "Review and manage slot-change requests from your assigned advising students."
        }
      />

      <div className="guc-advising-directory-listing grid min-w-0 gap-3">
        <div className="guc-directory-filter-panel guc-directory-toolbar flex-wrap">
          <div className="min-w-0 flex-1">
            <DirectorySearch
              id="slot-change"
              state={directoryState}
              dispatch={dispatch}
              placeholder="Search by student ID, name, or course code..."
              ariaLabel="Search slot-change requests"
              maxLength={100}
            />
          </div>

          <DirectoryFilters
            id="slot-change"
            state={directoryState}
            dispatch={dispatch}
            options={directoryOptions}
            fields={filterFields}
            loading={options.loading}
            error={Boolean(options.error)}
          />

          <DirectorySort
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
          />

          {hasCriteria && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearSearchAndFilters}
            >
              Clear all
            </Button>
          )}
        </div>

        {filterError && (
          <div
            role="alert"
            className="slot-change-alert m-5 rounded-lg border p-4 text-sm">
            {filterError}
          </div>
        )}

        {options.error && (
          <div
            role="alert"
           className="slot-change-alert m-5 flex items-center justify-between rounded-lg border p-4 text-sm"
          >
            {options.error}
          </div>
        )}

        {status === "error" && !filterError && (
          <div
            role="alert"
            className="m-5 flex items-center justify-between rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
          >
            <span>{error || "Unable to load slot-change requests."}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refresh}
            >
              Try Again
            </Button>
          </div>
        )}

        <div className="guc-directory-results acl-directory-sheet guc-slot-change-requests-table min-w-0">
          {loading && !filterError ? (
            <MatchedTableSkeleton
              embedded
              rows={isCoordinator ? 10 : 20}
              columns={requestColumns}
              loadingLabel="Loading slot-change requests"
              showPagination={false}
            />
          ) : (
            <TableWithoutCheckboxes
              scrollLabel="Slot-change requests"
              columns={requestColumns}
              rows={sortedData}
              getRowId={(request) => request.id}
              emptyMessage={
                hasCriteria ? (
                  <TableEmptyState
  title="No matching slot-change requests"
  description="No slot-change requests match your current search and filters."
  actionLabel="Clear search and filters"
  onClear={handleClearSearchAndFilters}
/>
                ) : isCoordinator ? (
                  "No slot-change requests have been submitted."
                ) : (
                  "Your assigned advising students have no slot-change requests."
                )
              }
              onRowClick={openDetails}
            />
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-border bg-card px-5 py-4 text-sm text-foreground">
            <span>
              {totalRequests
                ? `${(page - 1) * (isCoordinator ? 10 : 20) + 1}–${Math.min(
                    page * (isCoordinator ? 10 : 20),
                    totalRequests
                  )} of ${totalRequests}`
                : "0 requests"}
            </span>

            <div className="flex items-center gap-3">
              <span>
                Page {page} of {Math.max(1, meta?.totalPages ?? 1)}
              </span>

              <Button
                variant="outline"
                size="sm"
                disabled={loading || page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={loading || page >= (meta?.totalPages ?? 1)}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </footer>
        </div>
      </div>

      {selectedRequestId && (
        <StaffSlotChangeRequestDetails
          key={selectedRequestId}
          requestId={selectedRequestId}
          onChanged={refresh}
          onClose={() => setSelectedRequestId(null)}
        />
      )}
    </section>
  );
}