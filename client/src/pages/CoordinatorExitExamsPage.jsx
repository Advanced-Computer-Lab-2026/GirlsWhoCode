import "../components/mandatory-removals/mandatory-removal-table.css";
import { useEffect, useState, useMemo } from "react";

import { Button } from "@/components/ui/button.jsx";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySort from "../components/advising/DirectorySort.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";
import RequestDecisionDialog from "../components/shared/RequestDecisionDialog.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import { X } from "lucide-react";
import { getExitExamRequests, decideExitExamRequest } from "../api/exitExam.js";

import PendingWorkBackLink from "../features/student-management/PendingWorkBackLink.jsx";

const PAGE_SIZE = 10;

const FILTER_FIELDS = [
  ["status", "Request Status", "All Statuses"],
  ["advisorId", "Advisor", "All Advisors"],
];

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const SORT_OPTIONS = [
  { value: "submitted-desc", label: "Submitted Date (Newest)" },
  { value: "submitted-asc", label: "Submitted Date (Oldest)" },
  { value: "student-number", label: "Student number" },
  { value: "name-asc", label: "Student Name (A–Z)" },
  { value: "name-desc", label: "Student Name (Z–A)" },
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
    PENDING: "acl-status-tone--warning",
    APPROVED: "acl-status-tone--success",
    REJECTED: "acl-status-tone--danger",
  };

  return (
    <span
      data-request-status={String(value ?? "").toUpperCase()}
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[value] ?? "acl-status-tone--neutral"
      }`}
    >
      {value
        ? value.charAt(0) + value.slice(1).toLowerCase()
        : "Unknown"}
    </span>
  );
}

export function CoordinatorExitExamsPage() {
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("submitted-desc");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState("");

  const [searchInput, setSearchInput] = useState(() => new URLSearchParams(window.location.search).get("search") ?? "");
  const [criteria, setCriteria] = useState({
    search: searchInput,
    status: "",
    advisorId: "",
  });

  // Decision dialog state
  const [activeDecision, setActiveDecision] = useState(null);
  const [decisionError, setDecisionError] = useState("");

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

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
            className="guc-directory-student-link hover:underline cursor-pointer font-semibold"
            onClick={(event) => {
              event.stopPropagation();
              handleOpenDecision(
                item,
                item.status === "PENDING" ? null : item.status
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
        <span className="whitespace-nowrap" title={item.course?.name ?? undefined}>
          <strong>{item.course?.courseCode ?? "—"}</strong>
          {" · "}{item.course?.creditHours ?? "—"} Cr.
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
      render: (item) => <Status value={item.status} />,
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
          advisorId: action.filters.advisorId || "",
        }));
        break;
      case "criteriaCleared":
        setPage(1);
        setSearchInput("");
        setCriteria({ search: "", status: "", advisorId: "" });
        break;
      default:
        break;
    }
  }

  const advisorOptions = useMemo(() => {
    const map = new Map();
    requests.forEach((req) => {
      const adv = req.requestedByAdvisor;
      const advId = adv?._id || adv?.id || adv?.gucEmail;
      if (advId && !map.has(String(advId))) {
        map.set(String(advId), {
          value: String(advId),
          label: adv.fullName || adv.gucEmail || "Advisor",
        });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  }, [requests]);

  const hasCriteria = Boolean(
    criteria.search || criteria.status || criteria.advisorId
  );

  // Filter and sort requests
  const filteredRequests = useMemo(() => {
    const filtered = requests.filter((req) => {
      if (criteria.status && req.status !== criteria.status) {
        return false;
      }
      if (criteria.advisorId) {
        const adv = req.requestedByAdvisor;
        const reqAdvisorId = adv?._id || adv?.id || adv?.gucEmail || "";
        if (String(reqAdvisorId) !== criteria.advisorId) {
          return false;
        }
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

    return [...filtered].sort((a, b) => {
      if (sortBy === "submitted-asc") {
        return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
      }
      if (sortBy === "student-number") {
        return String(a.student?.studentNumber ?? "").localeCompare(
          String(b.student?.studentNumber ?? ""),
          undefined,
          { numeric: true }
        );
      }
      if (sortBy === "name-asc") {
        return String(a.student?.fullName ?? "").localeCompare(
          String(b.student?.fullName ?? "")
        );
      }
      if (sortBy === "name-desc") {
        return String(b.student?.fullName ?? "").localeCompare(
          String(a.student?.fullName ?? "")
        );
      }
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    });
  }, [requests, criteria, sortBy]);

  const total = filteredRequests.length;

  const paginatedRequests = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRequests.slice(start, start + PAGE_SIZE);
  }, [filteredRequests, page]);

  return (
    <section
      className="coordinator-exit-exams space-y-6"
      aria-label="Exit-Exam Requests"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Exit-Exam Requests"
        description="Review requests submitted by academic advisors and approve or reject pending requests."
        action={<PendingWorkBackLink />}
      />

      {/* FEEDBACK ALERT */}
      {feedback && (
        <div
          role="status"
          className={`exit-exam-feedback ${
            feedback.toLowerCase().includes("reject")
              ? "exit-exam-feedback--rejected"
              : "exit-exam-feedback--success"
          } flex items-center justify-between gap-3`}
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="p-1 rounded opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* UNIFIED REQUESTS PANEL */}
      <div className="grid min-w-0 gap-3">
        {/* SEARCH AND FILTERS */}
        <div className="guc-directory-filter-panel guc-directory-toolbar flex-wrap">
          <div className="min-w-0 flex-1">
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
            options={{ status: STATUS_OPTIONS, advisorId: advisorOptions }}
            loading={false}
            error={false}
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
              onClick={() => dispatch({ type: "criteriaCleared" })}
            >
              Clear all
            </Button>
          )}
        </div>

        <div className="exit-exam-results">
        {/* ERROR MESSAGE */}
        {error && (
          <div
            role="alert"
            className="exit-exam-feedback exit-exam-feedback--error"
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
          <MatchedTableSkeleton
              embedded
            rows={PAGE_SIZE}
            columns={requestColumns}
            tableClassName="coordinator-exit-requests-table"
            loadingLabel="Loading exit-exam requests"
            pageButtons={total ? Math.min(5, Math.ceil(total / PAGE_SIZE)) + 2 : 7}
          />
        ) : (
          <TableWithoutCheckboxes
            scrollLabel="Exit-exam requests"
            getRowLabel={(item) => `Review exit-exam request for ${item.student?.fullName ?? "student"}, ${item.course?.courseCode ?? "course"}`}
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
                item.status === "PENDING" ? null : item.status
              )
            }
          />
        )}

        {/* PAGINATION FOOTER */}
        {!loading && total > 0 && (
          <AdvisorDirectoryPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
            itemLabel="requests"
            ariaLabel="Exit-exam requests pagination"
          />
        )}
        </div>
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
          <div>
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
                  ? "Review Exit-Exam Request"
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
                      <div className="font-bold text-foreground">
                        {activeDecision.request.student?.fullName || "Student"}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">
                        ID:{" "}
                        <strong className="text-foreground">
                          {activeDecision.request.student?.studentNumber || "—"}
                        </strong>
                        {" · "}
                        {activeDecision.request.student?.major} Sem{" "}
                        {activeDecision.request.student?.currentSemester}
                        {activeDecision.request.student?.studentEmail && (
                          <span className="ml-2 font-sans text-muted-foreground">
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
                      <span className="font-bold text-foreground">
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
