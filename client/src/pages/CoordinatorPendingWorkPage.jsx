import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ClipboardList, Users } from "lucide-react";
import DirectoryTabs from "@/components/advising/DirectoryTabs.jsx";
import { buttonVariants } from "@/components/ui/button-variants.js";
import { Button } from "@/components/ui/button";
import { getPendingWork } from "../api/pendingWork.js";
import { getStudentDirectoryOptions } from "../api/students.js";

const initialFilters = {
  studentType: "",
  advisorId: "",
  requestType: "",
  page: 1,
  pageSize: 20,
};

const requestTypes = [
  ["", "All request types"],
  ["any", "Any pending request"],
  ["group_swap", "Group swap"],
  ["slot_change", "Slot change"],
  ["extra_hours", "Extra hours"],
  ["mandatory_course_removal", "Mandatory course removal"],
  ["exit_exam", "Exit exam"],
];

const dashboardViews = [
  { id: "workflows", label: "Student Workflows", icon: Users },
  { id: "summary", label: "Grouped Summary", icon: ClipboardList },
];

const workflowColumns = [
  "Student",
  "Type",
  "Advisor",
  "Workflow",
  "Blocking Step",
  "Pending",
  "Actions",
];

function formatLabel(value) {
  if (!value) return "None";

  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function PendingWorkSkeleton({ view }) {
  if (view === "summary") {
    return (
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading grouped summary" aria-busy="true">
        {["Student Types", "Advisors", "Request Types"].map((title) => (
          <div key={title} className="space-y-3 rounded-xl border border-border bg-card p-4" aria-hidden="true">
            <h2 className="font-semibold">{title}</h2>
            <span className="acl-skeleton-line w-3/4" />
            <span className="acl-skeleton-line w-1/2" />
          </div>
        ))}
      </section>
    );
  }
  return (
    <section
      className="acl-directory-skeleton"
      role="status"
      aria-label="Loading student workflows"
      aria-busy="true"
    >
      <div className="overflow-x-auto" aria-hidden="true">
        <table className="acl-skeleton-table text-left text-sm">
          <thead>
            <tr>
              {workflowColumns.map((heading) => (
                <th key={heading} scope="col" className="p-3">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }, (_, row) => (
              <tr key={row}>
                {workflowColumns.map((heading) => (
                  <td key={heading} className="p-3">
                    <span className="acl-skeleton-line w-3/4" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GroupCard({ title, items, advisorNames }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>

      <div className="mt-3 space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No matching groups.
          </p>
        ) : (
          items.map((item) => {
            const label =
              title === "Advisors"
                ? item.key === "unassigned"
                  ? "Unassigned"
                  : advisorNames.get(item.key) ??
                    "Unknown advisor"
                : formatLabel(item.key);

            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span className="min-w-0 break-words font-medium">
                  {label}
                </span>

                <span className="shrink-0 text-right text-muted-foreground">
                  {item.studentCount} students
                  <span className="block">
                    {item.pendingRequestCount} requests
                  </span>
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function CoordinatorPendingWorkPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const [view, setView] = useState("workflows");
  const [filters, setFilters] = useState(initialFilters);

  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [groups, setGroups] = useState(null);

  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] =
    useState(true);
  const [advisorsError, setAdvisorsError] = useState("");

  const [expandedStudent, setExpandedStudent] =
    useState(null);

  const advisorNames = useMemo(
    () =>
      new Map(
        advisors.map((advisor) => [
          advisor.value,
          advisor.label,
        ]),
      ),
    [advisors],
  );

  const inputClass =
    "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  // Load advisor options from the existing student directory API.
  useEffect(() => {
    const controller = new AbortController();

    async function loadAdvisors() {
      setAdvisorsLoading(true);
      setAdvisorsError("");

      try {
        const response = await getStudentDirectoryOptions({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setAdvisors(response.data?.advisors ?? []);
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setAdvisorsError(
          requestError?.message ??
            "Unable to load advisors.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setAdvisorsLoading(false);
        }
      }
    }

    loadAdvisors();

    return () => controller.abort();
  }, []);

  // Fetch dashboard records when filters or refresh change.
  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      setStatus("loading");
      setError("");

      try {
        const response = await getPendingWork(filters, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setStudents(response.data ?? []);
        setMeta(response.meta ?? null);
        setGroups(response.groups ?? null);
        setStatus("success");
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setStudents([]);
        setMeta(null);
        setGroups(null);
        setError(
          requestError?.message ??
            "Unable to load the pending-work dashboard.",
        );
        setStatus("error");
      }
    }

    loadDashboard();

    return () => controller.abort();
  }, [filters, reloadKey, workflowRevision]);

  function updateFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
      page: 1,
    }));

    setExpandedStudent(null);
  }

  function resetFilters() {
    setFilters({ ...initialFilters });
    setExpandedStudent(null);
  }

  function retryDashboard() {
    setReloadKey((value) => value + 1);
  }

  return (
    <main className="guc-redesigned-directory space-y-4">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">
          Pending Work Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor student workflows, blocking steps, and outstanding requests.
        </p>
      </header>

      <DirectoryTabs views={dashboardViews} selectedId={view} onSelect={setView} label="Pending work views" />

      <section aria-label="Pending work filters" className="rounded-xl border border-border bg-card p-4">
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          {/* Student Type */}
          <div>
            <label
              htmlFor="pending-student-type"
              className="mb-2 block text-sm font-medium"
            >
              Student Type
            </label>

            <select
              id="pending-student-type"
              className={inputClass}
              value={filters.studentType}
              onChange={(event) =>
                updateFilter(
                  "studentType",
                  event.target.value,
                )
              }
            >
              <option value="">All students</option>
              <option value="NORMAL">Normal</option>
              <option value="ADVISING">Advising</option>
            </select>
          </div>

          {/* Request Type */}
          <div>
            <label
              htmlFor="pending-request-type"
              className="mb-2 block text-sm font-medium"
            >
              Request Type
            </label>

            <select
              id="pending-request-type"
              className={inputClass}
              value={filters.requestType}
              onChange={(event) =>
                updateFilter(
                  "requestType",
                  event.target.value,
                )
              }
            >
              {requestTypes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Advisor Dropdown */}
          <div>
            <label
              htmlFor="pending-advisor"
              className="mb-2 block text-sm font-medium"
            >
              Advisor
            </label>

            <select
              id="pending-advisor"
              className={inputClass}
              value={filters.advisorId}
              disabled={advisorsLoading || Boolean(advisorsError)}
              onChange={(event) =>
                updateFilter(
                  "advisorId",
                  event.target.value,
                )
              }
            >
              <option value="">
                {advisorsLoading
                  ? "Loading advisors..."
                  : "All advisors"}
              </option>

              {advisors.map((advisor) => (
                <option
                  key={advisor.value}
                  value={advisor.value}
                >
                  {advisor.label}
                </option>
              ))}
            </select>

            {advisorsError && (
              <p
                role="alert"
                className="mt-2 text-sm text-destructive"
              >
                {advisorsError}
              </p>
            )}
          </div>
          <Button type="button" variant="outline" className="mt-7 justify-self-start" onClick={resetFilters}>
            Reset Filters
          </Button>
        </div>
      </section>

      {/* Loading state */}
      {status === "loading" && <PendingWorkSkeleton view={view} />}

      {/* Error state */}
      {status === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-destructive p-4"
        >
          <p className="text-sm text-destructive">
            {error}
          </p>

          <Button
            type="button"
            variant="outline"
            className="mt-3"
            onClick={retryDashboard}
          >
            Try Again
          </Button>
        </div>
      )}

      {/* Dashboard results */}
      {status === "success" && view === "summary" && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <GroupCard
            title="Student Types"
            items={groups?.byStudentType ?? []}
            advisorNames={advisorNames}
          />

          <GroupCard
            title="Advisors"
            items={groups?.byAdvisor ?? []}
            advisorNames={advisorNames}
          />

          <GroupCard
            title="Request Types"
            items={groups?.byRequestType ?? []}
            advisorNames={advisorNames}
          />
        </section>
      )}

      {status === "success" && view === "workflows" && (
        <section aria-label="Student workflows" className="rounded-xl border border-border bg-card">
          <p className="border-b border-border px-4 py-2 text-sm text-muted-foreground">
            {meta?.total ?? 0} matching students
          </p>

          {students.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground">
              No students match the current filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    {workflowColumns.map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="p-3"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-border">
                  {students.map((student) => (
                    <tr
                      key={student.id}
                      className="align-top hover:bg-muted/30"
                    >
                      {/* Student */}
                      <td className="p-3">
                        <p className="font-medium">
                          {student.fullName ??
                            "Unknown student"}
                        </p>

                        <p className="text-muted-foreground">
                          {student.studentNumber}
                        </p>
                      </td>

                      {/* Student Type */}
                      <td className="p-3">
                        {formatLabel(student.studentType)}
                      </td>

                      {/* Advisor */}
                      <td className="p-3">
                        {student.assignedAdvisor?.fullName ??
                          "Unassigned"}
                      </td>

                      {/* Workflow */}
                      <td className="p-3">
                        {formatLabel(student.workflowStatus)}
                      </td>

                      {/* Blocking Step */}
                      <td className="p-3">
                        {student.blockingStep
                          ? formatLabel(student.blockingStep)
                          : "None"}
                      </td>

                      {/* Pending Requests */}
                      <td className="p-3">
                        <span className="inline-flex rounded-md bg-muted px-3 py-1 font-medium">
                          {student.pendingRequestCount ?? 0}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-expanded={
                              expandedStudent === student.id
                            }
                            onClick={() =>
                              setExpandedStudent((current) =>
                                current === student.id
                                  ? null
                                  : student.id,
                              )
                            }
                          >
                            {expandedStudent === student.id
                              ? "Hide Requests"
                              : "View Requests"}
                          </Button>

                          <Link
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                            to={`/coordinator/students/${encodeURIComponent(
                              student.id,
                            )}/schedule`}
                          >
                            View Schedule
                          </Link>
                        </div>

                        {/* Expanded Requests */}
                        {expandedStudent === student.id && (
                          <div className="mt-3 space-y-2">
                            {(student.requests ?? []).length === 0 ? (
                              <p className="text-muted-foreground">
                                No recorded requests.
                              </p>
                            ) : (
                              student.requests.map((request) => (
                                <div
                                  key={`${request.requestType}-${request.id}`}
                                  className="rounded-md border border-border p-2 text-xs"
                                >
                                  <p className="font-medium">
                                    {formatLabel(
                                      request.requestType,
                                    )}
                                  </p>

                                  <p>
                                    Status:{" "}
                                    {formatLabel(request.status)}
                                  </p>

                                  <p className="text-muted-foreground">
                                    {request.isPending
                                      ? "Outstanding"
                                      : "Completed/closed"}
                                  </p>

                                  {request.submittedAt && (
                                    <p className="text-muted-foreground">
                                      Submitted:{" "}
                                      {new Date(
                                        request.submittedAt,
                                      ).toLocaleString("en-EG", {
                                        timeZone: "Africa/Cairo",
                                      })}
                                    </p>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
            <p className="text-sm text-muted-foreground">
              Page {meta?.page ?? 1} of{" "}
              {Math.max(meta?.totalPages ?? 0, 1)}
            </p>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={filters.page <= 1}
                onClick={() => {
                  setExpandedStudent(null);
                  setFilters((current) => ({
                    ...current,
                    page: current.page - 1,
                  }));
                }}
              >
                Previous
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={
                  filters.page >= (meta?.totalPages ?? 0)
                }
                onClick={() => {
                  setExpandedStudent(null);
                  setFilters((current) => ({
                    ...current,
                    page: current.page + 1,
                  }));
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
