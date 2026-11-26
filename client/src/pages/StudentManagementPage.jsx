import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { ArrowLeft } from "lucide-react";
import { getAdvisingStudent, toDirectoryView } from "../api/advisingStudents.js";
import CoordinatorStudentOverview from "../features/student-management/CoordinatorStudentOverview.jsx";
import AdminAccountStatusDialog from "../features/student-management/AdminAccountStatusDialog.jsx";
import DirectoryTabs from "../components/advising/DirectoryTabs.jsx";
import ScheduleStatusBadge from "../components/advising/ScheduleStatusBadge.jsx";
import { displayStatus } from "../features/advising-directory/presentation.js";
import "./coordinator-advising-details.css";
import { Button } from "@/components/ui/button";

import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import AdvisorDirectoryPagination from "@/components/advising/AdvisorDirectoryPagination.jsx";

import { getStudent } from "../api/students.js";
import TableEmptyState from "@/components/shared/TableEmptyState.jsx";
import { StudentDirectoryControls } from "../features/student-management/StudentDirectoryControls.jsx";
import { StudentDirectorySkeleton } from "../features/student-management/StudentDirectorySkeleton.jsx";
import { StudentDirectoryTable } from "../features/student-management/StudentDirectoryTable.jsx";
import { StudentDetails, StudentDetailsSkeleton } from "../features/student-management/StudentDetails.jsx";
import useViewportPageSize from "../features/shared/useViewportPageSize.js";
import { useStudentDirectory } from "../features/student-management/useStudentDirectory.js";

const ignoreResizePage = () => {}; // Updating pageSize already resets page in the directory criteria.

