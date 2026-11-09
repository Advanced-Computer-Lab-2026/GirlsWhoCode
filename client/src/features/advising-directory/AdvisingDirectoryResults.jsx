


import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Clock3,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { displayStatus } from "./presentation.js";
import PageLoadingFallback from "@/components/shared/PageLoadingFallback.jsx";

function WorkflowBadge({ status }) {
  const value = String(status ?? "").toLowerCase();

  const processed = value === "processed";
  const draft = value === "draft";
  const review = value === "ready_for_student_review";

  const className = processed
    ? "guc-table-badge guc-table-badge--success"
    : draft || review
      ? "guc-table-badge guc-table-badge--warning"
      : "guc-table-badge guc-table-badge--neutral";

  const Icon = processed
    ? CheckCircle2
    : draft || review
      ? FileText
      : Clock3;

  return (
    <span className={className}>
      <Icon size={15} />
      {displayStatus(status)}
    </span>
  );
}

function AcademicStandingBadge({ standing }) {
  if (!standing) {
    return <span className="text-muted-foreground">—</span>;
  }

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
        <CheckCircle2 size={15} />
      ) : (
        <AlertTriangle size={15} />
      )}
      {good
        ? "Good Standing"
        : value.includes("warning")
          ? "Academic Warning"
          : standing.replaceAll("_", " ")}
    </span>
  );
}

export function AdvisingDirectoryResults({
  students = [],
  meta,
  loading = false,
  error = false,
  onRetry,
  onSelectStudent,
  onPageChange,
}) {
  const [selectedIds, setSelectedIds] = useState([]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-10">
        <PageLoadingFallback />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-destructive/30 bg-card p-6">
        <p className="mb-3 font-semibold text-destructive">
          Unable to load advising students.
        </p>
        {onRetry && (
          <Button onClick={onRetry} size="sm">
            Try again
          </Button>
        )}
      </div>
    );
  }

  const total = meta?.total ?? students.length;
  const page = meta?.page ?? 1;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);

  const visibleIds = students.map((student) => student.id);
  const allSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) => selectedIds.includes(id));

  function toggleStudent(id) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id]
    );
  }

  function toggleAll() {
    setSelectedIds((current) =>
      allSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])]
    );
  }

  return (
    <section
      className="guc-reference-students-table"
      aria-label="Advising student results"
    >
      <div className="guc-reference-table-scroll">
        <table>
          <caption className="sr-only">
            Advising students directory
          </caption>

          <thead>
            <tr>
              <th className="guc-reference-checkbox-col">
                <input
                  type="checkbox"
                  aria-label="Select all students on this page"
                  checked={allSelected}
                  onChange={toggleAll}
                />
              </th>
              <th>Student Number </th>
              <th>Student Name </th>
              <th>Major </th>
              <th>Semester </th>
              <th>GPA </th>
              <th>Academic Standing </th>
              <th>Workflow Status </th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={9} className="guc-reference-empty">
                  No students match your search and filters.
                </td>
              </tr>
            ) : (
              students.map((student) => (
                <tr key={student.id}>
                  <td className="guc-reference-checkbox-col">
                    <input
                      type="checkbox"
                      aria-label={`Select ${student.fullName}`}
                      checked={selectedIds.includes(student.id)}
                      onChange={() => toggleStudent(student.id)}
                    />
                  </td>

                  <td className="guc-reference-student-number">
                    {student.studentNumber || "—"}
                  </td>

                  <td className="guc-reference-student-name">
                    {student.fullName || "—"}
                  </td>

                  <td>{student.major || "—"}</td>

                  <td>{student.currentSemester ?? "—"}</td>

                  <td>
                    {student.gpa != null
                      ? Number(student.gpa).toFixed(2)
                      : "—"}
                  </td>

                  <td>
                    <AcademicStandingBadge
                      standing={student.academicStanding}
                    />
                  </td>

                  <td>
                    <WorkflowBadge
                      status={student.workflowStatus}
                    />
                  </td>

                  <td>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="guc-reference-view-button"
                      disabled={!onSelectStudent}
                      onClick={() => onSelectStudent(student.id)}
                    >
                      <Eye size={15} />
                      View
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="guc-reference-table-footer">
        <span>
          Showing {students.length} of {total} students
        </span>

        <div className="guc-reference-pagination">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1 || !onPageChange}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft size={17} />
          </button>

          {Array.from(
            { length: totalPages },
            (_, index) => index + 1
          ).map((number) => (
            <button
              key={number}
              type="button"
              className={
                number === page
                  ? "guc-reference-page--active"
                  : ""
              }
              aria-current={
                number === page ? "page" : undefined
              }
              disabled={!onPageChange}
              onClick={() => onPageChange(number)}
            >
              {number}
            </button>
          ))}

          <button
            type="button"
            aria-label="Next page"
            disabled={page >= totalPages || !onPageChange}
            onClick={() => onPageChange(page + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </section>
  );
}
