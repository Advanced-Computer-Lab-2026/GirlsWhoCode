import { useEffect, useState, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button.jsx";
import { buttonVariants } from "@/components/ui/button-variants.js";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import { DirectoryResultsSkeleton } from "../features/advising-directory/DirectorySkeletons.jsx";
import RequestDecisionDialog from "../components/shared/RequestDecisionDialog.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { getExitExamRequests, decideExitExamRequest } from "../api/exitExam.js";

import PendingWorkBackLink from "../features/student-management/PendingWorkBackLink.jsx";

const PAGE_SIZE = 20;

const FILTER_FIELDS = [
  ["status", "Request Status", "All Statuses"],
];

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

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
    PENDING: "bg-[#FFF3D7] text-amber-700",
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

export function CoordinatorExitExamsPage() {
  const location = useLocation();
  const from = location.state?.from;
  const previousPage = typeof from === "string" && /^\/coordinator(?:\/|[?#]|$)/.test(from)
    && !/[\\\s]/.test(from) ? from : null;

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [criteria, setCriteria] = useState({
    search: "",
    status: "",
  });

  // Decision dialog state
  const [activeDecision, setActiveDecision] = useState(null);
  const [decisionError, setDecisionError] = useState("");

  const handleOpenDecision = (request, decision) => {
    setActiveDecision({ request, decision });
    setDecisionError("");
    setFeedback("");
  };

  const requestColumns = [
    {
      key: "studentNumber",
      label: "Student ID",
      render: (item) => (
        <strong className="guc-reference-student-number">
          {item.student?.studentNumber ?? "—"}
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
              handleOpenDecision(
                item,
                item.status === "PENDING" ? "APPROVED" : item.status
              );
            }}
          >
            {item.student?.fullName ?? "—"}
          </button>
          {item.student?.studentEmail && (
            <small>{item.student.studentEmail}</small>
          )}
        </span>
      ),
    },
    {
      key: "courseCode",
      label: "Course",
      render: (item) => (
        <span className="guc-directory-student-identity">
          <strong>{item.course?.courseCode ?? "—"}</strong>
          <small>
            {item.course?.name ?? ""} ({item.course?.creditHours ?? 0} Cr.)
          </small>
        </span>
      ),
    },
    {
      key: "requestedBy",
      label: "Requested By",
      render: (item) => (
        <span className="guc-directory-student-identity">
          <span>{item.requestedByAdvisor?.fullName ?? "—"}</span>
          {item.requestedByAdvisor?.gucEmail && (
            <small>{item.requestedByAdvisor.gucEmail}</small>
          )}
        </span>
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
      render: (item) => (
        <div className="flex flex-wrap items-center gap-2">
          <Status value={item.status} />
          {item.status === "PENDING" && (
            <Button
              type="button"
              size="sm"
              className="coordinator-exit-approve"
              onClick={(event) => {
                event.stopPropagation();
                handleOpenDecision(item, "APPROVED");
              }}
            >
              Review Request
            </Button>
          )}
        </div>
      ),
    },
  ];

  const fetchRequests = () => {
    setLoading(true);
    setError(null);
    getExitExamRequests()
      .then((data) => {
        setRequests(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        setError(
          err.response?.data?.error?.message ||
            "Failed to load exit-exam requests."
        );
        setLoading(false);
      });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchRequests();
  }, []);

  // Live search debounce
  useEffect(() => {
    const timeout = setTimeout(() => {
      const trimmed = searchInput.trim();
      setCriteria((cur) => {
        if (cur.search === trimmed) return cur;
        setPage(1);
        return { ...cur, search: trimmed };
      });
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  function dispatch(action) {
    switch (action.type) {
      case "searchEdited":
        setSearchInput(action.value);
        break;
      case "searchApplied":
        setPage(1);
        setCriteria((cur) => ({ ...cur, search: searchInput.trim() }));
        break;
      case "filtersApplied":
        setPage(1);
        setCriteria((cur) => ({
          ...cur,
          status: action.filters.status || "",
        }));
        break;
      case "criteriaCleared":
        setPage(1);
        setSearchInput("");
        setCriteria({ search: "", status: "" });
        break;
      default:
        break;
    }
  }

  const hasCriteria = Boolean(criteria.search || criteria.status);

  // Filter requests
  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (criteria.status && req.status !== criteria.status) {
        return false;
      }
      if (criteria.search) {
        const q = criteria.search.toLowerCase();
        const studentName = req.student?.fullName?.toLowerCase() || "";
        const studentNumber = req.student?.studentNumber?.toLowerCase() || "";
        const courseCode = req.course?.courseCode?.toLowerCase() || "";
        const courseName = req.course?.name?.toLowerCase() || "";
        const advisorName =
          req.requestedByAdvisor?.fullName?.toLowerCase() || "";

        if (
          !studentName.includes(q) &&
          !studentNumber.includes(q) &&
          !courseCode.includes(q) &&
          !courseName.includes(q) &&
          !advisorName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [requests, criteria]);

  const total = filteredRequests.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const paginatedRequests = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRequests.slice(start, start + PAGE_SIZE);
  }, [filteredRequests, page]);

  return (
    <section
      className="coordinator-exit-exams space-y-6 [&_.guc-reference-advisor-copy_h1]:text-primary!"
      aria-label="Exit-Exam Requests"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Exit-Exam Requests"
        description="Review requests submitted by academic advisors and approve or reject pending requests."
        action={
          <div className="flex items-center gap-2">
            <PendingWorkBackLink fallback={(
              <Link
                to={previousPage || "/coordinator/students"}
                className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {previousPage ? "Back" : "Back to Students"}
              </Link>
            )} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchRequests}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* FEEDBACK ALERT */}
      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-[#2D5A43]/20 bg-[#EAF3ED] p-4 text-sm text-[#2D5A43]"
        >
          {feedback}
        </div>
      )}

      {/* UNIFIED REQUESTS PANEL */}
      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        {/* SEARCH AND FILTERS */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#EADACD] px-5 py-4">
          <div className="min-w-[240px] flex-1">
            <DirectorySearch
              id="exit-exams"
              state={{ searchInput }}
              dispatch={dispatch}
              placeholder="Search student ID, name, course code, or advisor..."
              ariaLabel="Search exit-exam requests"
            />
          </div>

          <DirectoryFilters
            id="exit-exams"
            state={{ criteria }}
            dispatch={dispatch}
            fields={FILTER_FIELDS}
            options={{ status: STATUS_OPTIONS }}
            loading={false}
            error={false}
          />

          {hasCriteria && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => dispatch({ type: "criteriaCleared" })}
            >
              Clear all
            </Button>
          )}
        </div>

        {/* ERROR MESSAGE */}
        {error && (
          <div
            role="alert"
            className="m-5 flex items-center justify-between rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
          >
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchRequests}
            >
              Try Again
            </Button>
          </div>
        )}

        {/* TABLE CONTENT */}
        {loading ? (
          <DirectoryResultsSkeleton rows={6} />
        ) : (
          <TableWithoutCheckboxes
            columns={requestColumns}
            rows={paginatedRequests}
            getRowId={(item) => item._id}
            emptyMessage={
              hasCriteria ? (
                <FilterResetEmptyState
                  title="No exit-exam requests found"
                  description="No exit-exam requests matched your search query or filter criteria."
                  onReset={() => dispatch({ type: "criteriaCleared" })}
                />
              ) : (
                "No exit-exam requests found."
              )
            }
            onRowClick={(item) =>
              handleOpenDecision(
                item,
                item.status === "PENDING" ? "APPROVED" : item.status
              )
            }
          />
        )}

        {/* PAGINATION FOOTER */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {total
              ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                  page * PAGE_SIZE,
                  total
                )} of ${total}`
              : "0 requests"}
          </span>

          <div className="flex items-center gap-3">
            <span>
              Page {page} of {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() => setPage((v) => v - 1)}
            >
              Previous
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={loading || page >= totalPages}
              onClick={() => setPage((v) => v + 1)}
            >
              Next
            </Button>
          </div>
        </footer>
      </div>

      {/* REUSABLE DECISION DIALOG MODAL */}
      {activeDecision && (() => {
        const isPending = activeDecision.request.status === "PENDING";
        const resolution = isPending ? null : {
          decidedBy: activeDecision.request.respondedByUser?.fullName || "Coordinator",
          decidedAt: activeDecision.request.respondedAt,
          responseNote: activeDecision.request.responseNote,
        };
        return (
          <div className={isPending && activeDecision.decision === "APPROVED"
            ? "[&_button[form=decision-dialog-form]]:bg-primary [&_button[form=decision-dialog-form]:hover]:bg-primary/90"
            : undefined}>
            <RequestDecisionDialog
              open={Boolean(activeDecision)}
              readOnly={!isPending}
              decision={isPending ? activeDecision.decision : activeDecision.request.status}
              onDecisionChange={
                isPending
                  ? (newDec) =>
                      setActiveDecision((prev) => ({ ...prev, decision: newDec }))
                  : undefined
              }
              title={
                isPending
                  ? `${activeDecision.decision === "APPROVED" ? "Approve" : "Reject"} Exit-Exam Request`
                  : "Exit-Exam Request Details"
              }
              courseLabel="Course to Replace"
              approveLabel="Approve Exit Exam"
              rejectLabel="Reject Exit Exam"
              description={
                isPending
                  ? "Record an audited Coordinator decision for this exit-exam petition."
                  : "Audited historical record for this processed exit-exam petition."
              }
              responseNote={resolution?.responseNote}
              details={[
                {
                  label: "Student",
                  value: (
                    <div>
                      <div className="font-bold text-slate-900 dark:text-foreground">
                        {activeDecision.request.student?.fullName || "Student"}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">
                        ID:{" "}
                        <strong className="text-slate-700 dark:text-slate-300">
                          {activeDecision.request.student?.studentNumber || "—"}
                        </strong>
                        {" · "}
                        {activeDecision.request.student?.major} Sem{" "}
                        {activeDecision.request.student?.currentSemester}
                        {activeDecision.request.student?.studentEmail && (
                          <span className="ml-2 font-sans text-slate-400">
                            · {activeDecision.request.student.studentEmail}
                          </span>
                        )}
                      </div>
                    </div>
                  ),
                },
                {
                  label: "Course to Replace",
                  value: (
                    <div>
                      <span className="font-bold text-[#364B62] dark:text-blue-300">
                        {activeDecision.request.course?.courseCode}
                      </span>
                      {activeDecision.request.course?.name && (
                        <span className="text-muted-foreground text-xs ml-1.5">
                          {activeDecision.request.course?.name}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground block">
                        {activeDecision.request.course?.creditHours} Credit Hours
                      </span>
                    </div>
                  ),
                },
                {
                  label: "Requested By",
                  value: `${activeDecision.request.requestedByAdvisor?.fullName || "Advisor"}${
                    activeDecision.request.requestedByAdvisor?.gucEmail
                      ? ` (${activeDecision.request.requestedByAdvisor.gucEmail})`
                      : ""
                  }`,
                },
                {
                  label: "Submitted (Cairo Time)",
                  value: dateInCairo(activeDecision.request.submittedAt),
                },
                {
                  label: "Advisor Justification",
                  value: `"${activeDecision.request.reason}"`,
                },
                ...(resolution ? [
                  { label: "Decision recorded by", value: resolution.decidedBy },
                  { label: "Decision time (Cairo)", value: dateInCairo(resolution.decidedAt) },
                ] : []),
              ]}
              noteLabel="Coordinator Decision Note"
              notePlaceholder="Enter audited reason or explanation for this decision..."
              noteRequired={isPending}
              loading={submitting}
              error={decisionError}
              onClose={() => setActiveDecision(null)}
              onSubmit={
                isPending
                  ? async (note) => {
                      try {
                        setSubmitting(true);
                        setDecisionError("");
                        const res = await decideExitExamRequest(
                          activeDecision.request._id,
                          {
                            decision: activeDecision.decision,
                            responseNote: note,
                          }
                        );

                        const { status, responseNote, respondedAt, respondedByUserId } = res.data;
                        // The decision endpoint returns a populated document, while the list uses a projected row.
                        setRequests((prev) =>
                          prev.map((request) =>
                            request._id === activeDecision.request._id
                              ? { ...request, status, responseNote, respondedAt, respondedByUser: respondedByUserId }
                              : request
                          )
                        );

                        setFeedback(
                          `Exit-exam request for ${
                            activeDecision.request.course?.courseCode || "course"
                          } has been ${activeDecision.decision.toLowerCase()}.`
                        );
                        setActiveDecision(null);
                      } catch (err) {
                        setDecisionError(
                          err.response?.data?.error?.message ||
                            "Failed to submit decision."
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }
                  : undefined
              }
            />
          </div>
        );
      })()}
    </section>
  );
}

export default CoordinatorExitExamsPage;
