import "../components/mandatory-removals/mandatory-removal-table.css";
import PendingWorkBackLink from '../features/student-management/PendingWorkBackLink.jsx';

import { useEffect, useMemo, useState } from "react";

import {
  getMandatoryCourseRemovalRequests,
  getMandatoryRemovalFilterOptions,
  decideMandatoryCourseRemovalRequest,
} from "../api/mandatoryCourseRemovals.js";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySort from "../components/advising/DirectorySort.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";
import RequestDecisionDialog from "../components/shared/RequestDecisionDialog.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { Button } from "../components/ui/button.jsx";
import { X } from "lucide-react";

const PAGE_SIZE = 10;

const FILTER_FIELDS = [
  ["advisorId", "Advisor", "All Advisors"],
  ["status", "Request Status", "All Statuses"],
  ["submittedDate", "Submission Date (Cairo)", "All Dates"],
];

const SORT_OPTIONS = [
  { value: "submitted-desc", label: "Submitted Date (Newest)" },
  { value: "submitted-asc", label: "Submitted Date (Oldest)" },
  { value: "student-number", label: "Student number" },
  { value: "name-asc", label: "Student Name (A–Z)" },
  { value: "name-desc", label: "Student Name (Z–A)" },
];

const EMPTY_CRITERIA = {
  search: "",
  advisorId: "",
  status: "",
  submittedDate: "",
};

