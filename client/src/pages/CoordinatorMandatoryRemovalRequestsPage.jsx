
import { useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";

import {
  getMandatoryCourseRemovalRequests,
  getMandatoryRemovalFilterOptions,
  decideMandatoryCourseRemovalRequest,
} from "../api/mandatoryCourseRemovals.js";

import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import RequestDecisionDialog from "../components/shared/RequestDecisionDialog.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { Button } from "../components/ui/button.jsx";

const PAGE_SIZE = 20;

const FILTER_FIELDS = [
  ["advisorId", "Advisor", "All Advisors"],
  ["status", "Request Status", "All Statuses"],
  ["submittedDate", "Submission Date (Cairo)", "All Dates"],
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

/*
 * TABLE COLUMNS
 *
 * Student and Advisor emails are deliberately not
 * displayed in the table.
 *
 * They remain available in the request-details dialog
 * and in the existing backend search.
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
      <span className="guc-directory-student-link">
        {item.studentName ?? "—"}
      </span>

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
 * REQUEST DETAILS DIALOG
 *
 * Emails are still visible here.
 */
function RequestDetailsDialog({
  request,
  onClose,
  onDecision,
}) {
  if (!request) return null;

  const details = [
    ["Student ID", request.studentNumber],
    ["Student", request.studentName],
    ["Student Email", request.studentEmail],
    ["Course", request.courseCode],
    ["Course Name", request.courseName],
    ["Advisor", request.requestedBy],
    ["Advisor Email", request.requestedByEmail],
    ["Submitted", dateInCairo(request.submittedAt)],
    ["Status", request.status],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="removal-details-heading"
        className="max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-xl bg-background p-6 text-foreground shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="removal-details-heading"
              className="text-xl font-semibold"
            >
              Mandatory Removal Request
            </h2>

            <p className="text-sm text-muted-foreground">
              Request details
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
          >
            Close
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-4 text-sm">
          {details.map(([name, value]) => (
            <div key={name} className="min-w-0">
              <dt className="text-muted-foreground">
                {name}
              </dt>

              <dd className="mt-1 break-words font-medium">
                {value || "—"}
              </dd>
            </div>
          ))}
        </dl>

        <div className="space-y-1 text-sm">
          <p className="font-semibold">Reason</p>

          <p className="whitespace-pre-wrap text-muted-foreground">
            {request.reason || "No reason recorded."}
          </p>
        </div>

        {request.responseNote && (
          <div className="space-y-1 text-sm">
            <p className="font-semibold">
              Response Note
            </p>

            <p className="whitespace-pre-wrap text-muted-foreground">
              {request.responseNote}
            </p>
          </div>
        )}

        {request.status === "PENDING" && (
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              variant="outline"
              onClick={() =>
                onDecision(request, "REJECTED")
              }
            >
              Reject
            </Button>

            <Button
              onClick={() =>
                onDecision(request, "APPROVED")
              }
            >
              Approve
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

export default function CoordinatorMandatoryRemovalRequestsPage() {
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [searchInput, setSearchInput] = useState("");

  const [criteria, setCriteria] = useState({
    ...EMPTY_CRITERIA,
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

  const [viewingRequest, setViewingRequest] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedDecision, setSelectedDecision] = useState(null);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");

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
    setViewingRequest(null);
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

  return (
    <section
      className="space-y-6"
      aria-labelledby="removal-heading"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Mandatory Course Removal Requests"
        description="Review requests submitted by academic advisors and approve or reject pending requests."
        action={
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => {
              setSuccess("");
              setReload((value) => value + 1);
            }}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        }
      />

      {/* SUCCESS MESSAGE */}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-[#2D5A43]/20 bg-[#EAF3ED] p-4 text-sm text-[#2D5A43]"
        >
          {success}
        </div>
      )}

      {/* REQUESTS PANEL */}

      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        {/* PANEL HEADING */}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADACD] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#F8F4EE] p-2 text-[#7A1C19]">
              <ClipboardList size={19} />
            </div>

            <div>
              <h2 className="font-semibold text-[#2D1E20]">
                All Requests
              </h2>

              <p className="text-xs text-[#52494B]">
                {meta.total} request
                {meta.total === 1 ? "" : "s"} found
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => {
              setSuccess("");
              setReload((value) => value + 1);
            }}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>

        {/* SEARCH AND FILTERS */}

        <div className="flex flex-wrap items-center gap-3 border-b border-[#EADACD] px-5 py-4">
          <div className="min-w-[240px] flex-1">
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
          <DirectoryResultsSkeleton rows={6} />
        ) : (
          <TableWithoutCheckboxes
            columns={requestColumns}
            rows={data}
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
            onRowClick={(item) => setViewingRequest(item)}
            renderActions={(item) =>
              item.status === "PENDING" ? (
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#2D5A43] text-[#2D5A43]"
                    onClick={(event) => {
                      event.stopPropagation();
                      openDecision(item, "APPROVED");
                    }}
                  >
                    Approve
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#9B2226] text-[#9B2226]"
                    onClick={(event) => {
                      event.stopPropagation();
                      openDecision(item, "REJECTED");
                    }}
                  >
                    Reject
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Processed
                </span>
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

      {/* REQUEST DETAILS */}

      <RequestDetailsDialog
        request={viewingRequest}
        onClose={() => setViewingRequest(null)}
        onDecision={openDecision}
      />

      {/* DECISION DIALOG */}

      {selectedRequest && (
        <RequestDecisionDialog
          key={`${selectedRequest.id}-${selectedDecision}`}
          open={Boolean(selectedRequest)}
          decision={selectedDecision}
          title={`${selectedDecision === "APPROVED" ? "Approve" : "Reject"} Course Removal`}
          description="Record an audited Coordinator decision for this mandatory course removal request."
          details={[
            {
              label: "Student",
              value: (
                <div>
                  <div className="font-semibold">{selectedRequest.studentName ?? "Student"}</div>
                  <div className="text-xs text-muted-foreground font-mono">{selectedRequest.studentNumber ?? "—"}</div>
                </div>
              ),
            },
            {
              label: "Course",
              value: (
                <div>
                  <span className="font-semibold">{selectedRequest.courseCode ?? "—"}</span>
                  {selectedRequest.courseName && (
                    <span className="text-muted-foreground text-xs ml-1.5">{selectedRequest.courseName}</span>
                  )}
                </div>
              ),
            },
            { label: "Requested By", value: selectedRequest.requestedBy ?? "—" },
            { label: "Submitted", value: dateInCairo(selectedRequest.submittedAt) },
            { label: "Advisor Reason", value: selectedRequest.reason || "No reason recorded." },
          ]}
          noteLabel="Coordinator Decision Note"
          notePlaceholder="Enter audited reason or explanation for this decision..."
          noteRequired={true}
          loading={decisionLoading}
          error={decisionError}
          onClose={closeDecision}
          onSubmit={async (note) => {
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
          }}
        />
      )}
    </section>
  );
}