export default function StudentManagementPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const location = useLocation();
  const navigate = useNavigate();
  const directoryResultsRef = useRef(null);
  const detailsRequest = useRef(null);
  const requestedStudentId = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [accountTarget, setAccountTarget] = useState(null);

  const [selectedStudent, setSelectedStudent] =
    useState(null);

  const [detailsStatus, setDetailsStatus] =
    useState("idle");

  const [detailsError, setDetailsError] =
    useState("");

  const isAdministratorView =
    location.pathname.startsWith("/admin/");

  const isCoordinatorView =
    location.pathname.startsWith("/coordinator/");

  const profileStudentId = searchParams.get("studentId");
  useEffect(() => {
    if (isAdministratorView && profileStudentId) {
      navigate(`/admin/students/${encodeURIComponent(profileStudentId)}`, { replace: true });
    }
  }, [isAdministratorView, profileStudentId, navigate]);

  const {
    criteria,
    students,
    meta,
    status,
    resizing,
    error,
    options,
    optionsStatus,
    optionsError,
    updateCriterion,
    resetFilters,
    retryStudents,
    retryOptions,
  } = useStudentDirectory({
    active: !selectedStudent && detailsStatus !== "loading",
    locationKey: location.key,
    workflowRevision,
  });

  const [skeletonRows] = useState(() => Math.min(criteria.pageSize, 10));
  const resizeDirectory = useCallback(size => updateCriterion("pageSize", size), [updateCriterion]);
  useViewportPageSize({
    resultsRef: directoryResultsRef,
    enabled: status === "success",
    estimatedRowHeight: 68,
    pageSize: criteria.pageSize,
    setPageSize: resizeDirectory,
    setPage: ignoreResizePage,
  });

  const handleViewStudent = useCallback(
    async (studentId, { signal } = {}) => {
      if (signal?.aborted) return;

      detailsRequest.current?.abort();
      requestedStudentId.current = studentId;
      const request = new AbortController();
      detailsRequest.current = request;
      const requestSignal = signal
        ? AbortSignal.any([signal, request.signal])
        : request.signal;

      setDetailsStatus("loading");
      setDetailsError("");
      setSelectedStudent(null);

      try {
        const result = await getStudent(studentId, {
          signal: requestSignal,
        });

        if (requestSignal.aborted) return;

        let record = result.data;
        if (isAdministratorView && record.studentType === "ADVISING") {
          const advisingResponse = await getAdvisingStudent(studentId, { signal: requestSignal });
          if (requestSignal.aborted) return;
          const advising = toDirectoryView(advisingResponse.data);
          record = { ...record, ...advising, studentType: "ADVISING",
            assignedAdvisor: record.assignedAdvisor ?? advising.assignedAdvisor };
        }
        setSelectedStudent(record);
        setDetailsStatus("success");
      } catch (requestError) {
        if (requestSignal.aborted) return;

        setSelectedStudent(null);
        setDetailsError(
          requestError?.message ??
            "Unable to load student details."
        );
        setDetailsStatus("error");
      }
    },
    [isAdministratorView]
  );

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;

      if (profileStudentId) {
        return handleViewStudent(profileStudentId, {
          signal: controller.signal,
        });
      }

      requestedStudentId.current = null;
      setSelectedStudent(null);
      setDetailsStatus("idle");
      setDetailsError("");
    });

    return () => {
      controller.abort();
      detailsRequest.current?.abort();
    };
  }, [profileStudentId, handleViewStudent, location.key]);

  const lastDetailsRevision = useRef(workflowRevision);
  useEffect(() => {
    if (lastDetailsRevision.current === workflowRevision) return;
    lastDetailsRevision.current = workflowRevision;
    const studentId = profileStudentId ?? requestedStudentId.current;
    if (studentId) handleViewStudent(studentId);
  }, [workflowRevision, profileStudentId, handleViewStudent]);

  const hasActiveSearchOrFilters = Boolean(
    criteria.search ||
    Object.entries(criteria).some(
      ([key, value]) => !["search", "page", "pageSize"].includes(key) && value !== ""
    )
  );

  function handleAccountStatusUpdated(updatedUser) {
    setSelectedStudent((currentStudent) => {
      if (!currentStudent) {
        return currentStudent;
      }

      return {
        ...currentStudent,
        accountStatus: updatedUser.accountStatus,
      };
    });
  }

  if (detailsStatus === "loading") {
    return <StudentDetailsSkeleton />;
  }

  if (selectedStudent) {
    const studentId = selectedStudent.id ?? selectedStudent._id;
    const portal = isCoordinatorView ? "coordinator" : "admin";
    const actions = [];

    if (studentId) {
      actions.push({
        label: "View Schedule",
        to: `/${portal}/students/${encodeURIComponent(studentId)}/schedule`,
        primary: true,
      });

      if (isCoordinatorView && selectedStudent.studentType === "ADVISING") {
        actions.push({
          label: "View Academic Records",
          to: `/coordinator/students/${encodeURIComponent(studentId)}/academic-records`,
        });
        actions.push({
          label: "Mandatory Courses",
          to: `/coordinator/students/${encodeURIComponent(studentId)}/mandatory-courses`,
        });
        actions.push({
          label: "Scheduling Review",
          to: `/coordinator/students/${encodeURIComponent(studentId)}/scheduling-review`,
        });
      }
    }

    if (isAdministratorView) {
      const initials = (selectedStudent.fullName ?? "").trim().split(/\s+/)
        .slice(0, 2).map((part) => part[0]).join("").toUpperCase();
      const backToStudents = () => {
        requestedStudentId.current = null;
        detailsRequest.current?.abort();
        setSelectedStudent(null);
        setDetailsStatus("idle");
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("studentId");
        setSearchParams(nextParams, { replace: true });
      };
      return (
        <main className={`coordinator-group-one coordinator-profile-workspace admin-student-profile ${
          selectedStudent.studentType === "ADVISING" ? "coordinator-advising-details" : "coordinator-normal-details"
        }`}>
          <header className="student-workspace-header">
            <div className="student-workspace-identity">
              <button type="button" className="admin-student-back-link" onClick={backToStudents}>
                <ArrowLeft size={16} aria-hidden="true" /> Back to students
              </button>
              <div className="student-workspace-person">
                <span className="student-workspace-avatar" aria-hidden="true">{initials || "—"}</span>
                <div>
                  <h1>{selectedStudent.fullName ?? "Student details"}</h1>
                  <p>{[selectedStudent.studentNumber, selectedStudent.gucEmail].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="student-workspace-status">
                  <ScheduleStatusBadge status={selectedStudent.workflowStatus} />
                  <p>{displayStatus(selectedStudent.studentType)} student</p>
                </div>
              </div>
            </div>
            <div className="coordinator-student-nav-row">
              <DirectoryTabs variant="workspace" selectedId="overview" label="Student details sections"
                views={[
                  { id: "overview", label: "Overview", to: `${location.pathname}?studentId=${encodeURIComponent(studentId)}` },
                  { id: "schedule", label: "Schedule", to: `/admin/students/${encodeURIComponent(studentId)}/schedule` },
                ]} />
            </div>
          </header>
          <section className="coordinator-profile-content" aria-label="Student overview">
            <CoordinatorStudentOverview studentOverride={selectedStudent} isAdmin />
          </section>
        </main>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              requestedStudentId.current = null;
              detailsRequest.current?.abort();
              setSelectedStudent(null);
              setDetailsStatus("idle");
              if (searchParams.get("studentId")) {
                const nextParams = new URLSearchParams(searchParams);
                nextParams.delete("studentId");
                setSearchParams(nextParams, { replace: true });
              }
            }}
            className="h-8 gap-1.5 text-xs font-medium"
          >
            <ArrowLeft className="size-3.5" />
            Back to students
          </Button>
        </div>

        <StudentDetails
          student={selectedStudent}
          actions={actions}
          onAccountStatusUpdated={handleAccountStatusUpdated}
          canManageAccount={isAdministratorView}
        />
      </div>
    );
  }

  return (
    <main className={`advisor-directory-page guc-redesigned-directory guc-attention-page guc-advising-directory-listing student-management-directory${isAdministratorView ? " admin-directory-account-status" : ""}`}>
      {isAdministratorView && accountTarget && (
        <AdminAccountStatusDialog student={accountTarget}
          onClose={() => setAccountTarget(null)}
          onRefresh={retryStudents} />
      )}
      <AdvisorPageHeader
        eyebrow={
          isCoordinatorView
            ? "COORDINATOR PORTAL"
            : "ADMINISTRATOR PORTAL"
        }
        title="Students"
        description="Search, filter, and review GUC student records."
      />

      <StudentDirectoryControls
        criteria={criteria}
        options={options}
        optionsStatus={optionsStatus}
        updateCriterion={updateCriterion}
        resetFilters={resetFilters}
        retryOptions={retryOptions}
      />

      {optionsStatus === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 p-4"
        >
          <p className="font-medium">
            Unable to load filter options
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {optionsError}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={retryOptions}>
            Retry loading filters
          </Button>
        </div>
      )}

      {status === "loading" && (
        <StudentDirectorySkeleton rows={skeletonRows} showAccountStatus={isAdministratorView} />
      )}

      {status === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 p-6"
        >
          <p className="font-medium">
            Unable to load students
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {error}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={retryStudents}>
            Retry loading students
          </Button>
        </div>
      )}

      {detailsStatus === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 p-6"
        >
          <p className="font-medium">
            Unable to load student details
          </p>

          <p className="mt-1 text-sm text-muted-foreground">
            {detailsError}
          </p>
          {requestedStudentId.current && (
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => handleViewStudent(requestedStudentId.current)}>
              Retry student details
            </Button>
          )}
        </div>
      )}

      {status === "success" && (
        <section ref={directoryResultsRef} className="guc-directory-results acl-directory-sheet" aria-label="Student directory results" aria-busy={resizing || undefined} inert={resizing || undefined}>
          {students.length === 0 ? (
            <TableEmptyState
              title={hasActiveSearchOrFilters
                ? "No matching students"
                : "No students found"}
              description={hasActiveSearchOrFilters
                ? "Try another search or clear your filters to see more students."
                : "There are no student records available to display."}
              onClear={resetFilters}
              showAction={hasActiveSearchOrFilters}
            />
          ) : (
            <>
              <StudentDirectoryTable
                students={students}
                onChangeAccountStatus={isAdministratorView ? setAccountTarget : undefined}
                onViewStudent={(studentId) => {
                  const student = students.find(
                    (item) => String(item.id) === String(studentId)
                  );

                  if (isAdministratorView || (isCoordinatorView && student?.studentType === "ADVISING")) {
                    navigate(
                      `/${isCoordinatorView ? "coordinator" : "admin"}/students/${encodeURIComponent(studentId)}`
                    );
                    return;
                  }

                  handleViewStudent(studentId);
                }}
              />
              <AdvisorDirectoryPagination
                page={meta.page}
                pageSize={meta.pageSize ?? criteria.pageSize}
                total={meta.total}
                onPageChange={(page) => updateCriterion("page", page)}
              />
            </>
          )}
        </section>
      )}
    </main>
  );
}