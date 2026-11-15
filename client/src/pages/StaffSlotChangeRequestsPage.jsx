import { useState } from "react";
import { Eye } from "lucide-react";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { Button } from "../components/ui/button.jsx";

import {
  useStaffSlotChangeRequests,
} from "../features/slot-change-requests/useStaffSlotChangeRequests.js";

import {
  StaffSlotChangeRequestDetails,
} from "../features/slot-change-requests/StaffSlotChangeRequestDetails.jsx";

// Filters supported by the reusable DirectoryFilters component.
const FILTER_FIELDS = [
  ["status", "Request Status", "All Statuses"],
  ["advisorId", "Advisor", "All Advisors"],
];

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

const STATUS_STYLES = {
  PENDING: "bg-[#FFF3D7] text-[#B45309]",
  APPROVED: "bg-[#EAF3ED] text-[#2D5A43]",
  REJECTED: "bg-[#FDE8E8] text-[#9B2226]",
  WITHDRAWN: "bg-[#E8EDF2] text-[#475D76]",
};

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
  const label = value
    ? value.charAt(0) + value.slice(1).toLowerCase()
    : "Unknown";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        STATUS_STYLES[value] ??
        "bg-[#E8EDF2] text-[#475D76]"
      }`}
    >
      {label}
    </span>
  );
}

// Columns used by the reusable TableWithoutCheckboxes.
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
    render: (request) => formatDate(request.submittedAt),
  },
  {
    key: "status",
    label: "Status",
    render: (request) => (
      <RequestStatus value={request.status} />
    ),
  },
];

export default function StaffSlotChangeRequestsPage({ role }) {
  const [searchInput, setSearchInput] = useState("");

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
    setFilter,
    clearFilters,
    setPage,
    refresh,
  } = useStaffSlotChangeRequests(role, searchInput);

  const loading = status === "loading";

  const hasFilters = Object.values(filters).some(Boolean);

  // Adapt the existing slot-change state to the
  // interface expected by the reusable components.
  const directoryState = {
    searchInput,
    criteria: filters,
  };

  const directoryOptions = {
    status: STATUS_OPTIONS,
    advisorId: options.advisors ?? [],
  };

  // Connect DirectorySearch and DirectoryFilters
  // to the existing slot-change request hook.
  function dispatch(action) {
    switch (action.type) {
      case "searchEdited":
        setSearchInput(action.value);
        break;

      case "searchApplied":
        // Search already updates automatically.
        break;

      case "filtersApplied":
        setFilter("status", action.filters.status ?? "");
        setFilter(
          "advisorId",
          action.filters.advisorId ?? ""
        );
        break;

      case "criteriaCleared":
        // Clear the dropdown filters.
        setFilter("status", "");
        setFilter("advisorId", "");
        break;

      default:
        break;
    }
  }

  function openDetails(request) {
    setSelectedRequestId(request.id);
  }

  const totalRequests = meta?.total ?? 0;

  return (
    <main className="advisor-directory-page guc-redesigned-directory guc-attention-page space-y-6">

      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow={
          role === "advisor"
            ? "ADVISOR PORTAL"
            : "COORDINATOR PORTAL"
        }
        title="Slot-Change Requests"
        description={
          role === "advisor"
            ? "Review and manage slot-change requests from your assigned advising students."
            : "Review and manage slot-change requests from all advising students."
        }
      />

      {/* SEARCH AND FILTER TOOLBAR */}
      <section
        aria-label="Search and filter slot-change requests"
        className="guc-directory-filter-panel"
      >
        <div className="guc-directory-toolbar">
          <DirectorySearch
            id="slot-change"
            state={directoryState}
            dispatch={dispatch}
            placeholder="Search by student ID, name, or course code..."
            ariaLabel="Search slot-change requests"
            maxLength={100}
          />

          <DirectoryFilters
            id="slot-change"
            state={directoryState}
            dispatch={dispatch}
            options={directoryOptions}
            fields={FILTER_FIELDS}
            loading={options.loading}
            error={Boolean(options.error)}
          />
        </div>

        {filterError && (
          <p
            role="alert"
            className="mt-3 text-sm text-destructive"
          >
            {filterError}
          </p>
        )}

        {options.error && (
          <p
            role="alert"
            className="mt-3 text-sm text-destructive"
          >
            {options.error}
          </p>
        )}
      </section>

      {/* REQUEST RESULTS - NO OUTER CARD */}
      <section
        aria-label="Slot-change request results"
        aria-busy={loading}
        className="space-y-4"
      >
        {/* SECTION TITLE */}
        <div>
          <h2
            className="text-lg font-semibold"
            style={{ color: "var(--color-sidebar-main)" }}
          >
            Submitted Requests
          </h2>

          {status === "success" && (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              {totalRequests} request
              {totalRequests === 1 ? "" : "s"}
              {" · "}Newest first

              {search && (
                <> · Search: "{search}"</>
              )}
            </p>
          )}
        </div>

        {/* LOADING SKELETON */}
        {loading && !filterError && (
          <DirectoryResultsSkeleton rows={6} />
        )}

        {/* ERROR STATE */}
        {status === "error" && !filterError && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-6">
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {error}
            </p>

            <Button
              type="button"
              variant="outline"
              onClick={refresh}
            >
              Try Again
            </Button>
          </div>
        )}

        {/* REUSABLE TABLE */}
        {status === "success" && !filterError && (
          <>
            <TableWithoutCheckboxes
              columns={REQUEST_COLUMNS}
              rows={data}
              getRowId={(request) => request.id}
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
              emptyMessage={
                search || hasFilters ? (
                  <FilterResetEmptyState
                    title="No slot-change requests found"
                    description="No requests match your current search and filter combination."
                    onReset={() => {
                      setSearchInput("");
                      clearFilters();
                    }}
                  />
                ) : role === "advisor" ? (
                  "Your assigned advising students have no slot-change requests."
                ) : (
                  "No slot-change requests have been submitted."
                )
              }
            />

            {/* REUSABLE PAGINATION */}
            <AdvisorDirectoryPagination
              page={page}
              pageSize={20}
              total={totalRequests}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      {/* REQUEST DETAILS DIALOG */}
      {selectedRequestId && (
        <StaffSlotChangeRequestDetails
          key={selectedRequestId}
          requestId={selectedRequestId}
          onChanged={refresh}
          onClose={() => setSelectedRequestId(null)}
        />
      )}
    </main>
  );
}