function dateInCairo(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function Status({ value }) {
  const styles = {
    PENDING: "bg-[#FFF3D7] text-[#B45309]",
    APPROVED: "bg-[#EAF3ED] text-[#2D5A43]",
    REJECTED: "bg-[#FDE8E8] text-[#9B2226]",
  };

  return (
    <span
      data-request-status={String(value ?? "").toUpperCase()}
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

export default function CoordinatorMandatoryRemovalRequestsPage() {
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("submitted-desc");
  const [reload, setReload] = useState(0);

  const [searchInput, setSearchInput] = useState(() => new URLSearchParams(window.location.search).get("search") ?? "");

  const [criteria, setCriteria] = useState({
    ...EMPTY_CRITERIA, search: searchInput,
  });

  const [filterOptions, setFilterOptions] = useState({});
  const [filterLoading, setFilterLoading] = useState(false);
  const [filterError, setFilterError] = useState(false);
  const [filterReload, setFilterReload] = useState(0);

  const [data, setData] = useState([]);

  const [meta, setMeta] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(""), 5000);
    return () => clearTimeout(timer);
  }, [success]);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedDecision, setSelectedDecision] = useState(null);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");

  /*
   * TABLE COLUMNS
   */
  const requestColumns = [
    {
      key: "studentNumber",
      label: "Student ID",
      render: (item) => (
        <strong className="guc-reference-student-number">
          {item.studentNumber ?? "—"}
        </strong>
      ),
    },
    {
      key: "studentName",
      label: "Student",
      render: (item) => (
        <span className="guc-directory-student-identity">
          <button
            type="button"
            className="guc-directory-student-link text-left hover:underline cursor-pointer font-semibold"
            onClick={(event) => {
              event.stopPropagation();
              openDecision(item, item.status === "PENDING" ? null : item.status);
            }}
          >
            {item.studentName ?? "—"}
          </button>

          {item.studentEmail && (
            <small>{item.studentEmail}</small>
          )}
        </span>
      ),
    },
    {
      key: "courseCode",
      label: "Course",
      render: (item) => (
        <span className="guc-directory-student-identity">
          <strong>{item.courseCode ?? "—"}</strong>
          <small>{item.courseName ?? ""}</small>
        </span>
      ),
    },
    {
      key: "requestedBy",
      label: "Requested By",
      render: (item) => (
        <span>{item.requestedBy ?? "—"}</span>
      ),
    },
    {
      key: "submittedAt",
      label: "Submitted (Cairo)",
      render: (item) => dateInCairo(item.submittedAt),
    },
    {
      key: "status",
      label: "Status",
      render: (item) => <Status value={item.status} />,
    },
  ];

  /*
   * SEARCH AND FILTER ACTIONS
   */
  function dispatch(action) {
    switch (action.type) {
      case "searchEdited":
        setSearchInput(action.value);
        break;

      case "searchApplied":
        setPage(1);
        setCriteria((current) => ({
          ...current,
          search: searchInput.trim(),
        }));
        break;

      case "filtersApplied":
        setPage(1);
        setCriteria((current) => ({
          ...current,
          ...action.filters,
        }));
        break;

      case "criteriaCleared":
        setPage(1);
        setSearchInput("");
        setCriteria({ ...EMPTY_CRITERIA });
        break;

      default:
        break;
    }
  }

  /*
   * LIVE SEARCH
   * Updates 300 ms after typing stops.
   */
  useEffect(() => {
    const timeout = setTimeout(() => {
      const search = searchInput.trim();

      setCriteria((current) => {
        if (current.search === search) {
          return current;
        }

        setPage(1);

        return {
          ...current,
          search,
        };
      });
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  /*
   * LOAD FILTER OPTIONS
   */
  useEffect(() => {
    const controller = new AbortController();

    // Preserve the existing option-loading lifecycle when adding return navigation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFilterLoading(true);
    setFilterError(false);

    getMandatoryRemovalFilterOptions({
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setFilterOptions(result ?? {});
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFilterError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setFilterLoading(false);
        }
      });

    return () => controller.abort();
  }, [filterReload]);

  /*
   * FETCH REQUESTS
   */
  useEffect(() => {
    const controller = new AbortController();

    async function loadRequests() {
      setLoading(true);
      setError("");

      try {
        const result =
          await getMandatoryCourseRemovalRequests(
            {
              page,
              pageSize: PAGE_SIZE,
              ...criteria,
            },
            {
              signal: controller.signal,
            }
          );

        if (controller.signal.aborted) return;

        setData(result.data ?? []);

        setMeta(
          result.meta ?? {
            page,
            pageSize: PAGE_SIZE,
            total: 0,
            totalPages: 0,
          }
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.error?.message ??
              err.message ??
              "Unable to load requests."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadRequests();

    return () => controller.abort();
  }, [page, reload, criteria]);

  /*
   * APPROVE / REJECT
   */
  function openDecision(request, decision) {
    setSelectedRequest(request);
    setSelectedDecision(decision);
    setDecisionError("");
    setSuccess("");
  }

  function closeDecision() {
    setSelectedRequest(null);
    setSelectedDecision(null);
    setDecisionError("");
  }

  function handleDecisionSuccess() {
    const message =
      selectedDecision === "APPROVED"
        ? "Removal request approved successfully."
        : "Removal request rejected successfully.";

    closeDecision();
    setSuccess(message);
    setReload((value) => value + 1);
  }

  const hasCriteria = Boolean(
    criteria.search ||
      criteria.advisorId ||
      criteria.status ||
      criteria.submittedDate
  );

  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => {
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

  return (
    <section
      className="space-y-6 acl-coordinator-request-tables"
      aria-labelledby="removal-heading"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow=""
        title="Mandatory Course Removal Requests"
        description="Review requests submitted by academic advisors and approve or reject pending requests."
        action={<PendingWorkBackLink />}
      />

      {/* SUCCESS MESSAGE */}
      {success && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-[#B8DEC9] bg-[#EAF4EF] p-4 text-sm text-[#1E4D38] shadow-sm animate-in fade-in duration-200"
        >
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="text-[#1E4D38]/70 hover:text-[#1E4D38] p-1 rounded transition-colors cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* REQUESTS PANEL */}

      <div className="grid min-w-0 gap-3">
        {/* SEARCH AND FILTERS */}

        <div className="guc-directory-filter-panel guc-directory-toolbar flex-wrap">
          <div className="min-w-0 flex-1">
            <DirectorySearch
              id="mandatory-removal"
              state={{ searchInput }}
              dispatch={dispatch}
              placeholder="Search student ID or email, course code, Advisor name or email..."
              ariaLabel="Search mandatory-course removal requests"
            />
          </div>

          <DirectoryFilters
            id="mandatory-removal"
            state={{ criteria }}
            dispatch={dispatch}
            fields={FILTER_FIELDS}
            options={filterOptions}
            loading={filterLoading}
            error={filterError}
            onRetry={() =>
              setFilterReload((value) => value + 1)
            }
            onOpen={() => {
              if (!Object.keys(filterOptions).length) {
                setFilterReload((value) => value + 1);
              }
            }}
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
              onClick={() =>
                dispatch({ type: "criteriaCleared" })
              }
            >
              Clear all
            </Button>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        {/* ERROR MESSAGE */}

        {error && (
          <div
            role="alert"
            className="m-5 rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
          >
            {error}
          </div>
        )}

        {/* REUSABLE TABLE */}

        {loading ? (
          <MatchedTableSkeleton
              embedded
            rows={PAGE_SIZE}
            columns={requestColumns}
            tableClassName="coordinator-removal-requests-table"
            loadingLabel="Loading mandatory-course removal requests"
            showPagination={false}
          />
        ) : (
          <TableWithoutCheckboxes
            className="coordinator-removal-requests-table"
            scrollLabel="Mandatory-course removal requests"
            columns={requestColumns}
            rows={sortedData}
            getRowId={(item) => item.id}
            emptyMessage={
              hasCriteria ? (
                <FilterResetEmptyState
                  title="No removal requests found"
                  description="No mandatory-course removal requests matched your search query or filter criteria."
                  onReset={() => dispatch({ type: "criteriaCleared" })}
                />
              ) : (
                "No mandatory-course removal requests found."
              )
            }
            onRowClick={(item) =>
              openDecision(
                item,
                item.status === "PENDING" ? null : item.status
              )
            }
          />
        )}

        {/* PAGINATION */}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {meta.total
              ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                  page * PAGE_SIZE,
                  meta.total
                )} of ${meta.total}`
              : "0 requests"}
          </span>

          <div className="flex items-center gap-3">
            <span>
              Page {page} of {Math.max(1, meta.totalPages)}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() =>
                setPage((value) => value - 1)
              }
            >
              Previous
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={
                loading || page >= meta.totalPages
              }
              onClick={() =>
                setPage((value) => value + 1)
              }
            >
              Next
            </Button>
          </div>
        </footer>
        </div>
      </div>

      {/* DECISION DIALOG */}
      {selectedRequest && (() => {
        const isPending = selectedRequest.status === "PENDING";
        return (
          <RequestDecisionDialog
            key={selectedRequest.id}
            open={Boolean(selectedRequest)}
            readOnly={!isPending}
            decision={isPending ? selectedDecision : selectedRequest.status}
            onDecisionChange={isPending ? (dec) => setSelectedDecision(dec) : undefined}
            title={
              isPending
                ? "Review Mandatory Course Removal"
                : `Mandatory Course Removal Details`
            }
            description={
              isPending
                ? "Record an audited Coordinator decision for this course removal request."
                : "Audited historical record for this processed course removal request."
            }
            responseNote={selectedRequest.responseNote || ""}
            details={[
              {
                label: "Student",
                value: (
                  <div className="space-y-0.5">
                    <div className="text-base font-bold text-slate-900 dark:text-foreground">
                      {selectedRequest.studentName ?? "Student"}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      ID: <strong className="text-slate-700 dark:text-slate-300">{selectedRequest.studentNumber ?? "—"}</strong>
                      {selectedRequest.studentEmail && (
                        <span className="ml-2 font-sans text-slate-400">· {selectedRequest.studentEmail}</span>
                      )}
                    </div>
                  </div>
                ),
              },
              {
                label: "Course",
                value: (
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#364B62] dark:text-blue-300 bg-slate-100 dark:bg-muted px-2 py-0.5 rounded font-mono">
                        {selectedRequest.courseCode ?? "—"}
                      </span>
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {selectedRequest.courseName ?? ""}
                      </span>
                    </div>
                  </div>
                ),
              },
              { label: "Requested By", value: `${selectedRequest.requestedBy ?? "Advisor"}${selectedRequest.requestedByEmail ? ` (${selectedRequest.requestedByEmail})` : ""}` },
              { label: "Submitted", value: dateInCairo(selectedRequest.submittedAt) },
              { label: "Advisor Reason", value: selectedRequest.reason || "No reason recorded." },
            ]}
            noteLabel="Coordinator Decision Note"
            notePlaceholder="Enter audited reason or explanation for this decision..."
            noteRequired={isPending}
            loading={decisionLoading}
            error={decisionError}
            onClose={closeDecision}
            onSubmit={
              isPending
                ? async (note) => {
                    try {
                      setDecisionLoading(true);
                      setDecisionError("");
                      await decideMandatoryCourseRemovalRequest(selectedRequest.id, {
                        decision: selectedDecision,
                        responseNote: note,
                      });
                      handleDecisionSuccess();
                    } catch (err) {
                      setDecisionError(
                        err.response?.data?.error?.message ??
                          err.message ??
                          "Failed to process the request."
                      );
                    } finally {
                      setDecisionLoading(false);
                    }
                  }
                : undefined
            }
          />
        );
      })()}
    </section>
  );
}
