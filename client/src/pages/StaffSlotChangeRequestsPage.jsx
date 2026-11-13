
import { useState } from "react";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import { Button } from "../components/ui/button.jsx";
import TableEmptyState from "@/components/shared/TableEmptyState";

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
  const label = value
    ? value.charAt(0) + value.slice(1).toLowerCase()
    : "Unknown";

  const statusClass = {
    PENDING: "guc-request-status--pending",
    APPROVED: "guc-request-status--approved",
    REJECTED: "guc-request-status--rejected",
    WITHDRAWN: "guc-request-status--withdrawn",
  }[value] ?? "guc-request-status--default";

  return (
    <span
      className={`guc-request-status ${statusClass}`}
    >
      {label}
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

  return (
    <main className="advisor-directory-page guc-redesigned-directory guc-attention-page space-y-6">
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
      />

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
            fields={filterFields}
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

      <section
        aria-label="Slot-change request results"
        aria-busy={loading}
        className="space-y-4"
      >
        <div>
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

        {loading && !filterError && (
          <DirectoryResultsSkeleton rows={6} />
        )}

        {status === "error" &&
          !filterError && (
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

        {status === "success" &&
          !filterError && (
            <>
              {data.length === 0 ? (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-muted">
                      <tr>
                        {REQUEST_COLUMNS.map(
                          (column) => (
                            <th
                              key={column.key}
                              className="px-4 py-4 text-xs font-semibold text-foreground"
                            >
                              {column.label}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      <tr>
                        <td
                          colSpan={
                            REQUEST_COLUMNS.length
                          }
                          className="p-0"
                        >
                          <TableEmptyState
                            title={
                              search || hasFilters
                                ? "No matching requests"
                                : "No requests yet"
                            }
                            description={
                              search || hasFilters
                                ? `No requests match${
                                    search
                                      ? ` "${search}"`
                                      : ""
                                  } with your current search and filters.`
                                : isCoordinator
                                  ? "No slot-change requests have been submitted."
                                  : "Your assigned advising students have no slot-change requests."
                            }
                            actionLabel="Clear search and filters"
                            onClear={
                              handleClearSearchAndFilters
                            }
                            showAction={Boolean(
                              search || hasFilters
                            )}
                          />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <TableWithoutCheckboxes
                  columns={REQUEST_COLUMNS}
                  rows={data}
                  getRowId={(request) =>
                    request.id
                  }
                  onRowClick={openDetails}
                />
              )}

              {data.length > 0 && (
                <AdvisorDirectoryPagination
                  page={page}
                  pageSize={20}
                  total={totalRequests}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
      </section>

      {selectedRequestId && (
        <StaffSlotChangeRequestDetails
          key={selectedRequestId}
          requestId={selectedRequestId}
          onChanged={refresh}
          onClose={() =>
            setSelectedRequestId(null)
          }
        />
      )}
    </main>
  );
}
