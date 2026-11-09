


import {
  Eye,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import PageLoadingFallback from "@/components/shared/PageLoadingFallback.jsx";

import TableWithCheckboxes from "@/components/advising/TableWithCheckboxes.jsx";
import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes.jsx";
import ScheduleStatusBadge from "@/components/advising/ScheduleStatusBadge.jsx";
import AdvisorDirectoryPagination from "@/components/advising/AdvisorDirectoryPagination.jsx";

/* Academic Standing Badge */

function AcademicStandingBadge({ standing }) {
  if (!standing) return "—";

  const value = String(standing).toLowerCase();

  const good =
    value === "good_academic_standing" ||
    value === "good_standing";

  return (
    <span
      className={
        good
          ? "guc-table-badge guc-table-badge--success"
          : "guc-table-badge guc-table-badge--warning"
      }
    >
      {good ? (
        <CheckCircle2 size={15} aria-hidden="true" />
      ) : (
        <AlertTriangle size={15} aria-hidden="true" />
      )}

      {good
        ? "Good Standing"
        : value.includes("warning")
          ? "Academic Warning"
          : String(standing).replaceAll("_", " ")}
    </span>
  );
}

/* Advising Directory Columns */

const advisingColumns = [
  {
    key: "studentNumber",
    label: "Student Number",
    render: (student) => (
      <strong className="guc-reference-student-number">
        {student.studentNumber || "—"}
      </strong>
    ),
  },
  {
    key: "fullName",
    label: "Student Name",
    render: (student) => (
      <strong className="guc-reference-student-name">
        {student.fullName || "—"}
      </strong>
    ),
  },
  {
    key: "major",
    label: "Major",
    render: (student) => student.major || "—",
  },
  {
    key: "currentSemester",
    label: "Semester",
    render: (student) => student.currentSemester ?? "—",
  },
  {
    key: "gpa",
    label: "GPA",
    render: (student) =>
      student.gpa != null &&
      Number.isFinite(Number(student.gpa))
        ? Number(student.gpa).toFixed(2)
        : "—",
  },
  {
    key: "academicStanding",
    label: "Academic Standing",
    render: (student) => (
      <AcademicStandingBadge
        standing={student.academicStanding}
      />
    ),
  },
  {
    key: "workflowStatus",
    label: "Workflow Status",
    render: (student) => (
      <ScheduleStatusBadge
        status={student.workflowStatus}
      />
    ),
  },
];

/* Advising Directory Results */

export function AdvisingDirectoryResults({
  students = [],
  meta,
  loading = false,
  error = false,
  onRetry,
  onSelectStudent,
  onPageChange,
  selectable = false,
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-10">
        <PageLoadingFallback />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-destructive/30 bg-card p-6"
      >
        <p className="mb-3 font-semibold text-destructive">
          Unable to load advising students.
        </p>

        {onRetry && (
          <Button
            type="button"
            size="sm"
            onClick={onRetry}
          >
            Try again
          </Button>
        )}
      </div>
    );
  }

  const total = meta?.total ?? students.length;
  const page = meta?.page ?? 1;
  const pageSize =
    meta?.pageSize ??
    meta?.limit ??
    (students.length || 10);

  const TableComponent = selectable
    ? TableWithCheckboxes
    : TableWithoutCheckboxes;

  return (
    <section
      className="guc-directory-results"
      aria-label="Advising student results"
    >
      <TableComponent
        columns={advisingColumns}
        rows={students}
        getRowId={(student) => student.id}
        emptyMessage="No students match your search and filters."
        renderActions={(student) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="guc-reference-view-button guc-student-view-button"
            disabled={!onSelectStudent}
            onClick={() =>
              onSelectStudent?.(student.id)
            }
          >
            <Eye size={16} strokeWidth={2.2} />
            <span>View</span>
          </Button>
        )}
      />

      <AdvisorDirectoryPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
      />
    </section>
  );
}
