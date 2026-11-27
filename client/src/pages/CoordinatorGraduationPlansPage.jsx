import { useEffect, useState, useMemo, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  GraduationCap,
  RefreshCw,
  AlertCircle,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button.jsx";
import { Badge } from "@/components/ui/badge.jsx";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySort from "../components/advising/DirectorySort.jsx";
import TableWithoutCheckboxes from "../components/advising/TableWithoutCheckboxes.jsx";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";
import FilterResetEmptyState from "../components/shared/FilterResetEmptyState.jsx";
import PendingWorkBackLink from "../features/student-management/PendingWorkBackLink.jsx";
import { useAuth } from "../context/useAuth.js";
import {
  getSubmittedGraduationPlans,
  decideSubmittedGraduationPlan,
} from "../api/graduationPlan.js";

import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import useViewportPageSize, { getEstimatedViewportPageSize } from "../features/shared/useViewportPageSize.js";

const PAGE_SIZE = 10;

const FILTER_FIELDS = [
  ["status", "Plan Status", "All Statuses"],
  ["advisorId", "Advisor", "All Advisors"],
  ["dateFrom", "Submitted from", "Select start date"],
  ["dateTo", "Submitted to", "Select end date"],
];

const STATUS_OPTIONS = [
  { value: "SUBMITTED", label: "Pending Review" },
  { value: "ACCEPTED", label: "Accepted" },
];

const SORT_OPTIONS = [
  { value: "student-number", label: "Student number" },
  { value: "name-asc", label: "Student Name (A–Z)" },
  { value: "name-desc", label: "Student Name (Z–A)" },
  { value: "submitted-desc", label: "Submitted Date (Newest)" },
  { value: "submitted-asc", label: "Submitted Date (Oldest)" },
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

function cairoDateKey(value) {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date).map(({ type, value: part }) => [type, part])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function PlanStatus({ value }) {
  const styles = {
    SUBMITTED: "bg-[#FFF3D7] text-[#B45309]",
    ACCEPTED: "bg-[#EAF3ED] text-[#2D5A43]",
    REJECTED: "bg-[#FDE8E8] text-[#9B2226]",
  };

  const labels = {
    SUBMITTED: "Pending Review",
    ACCEPTED: "Accepted",
    REJECTED: "Rejected",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[value] ?? "bg-[#EADACD] text-[#52494B]"
      }`}
    >
      {labels[value] ?? value ?? "Unknown"}
    </span>
  );
}

export function CoordinatorGraduationPlansPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isCoordinator = user?.role === "COORDINATOR";

  const [page, setPage] = useState(1);
  const resultsRef = useRef(null);
  const [advisorPageSize, setAdvisorPageSize] = useState(() => getEstimatedViewportPageSize(68));
  const pageSize = isCoordinator ? PAGE_SIZE : advisorPageSize;
  const [sortBy, setSortBy] = useState("student-number");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [plans, setPlans] = useState([]);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const [searchInput, setSearchInput] = useState("");
  const [criteria, setCriteria] = useState({
    search: "",
    status: "",
    advisorId: "",
    dateFrom: "",
    dateTo: "",
  });

  // Modal state for reviewing and deciding
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [decisionAction, setDecisionAction] = useState(null);
  const [responseNote, setResponseNote] = useState("");
  const [decisionError, setDecisionError] = useState(null);

  const handleOpenReview = (plan) => {
    setSelectedPlan(plan);
    setDecisionAction(null);
    setResponseNote("");
    setDecisionError(null);
  };

  const planColumns = [
    {
      key: "studentNumber",
      label: "Student ID",
      render: (plan) => (
        <strong className="guc-reference-student-number">
          {plan.student?.studentNumber ?? "—"}
        </strong>
      ),
    },
    {
      key: "studentName",
      label: "Student",
      render: (plan) => (
        <span className="guc-directory-student-identity">
          <button
            type="button"
            className="guc-directory-student-link text-left hover:underline cursor-pointer font-semibold"
            onClick={(event) => {
              event.stopPropagation();
              handleOpenReview(plan);
            }}
          >
            {plan.student?.fullName ?? "—"}
          </button>
          {plan.student?.studentEmail && (
            <small>{plan.student.studentEmail}</small>
          )}
        </span>
      ),
    },
    {
      key: "majorGpa",
      label: "Major & GPA",
      render: (plan) => (
        <span className="guc-directory-student-identity">
          <span>
            {plan.student?.major || "—"} · Sem{" "}
            {plan.student?.currentSemester || "—"}
          </span>
          <small>
            GPA:{" "}
            {typeof plan.student?.gpa === "number"
              ? plan.student.gpa.toFixed(2)
              : "—"}{" "}
            · {isCoordinator ? (plan.student?.academicStanding || "Good").replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase()) : (plan.student?.academicStanding || "Good").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}
          </small>
        </span>
      ),
    },
    {
      key: "planScope",
      label: "Plan Scope",
      render: (plan) => (
        <span className="guc-directory-student-identity">
          <strong>{plan.courseCount} courses</strong>
          <small>{plan.totalCreditHours} Credit Hours</small>
        </span>
      ),
    },
    {
      key: "advisor",
      label: "Submitted By",
      render: (plan) => (
        <span className="guc-directory-student-identity">
          <span>{plan.advisor?.fullName || "Advisor"}</span>
          {plan.advisor?.gucEmail && <small>{plan.advisor.gucEmail}</small>}
        </span>
      ),
    },
    {
      key: "submittedAt",
      label: "Submitted (Cairo)",
      render: (plan) => dateInCairo(plan.submittedAt),
    },
    {
      key: "status",
      label: "Status",
      render: (plan) => <PlanStatus value={plan.status} />,
    },
  ].filter((column) => isCoordinator || column.key !== "advisor");

  const fetchPlans = () => {
    setLoading(true);
    setError(null);
    getSubmittedGraduationPlans()
      .then((data) => {
        setPlans(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        setError(
          err.response?.data?.error?.message ||
            "Failed to load submitted graduation plans."
        );
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  const advisorOptions = useMemo(() => {
    if (!isCoordinator) return [];
    const map = new Map();
    plans.forEach((p) => {
      const adv = p.advisor;
      if (adv?._id && !map.has(String(adv._id))) {
        map.set(String(adv._id), {
          _id: String(adv._id),
          fullName: adv.fullName || adv.gucEmail || "Advisor",
          gucEmail: adv.gucEmail || "",
        });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );
  }, [plans, isCoordinator]);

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
          dateFrom: action.filters.dateFrom || "",
          dateTo: action.filters.dateTo || "",
        }));
        break;
      case "criteriaCleared":
        setPage(1);
        setSearchInput("");
        setCriteria({ search: "", status: "", advisorId: "", dateFrom: "", dateTo: "" });
        break;
      default:
        break;
    }
  }

  const filterFields = isCoordinator
    ? FILTER_FIELDS
    : [FILTER_FIELDS[0]];

  const filterOptions = {
    status: STATUS_OPTIONS,
    advisorId: advisorOptions.map((adv) => ({
      value: adv._id,
      label: adv.fullName,
    })),
  };

  const hasCriteria = Boolean(
    criteria.search || criteria.status || criteria.advisorId || criteria.dateFrom || criteria.dateTo
  );

  // Filtered plans
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (criteria.status && p.status !== criteria.status) {
        return false;
      }
      if (isCoordinator && criteria.advisorId) {
        const planAdvisorId = p.advisor?._id ? String(p.advisor._id) : "";
        if (planAdvisorId !== criteria.advisorId) {
          return false;
        }
      }
      if (isCoordinator && (criteria.dateFrom || criteria.dateTo)) {
        const date = cairoDateKey(p.submittedAt);
        if ((criteria.dateFrom && date < criteria.dateFrom) || (criteria.dateTo && date > criteria.dateTo)) {
          return false;
        }
      }
      if (criteria.search) {
        const q = criteria.search.toLowerCase();
        const studentName = p.student?.fullName?.toLowerCase() || "";
        const studentNumber = p.student?.studentNumber?.toLowerCase() || "";
        const advisorName = p.advisor?.fullName?.toLowerCase() || "";
        const advisorEmail = p.advisor?.gucEmail?.toLowerCase() || "";

        if (
          !studentName.includes(q) &&
          !studentNumber.includes(q) &&
          !advisorName.includes(q) &&
          !advisorEmail.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [plans, criteria, isCoordinator]);

  const total = filteredPlans.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = isCoordinator ? page : Math.min(page, totalPages);
  useViewportPageSize({
    resultsRef, enabled: !isCoordinator && !loading && total > 0,
    pageSize: advisorPageSize, setPageSize: setAdvisorPageSize, setPage,
  });


const paginatedPlans = useMemo(() => {
  const sortedPlans = [...filteredPlans];

  sortedPlans.sort((a, b) => {
    if (sortBy === "submitted-desc") {
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    }

    if (sortBy === "submitted-asc") {
      return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
    }

    if (sortBy === "name-asc") {
      return (a.student?.fullName || "").localeCompare(
        b.student?.fullName || ""
      );
    }

    if (sortBy === "name-desc") {
      return (b.student?.fullName || "").localeCompare(
        a.student?.fullName || ""
      );
    }

    return (a.student?.studentNumber || "").localeCompare(
      b.student?.studentNumber || "",
      undefined,
      { numeric: true }
    );
  });

  const start = (currentPage - 1) * pageSize;
  return sortedPlans.slice(start, start + pageSize);
}, [filteredPlans, currentPage, pageSize, sortBy]);


  const handleSelectDecision = (action) => {
    setDecisionAction(action);
    setResponseNote(
      action === "ACCEPTED"
        ? "Approved. Student course schedule confirmed to complete all graduation requirements within one year."
        : "Plan returned for correction. Please adjust course placements to avoid credit overloads in the final terms."
    );
    setDecisionError(null);
  };

  const handleConfirmDecision = async () => {
    if (!selectedPlan || !decisionAction) return;
    if (!responseNote.trim()) {
      setDecisionError(
        "A response note is required when accepting or rejecting a graduation plan."
      );
      return;
    }

    try {
      setSubmitting(true);
      setDecisionError(null);
      await decideSubmittedGraduationPlan(selectedPlan._id, {
        decision: decisionAction,
        responseNote: responseNote.trim(),
      });

      if (decisionAction === "ACCEPTED") {
        setPlans((prev) =>
          prev.map((p) =>
            p._id === selectedPlan._id
              ? {
                  ...p,
                  status: "ACCEPTED",
                  coordinatorDecision: "ACCEPTED",
                  responseNote: responseNote.trim(),
                }
              : p
          )
        );
        setFeedback(
          `Graduation plan for ${
            selectedPlan.student?.fullName || "student"
          } has been accepted.`
        );
      } else {
        setPlans((prev) => prev.filter((p) => p._id !== selectedPlan._id));
        setFeedback(
          `Graduation plan for ${
            selectedPlan.student?.fullName || "student"
          } rejected and returned to creating advisor as an editable private draft.`
        );
      }

      setSelectedPlan(null);
    } catch (err) {
      setDecisionError(
        err.response?.data?.error?.message || "Failed to submit decision."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className={`space-y-6 ${isCoordinator ? "acl-coordinator-request-footer acl-coordinator-graduation-plans" : ""}`}
      aria-labelledby="graduation-plans-heading"
    >
      {/* PAGE HEADER */}
      <AdvisorPageHeader
        eyebrow={isCoordinator ? "" : "ADVISOR PORTAL"}
        title="Submitted Graduation Plans"
        description={
          isCoordinator
            ? "Review finalized graduation plans submitted by advisors, verify degree completion within one year, and accept or return for correction."
            : "Track finalized graduation plans you submitted for your advising students, monitor coordinator decisions, and review feedback."
        }
        action={location.state?.from ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(location.state.from)}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        ) : isCoordinator ? (
          <PendingWorkBackLink />
        ) : undefined}
      />

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-[#B8DEC9] bg-[#EAF4EF] p-4 text-sm text-[#1E4D38] shadow-sm animate-in fade-in duration-200"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="text-[#1E4D38]/70 hover:text-[#1E4D38] p-1 rounded transition-colors cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* UNIFIED PLANS PANEL */}
      <div
  className={
    isCoordinator
      ? "grid min-w-0 gap-3"
      : "space-y-3"
  }
>
        {/* SEARCH AND FILTERS */}
       
<div
  className={
    isCoordinator
      ? "guc-directory-filter-panel guc-directory-toolbar flex-wrap"
      : "flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm"
  }
>

          <div className={isCoordinator ? "min-w-0 flex-1" : "min-w-[240px] flex-1"}>
            <DirectorySearch
              id="graduation-plans"
              state={{ searchInput }}
              dispatch={dispatch}
              placeholder={
                isCoordinator
                  ? "Search submitted plans by student ID, name, or advisor..."
                  : "Search your submitted plans by student ID or name..."
              }
              ariaLabel="Search graduation plans"
            />
          </div>

          <DirectoryFilters
            id="graduation-plans"
            state={{ criteria }}
            dispatch={dispatch}
            fields={filterFields}
            options={filterOptions}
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
              onClick={fetchPlans}
            >
              Try Again
            </Button>
          </div>
        )}

        {/* TABLE CONTENT */}
        <div ref={resultsRef} className={isCoordinator ? "guc-directory-results acl-directory-sheet overflow-hidden rounded-xl border border-border bg-card" : "guc-directory-results acl-directory-sheet overflow-hidden rounded-xl border border-border bg-card"}>
        {loading ? (
          <MatchedTableSkeleton embedded rows={pageSize} showPagination={false}
            tableClassName={isCoordinator ? "coordinator-submitted-plans-table" : ""}
            loadingLabel="Loading graduation plans"
            columns={planColumns}
          />
        ) : (
          <TableWithoutCheckboxes
            className={isCoordinator ? "coordinator-submitted-plans-table" : "advisor-submitted-plans-table"}
            columns={planColumns}
            rows={paginatedPlans}
            getRowId={(plan) => plan._id}
            emptyMessage={
              hasCriteria ? (
                <FilterResetEmptyState
                  title="No submitted graduation plans found"
                  description="No submitted plans match your current search and filter criteria."
                  onReset={() => dispatch({ type: "criteriaCleared" })}
                />
              ) : isCoordinator ? (
                "There are currently no graduation plans awaiting coordinator review."
              ) : (
                "You have not submitted any graduation plans for your advising students yet."
              )
            }
            onRowClick={(plan) => handleOpenReview(plan)}
          />
        )}

        {/* PAGINATION FOOTER */}
        {isCoordinator ? (<footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {total
              ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                  page * PAGE_SIZE,
                  total
                )} of ${total}`
              : "0 plans"}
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
        </footer>) : (!loading && !error && total > 0 && (
          <AdvisorDirectoryPagination
            page={currentPage}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            itemLabel="plans"
            ariaLabel="Submitted graduation plans pagination"
          />
        ))}
        </div>
         
      </div>

      {/* Advisor-only submitted plan overview: reuse the graduation planning dialog. */}
      {!isCoordinator && selectedPlan && (
        <Dialog open onOpenChange={(open) => { if (!open) setSelectedPlan(null); }}>
          <DialogContent className="advisor-graduation-dialog">
            <DialogHeader className="advisor-graduation-dialog-header">
              <div className="flex items-center gap-3 pr-7">
                <span className="advisor-graduation-dialog-icon"><GraduationCap className="size-6" /></span>
                <div className="min-w-0">
                  <DialogTitle className="text-xl font-bold">Submitted Graduation Plan</DialogTitle>
                  <DialogDescription>{selectedPlan.student?.fullName || "Student"} · {selectedPlan.student?.studentNumber || "—"} · {selectedPlan.student?.major || "—"} · Semester {selectedPlan.student?.currentSemester || "—"}</DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="advisor-graduation-dialog-body space-y-4">
              <div className="advisor-graduation-dialog-stats grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><span>Planned courses</span><strong>{selectedPlan.courseCount}</strong></div>
                <div><span>Total credit hours</span><strong>{selectedPlan.totalCreditHours}</strong></div>
                <div><span>Plan status</span><strong className="advisor-graduation-dialog-status"><PlanStatus value={selectedPlan.status} /></strong></div>
              </div>
              <section className="advisor-graduation-term-panel p-3 space-y-1 text-sm">
                <h3 className="font-semibold">Student profile</h3>
                <p className="advisor-graduation-dialog-muted">GPA: {typeof selectedPlan.student?.gpa === "number" ? selectedPlan.student.gpa.toFixed(2) : "—"} · {String(selectedPlan.student?.academicStanding || "Good").toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}</p>
                <p className="advisor-graduation-dialog-muted break-words">Submitted by: {selectedPlan.advisor?.fullName || "Advisor"}{selectedPlan.advisor?.gucEmail ? ` (${selectedPlan.advisor.gucEmail})` : ""}</p>
                <p className="advisor-graduation-dialog-muted">Submitted: {dateInCairo(selectedPlan.submittedAt)} (Cairo)</p>
              </section>
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide">Planned course schedule</h3>
                {(() => {
                  const groups = new Map();
                  for (const assignment of selectedPlan.courseAssignments || []) {
                    const exitExam = assignment.fulfillmentType === "APPROVED_EXIT_EXAM";
                    const term = assignment.targetAcademicTermId;
                    const season = String(term?.season || "").toLowerCase();
                    const label = exitExam ? "Approved exit exam" : term ? `${season.charAt(0).toUpperCase()}${season.slice(1)} ${term.academicYear || ""}`.trim() || "Scheduled term" : "Unassigned terms";
                    const key = exitExam ? "exit-exam" : String(term?._id || label);
                    if (!groups.has(key)) groups.set(key, { label, exitExam, items: [] });
                    groups.get(key).items.push(assignment);
                  }
                  if (!groups.size) return <p className="advisor-graduation-dialog-muted text-sm">No course assignments recorded.</p>;
                  return Array.from(groups.entries()).map(([key, { label, exitExam, items }]) => {
                    const totalCr = items.reduce((sum, item) => sum + (Number(item.courseId?.creditHours) || 0), 0);
                    return (
                      <details key={key} className="advisor-graduation-term-panel group">
                        <summary className="advisor-graduation-term-toggle list-none [&::-webkit-details-marker]:hidden">
                          <span className="advisor-graduation-dialog-icon">{exitExam ? <FileCheck2 className="size-5" /> : <Calendar className="size-5" />}</span>
                          <span className="min-w-0 flex-1 text-left">
                            <strong className="block">{label}</strong>
                            <span className="advisor-graduation-dialog-muted text-xs">{items.length} {items.length === 1 ? "course" : "courses"}</span>
                          </span>
                          <span className="advisor-graduation-term-credit">{totalCr} Cr.</span>
                          <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
                        </summary>
                        <div className="advisor-graduation-term-courses">
                          {items.map((item, index) => <div key={item._id || index} className="advisor-graduation-course-line"><strong>{item.courseId?.courseCode || "Course"}</strong><span>{item.courseId?.name || ""}</span><span>{item.courseId?.creditHours || 0} Cr.</span></div>)}
                        </div>
                      </details>
                    );
                  });
                })()}
              </section>
              {selectedPlan.responseNote && <section className="advisor-graduation-term-panel p-3 space-y-1 text-sm"><h3 className="font-semibold">Coordinator feedback</h3><p className="whitespace-pre-wrap break-words">{selectedPlan.responseNote}</p></section>}
            </div>
            <div className="advisor-graduation-dialog-footer flex flex-wrap items-center justify-between gap-2">
              <span className="advisor-graduation-dialog-muted text-xs">Submitted graduation plan</span>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setSelectedPlan(null)}>Close</Button>
                {selectedPlan.student?._id && <Button type="button" className="advisor-graduation-dialog-close gap-1.5" onClick={() => navigate(`/advisor/students/${encodeURIComponent(selectedPlan.student._id)}/graduation-plan`, { state: { from: "/advisor/graduation-plans" } })}><Eye className="size-4" /> Inspect Plan</Button>}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* PLAN REVIEW & DECISION MODAL */}
      {isCoordinator && selectedPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setSelectedPlan(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-2xl overflow-hidden my-6 animate-in zoom-in-95 duration-150"
          >
            {/* ── TOP HEADER ── */}
            <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-[#364B62]/10 text-[#364B62] dark:bg-[#364B62]/30 dark:text-blue-300 shadow-2xs">
                  <GraduationCap className="size-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground block">
                    {isCoordinator ? "Coordinator Graduation Plan Review" : "Submitted Graduation Plan"}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-foreground tracking-tight">
                    {selectedPlan.student?.fullName || "Student"}
                    <span className="font-mono text-xs font-normal text-slate-500 ml-2">
                      ({selectedPlan.student?.studentNumber || "—"})
                    </span>
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                disabled={submitting}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* ── SCROLLABLE BODY ── */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {decisionError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0 text-red-600" />
                  <span>{decisionError}</span>
                </div>
              )}

              {isCoordinator && selectedPlan.student?._id && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => navigate(
                      `/coordinator/students/${encodeURIComponent(selectedPlan.student._id)}/graduation-plan`,
                      { state: { from: "/coordinator/graduation-plans" } }
                    )}
                  >
                    View full plan
                  </Button>
                </div>
              )}

              {/* 1. Student Identity & Scope Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Student Profile
                  </span>
                  <div className="font-bold text-sm text-slate-900 dark:text-foreground">
                    {selectedPlan.student?.major || "—"} · Sem{" "}
                    {selectedPlan.student?.currentSemester || "—"}
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    GPA:{" "}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {typeof selectedPlan.student?.gpa === "number"
                        ? selectedPlan.student.gpa.toFixed(2)
                        : "—"}
                    </strong>{" "}
                    · Standing:{" "}
                    <span className="uppercase font-semibold text-emerald-700 dark:text-emerald-400">
                      {selectedPlan.student?.academicStanding || "Good"}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Plan Requirements
                  </span>
                  <div className="font-bold text-sm text-[#364B62] dark:text-blue-300">
                    {selectedPlan.courseCount} Courses ·{" "}
                    {selectedPlan.totalCreditHours} Credit Hours
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    Submitted by:{" "}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {selectedPlan.advisor?.fullName || "Advisor"}
                    </strong>{" "}
                    ({selectedPlan.advisor?.gucEmail})
                  </div>
                </div>
              </div>

              {/* 2. Scheduled Course Assignments Breakdown */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-muted-foreground">
                    Planned Course Schedule
                  </span>
                  <span className="text-[11px] text-slate-400">
                    1-Year Degree Completion Path
                  </span>
                </div>

                <div className="space-y-2.5">
                  {(() => {
                    const assignments = selectedPlan.courseAssignments || [];
                    if (assignments.length === 0) {
                      return (
                        <div className="p-4 text-center text-slate-400 border border-dashed rounded-xl">
                          No course assignments recorded.
                        </div>
                      );
                    }

                    // Group by term or exit exam
                    const groups = {};
                    assignments.forEach((a) => {
                      let termLabel = "Unassigned Terms";
                      if (a.fulfillmentType === "APPROVED_EXIT_EXAM") {
                        termLabel = "Fulfill via Approved Exit Exam";
                      } else if (a.targetAcademicTermId) {
                        termLabel =
                          `${a.targetAcademicTermId.season || ""} ${
                            a.targetAcademicTermId.academicYear || ""
                          }`.trim() || "Scheduled Term";
                      }
                      if (!groups[termLabel]) groups[termLabel] = [];
                      groups[termLabel].push(a);
                    });

                    return Object.entries(groups).map(([term, items]) => {
                      const totalCr = items.reduce(
                        (sum, item) =>
                          sum + (item.courseId?.creditHours || 0),
                        0
                      );
                      
return (
  <div
    key={term}
    className="overflow-hidden rounded-xl border border-border bg-card"
  >
    {isCoordinator ? (
      <>
        {/* Original Coordinator semester header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-border dark:bg-muted/40">
          <span className="text-xs font-bold text-slate-800 dark:text-foreground">
            {term}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {items.length} course{items.length === 1 ? "" : "s"} · {totalCr} Cr.
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-border/60">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50/50"
            >
              <div>
                <span className="mr-2 font-bold text-[#364B62] dark:text-blue-300">
                  {item.courseId?.courseCode || "Course"}
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  {item.courseId?.name || ""}
                </span>
              </div>
              <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                {item.courseId?.creditHours || 0} Cr.
              </Badge>
            </div>
          ))}
        </div>
      </>
    ) : (
      <details className="group">
        {/* Advisor collapsible semester header */}
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-muted/50 px-4 py-3 transition-colors hover:bg-muted">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-foreground">
              {term}
            </span>
          </div>

          <div className="flex items-center gap-3">
           <Badge
  variant="outline"
  className="graduation-mint-badge shrink-0"
>
              {items.length} course{items.length === 1 ? "" : "s"} · {totalCr} Cr.
            </Badge>

            <span
              aria-hidden="true"
              className="text-muted-foreground transition-transform group-open:rotate-180"
            >
              ▾
            </span>
          </div>
        </summary>

        <div className="divide-y divide-border/60 border-t border-border">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/30"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-semibold text-primary">
                  {item.courseId?.courseCode || "Course"}
                </span>

                <span className="text-sm text-foreground">
                  {item.courseId?.name || ""}
                </span>
              </div>

              <Badge
                variant="outline"
                className="shrink-0 font-mono text-xs"
              >
                {item.courseId?.creditHours || 0} Cr.
              </Badge>
            </div>
          ))}
        </div>
      </details>
    )}
  </div>
);

                    });
                  })()}
                </div>
              </div>

              {/* 3. Decision Selection (for coordinators) */}
              {isCoordinator && selectedPlan.status === "SUBMITTED" && (
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-border">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-muted-foreground block">
                    Coordinator Review Decision
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectDecision("ACCEPTED")}
                      className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                        decisionAction === "ACCEPTED"
                          ? "border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-2xs"
                          : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                          decisionAction === "ACCEPTED"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300"
                        }`}
                      >
                        {decisionAction === "ACCEPTED" && (
                          <div className="size-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                          Accept Plan
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                          Confirm degree completion within 1 year
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectDecision("REJECTED")}
                      className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                        decisionAction === "REJECTED"
                          ? "border-red-600 bg-red-50/80 dark:bg-red-950/40 text-red-950 dark:text-red-100 shadow-2xs"
                          : "border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                          decisionAction === "REJECTED"
                            ? "border-red-600 bg-red-600 text-white"
                            : "border-slate-300"
                        }`}
                      >
                        {decisionAction === "REJECTED" && (
                          <div className="size-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                          Return for Correction
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                          Revert to private draft with feedback
                        </div>
                      </div>
                    </button>
                  </div>

                  {decisionAction && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-900 dark:text-foreground flex items-center gap-1">
                          Coordinator Response Note
                          <span className="text-red-500 font-bold">*</span>
                        </label>
                        <span className="text-[10px] text-slate-400">
                          {decisionAction === "ACCEPTED"
                            ? "Records completion audit confirmation"
                            : "Explains required changes to advisor"}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={responseNote}
                        onChange={(e) => setResponseNote(e.target.value)}
                        placeholder={
                          decisionAction === "ACCEPTED"
                            ? "Enter confirmation note confirming 1-year graduation viability..."
                            : "Enter required corrections explaining needed changes to the advisor..."
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-input bg-white dark:bg-background px-3 py-2.5 text-xs text-slate-900 dark:text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#364B62] focus:border-transparent transition-all shadow-2xs"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ── FOOTER ACTIONS ── */}
            <div className="p-4 bg-slate-50/80 dark:bg-muted/30 border-t border-slate-100 dark:border-border flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedPlan(null)}
                disabled={submitting}
                className="text-slate-700 hover:bg-slate-100"
              >
                Close
              </Button>

              {!isCoordinator && selectedPlan.student?._id && (
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={() => navigate(
                    `/advisor/students/${encodeURIComponent(selectedPlan.student._id)}/graduation-plan`,
                    { state: { from: "/advisor/graduation-plans" } }
                  )}
                  className="gap-1.5"
                >
                  <Eye className="size-4" />
                  Inspect Plan
                </Button>
              )}

              {isCoordinator &&
                selectedPlan.status === "SUBMITTED" &&
                decisionAction && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={submitting || !responseNote.trim()}
                    onClick={handleConfirmDecision}
                    className={`font-semibold shadow-xs gap-1.5 ${
                      decisionAction === "ACCEPTED"
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-red-600 hover:bg-red-700 text-white"
                    }`}
                  >
                    {submitting && (
                      <RefreshCw className="size-3.5 animate-spin" />
                    )}
                    {decisionAction === "ACCEPTED"
                      ? "Confirm Acceptance"
                      : "Confirm Return to Draft"}
                  </Button>
                )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Calendar, FileCheck2 } from "lucide-react";

export default CoordinatorGraduationPlansPage;