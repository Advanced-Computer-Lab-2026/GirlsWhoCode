

import { useState } from "react";
import { Eye, RefreshCw } from "lucide-react";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { Button } from "../components/ui/button.jsx";

import {
  useStaffSlotChangeRequests,
} from "../features/slot-change-requests/useStaffSlotChangeRequests.js";

import {
  StaffSlotChangeRequestDetails,
} from "../features/slot-change-requests/StaffSlotChangeRequestDetails.jsx";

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

function RequestStatus({ value }) {
  const styles = {
    PENDING: "bg-[#FFF3D7] text-[#B45309]",
    APPROVED: "bg-[#EAF3ED] text-[#2D5A43]",
    REJECTED: "bg-[#FDE8E8] text-[#9B2226]",
    WITHDRAWN: "bg-[#EADACD] text-[#52494B]",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[value] ?? "bg-[#EADACD] text-[#52494B]"
      }`}
    >
      {value
        ? value.charAt(0) + value.slice(1).toLowerCase()
        : "Unknown"}
    </span>
  );
}

const REQUEST_COLUMNS = [
  {
    key: "studentNumber",
    label: "Student ID",
    render: (request) => (
      <strong className="guc-reference-student-number">
        {request.studentNumber ?? "—"}
      </strong>
    ),
  },
  {
    key: "studentName",
    label: "Student",
    render: (request) => (
      <span className="guc-directory-student-identity">
        <span className="guc-directory-student-link">
          {request.studentName ?? "Name unavailable"}
        </span>
      </span>
    ),
  },
  {
    key: "advisorName",
    label: "Advisor",
    render: (request) => (
      <span>
        {request.advisorName ?? "Unassigned"}
      </span>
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
    key: "componentType",
    label: "Component",
    render: (request) => (
      <span>
        {COMPONENT_LABELS[request.componentType] ??
          request.componentType ??
          "—"}
      </span>
    ),
  },
  {
    key: "submittedAt",
    label: "Submitted (Cairo)",
    render: (request) =>
      formatDate(request.submittedAt),
  },
  {
    key: "status",
    label: "Status",
    render: (request) => (
      <RequestStatus value={request.status} />
    ),
  },
];

export default function StaffSlotChangeRequestsPage({
  role,
}) {
  const isCoordinator =
    String(role).toLowerCase() === "coordinator";

  const filterFields = isCoordinator
    ? [
        COMMON_FILTER_FIELDS[0],
        ["advisorId", "Advisor", "All Advisors"],
        ...COMMON_FILTER_FIELDS.slice(1),
      ]
    : COMMON_FILTER_FIELDS;

  const [searchInput, setSearchInput] =
    useState("");

  const [selectedRequestId, setSelectedRequestId] =
    useState(null);

  const {
    status,
    data,
    meta,
    error,
    page,
    search,
    filters,
    filterError,
    options,
    applyFilters,
    clearFilters,
    setPage,
    refresh,
  } = useStaffSlotChangeRequests(
    role,
    searchInput
  );

  const loading = status === "loading";

  const hasFilters =
    Object.values(filters).some(Boolean);

  const directoryState = {
    searchInput,
    criteria: filters,
  };

  const directoryOptions = {
    status: STATUS_OPTIONS,
    advisorId: isCoordinator
      ? options.advisors ?? []
      : [],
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

  function openDetails(request) {
    setSelectedRequestId(request.id);
  }

  function handleClearSearchAndFilters() {
    setSearchInput("");
    clearFilters();
    setPage(1);
  }

  const totalRequests = meta?.total ?? 0;

  const hasCriteria = Boolean(searchInput.trim() || hasFilters);

  return (
    <section
      className="space-y-6"
      aria-labelledby="slot-change-heading"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow={
          isCoordinator
            ? "COORDINATOR PORTAL"
            : "ADVISOR PORTAL"
        }
        title="Slot-Change Requests"
        description={
          isCoordinator
            ? "Review and manage slot-change requests from all advising students."
            : "Review and manage slot-change requests from your assigned advising students."
        }
        action={
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={refresh}
            className="gap-1.5"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      {/* REQUESTS PANEL */}
      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        {/* SEARCH AND FILTERS */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#EADACD] px-5 py-4">
          <div className="min-w-[240px] flex-1">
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

        {/* ERROR MESSAGES */}
        {filterError && (
          <div
            role="alert"
            className="m-5 rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
          >
            {filterError}
          </div>
        )}

        {options.error && (
          <div
            role="alert"
            className="m-5 rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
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

        {/* TABLE CONTENT */}
        {loading && !filterError ? (
          <DirectoryResultsSkeleton rows={6} />
        ) : (
          <TableWithoutCheckboxes
            columns={REQUEST_COLUMNS}
            rows={data}
            getRowId={(request) => request.id}
            emptyMessage={
              hasCriteria ? (
                <FilterResetEmptyState
                  title="No slot-change requests found"
                  description="No slot-change requests matched your search query or filter criteria."
                  onReset={handleClearSearchAndFilters}
                />
              ) : (
                isCoordinator
                  ? "No slot-change requests have been submitted."
                  : "Your assigned advising students have no slot-change requests."
              )
            }
            onRowClick={openDetails}
            renderActions={(request) => (
              <Button
                type="button"
                size="sm"
                variant={request.status === "PENDING" ? "default" : "outline"}
                className="gap-1.5"
                onClick={(event) => {
                  event.stopPropagation();
                  openDetails(request);
                }}
              >
                <Eye className="size-3.5" />
                {request.status === "PENDING" ? "Review & Decide" : "View Details"}
              </Button>
            )}
          />
        )}

        {/* PAGINATION FOOTER */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {totalRequests
              ? `${(page - 1) * 20 + 1}–${Math.min(
                  page * 20,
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

      {/* DETAILS / DECISION MODAL */}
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
