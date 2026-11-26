import { useState } from "react";
import {
  displayUpdatedAt,
  isInactiveStudent,
  studentDirectoryRowClassName,
} from "../advising-directory/presentation.js";

import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes.jsx";
import WorkflowBadge from "@/components/advising/WorkflowBadge.jsx";

const label = (value) =>
  value
    ? String(value)
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) => character.toUpperCase())
    : "—";

const columns = (onViewStudent, onAssignAdvisor) => [
  {
    key: "studentNumber",
    label: "Student ID",
    render: (student) => (
      <strong className="guc-reference-student-number">
        {student.studentNumber || "—"}
      </strong>
    ),
  },
  {
    key: "fullName",
    label: "Student",
    render: (student) => (
      <span className="guc-directory-student-identity">
        <button
          type="button"
          className="guc-directory-student-link"
          disabled={!onViewStudent}
          onClick={(event) => {
            event.stopPropagation();
            onViewStudent?.(student.id);
          }}
          aria-label={`Open details for ${
            student.fullName || student.studentNumber
          }`}
        >
          {student.fullName || "—"}
        </button>

        <small>{student.gucEmail || ""}</small>
        {isInactiveStudent(student) && (
          <span className="sr-only">Inactive account</span>
        )}
      </span>
    ),
  },
  {
    key: "studentType",
    label: "Student Type",
    render: (student) => label(student.studentType),
  },
  {
    key: "major",
    label: "Major",
    render: (student) => student.major || "—",
  },
  {
    key: "assignedAdvisor",
    label: "Assigned Advisor",
    render: (student) => {
      const isAdvising =
        student.studentType === "ADVISING" ||
        student.studentType === "ADVISING_STUDENT";
      const advisorName =
        student.assignedAdvisor?.fullName ?? student.assignedAdvisor?.gucEmail;

      if (advisorName) {
        return advisorName;
      }

      if (isAdvising) {
        return <span className="text-slate-400 italic">Unassigned</span>;
      }

      return "—";
    },
  },
  {
    key: "workflowStatus",
    label: "Workflow Status",
    render: (student) => (
      <WorkflowBadge student={student} />
    ),
  },

  {
    key: "workflowLastUpdatedAt",
    label: "Last Updated",
    render: (student) =>
      student.workflowLastUpdatedAt ? displayUpdatedAt(student.workflowLastUpdatedAt) : "—",
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export const accountStatusColumn = { key: "accountStatus", label: "Account Status" };

// Existing shared column metadata is also used by the loading skeleton.
// eslint-disable-next-line react-refresh/only-export-components
export const studentDirectoryColumnMetadata = columns().map(({ key, label }) => ({ key, label }));
// eslint-disable-next-line react-refresh/only-export-components
export const studentDirectoryColumnLabels = studentDirectoryColumnMetadata.map(({ label }) => label);

export function StudentDirectoryTable({
  students = [],
  onViewStudent,
  onAssignAdvisor,
  scrollLabel,
  onChangeAccountStatus,
}) {
  const [hasScrolledRight, setHasScrolledRight] = useState(false);

  const handleScrollCapture = (event) => {
    if (!event.target.classList?.contains("guc-reference-table-scroll")) return;
    setHasScrolledRight(event.target.scrollLeft > 1);
  };

  return (
    <div
      className={`acl-admin-student-directory-table${hasScrolledRight ? " acl-admin-student-directory-table--scrolled" : ""}`}
      onScrollCapture={handleScrollCapture}
    >
      <TableWithoutCheckboxes
        className="acl-admin-student-table acl-compact-student-directory"
        columns={[
          ...columns(onViewStudent, onAssignAdvisor),
          ...(onChangeAccountStatus ? [{
            ...accountStatusColumn,
            render: (student) => {
              const status = String(student.accountStatus ?? "").toLowerCase();
              const active = status === "active";
              if (!active && status !== "inactive") return "Unavailable";
              return (
                <button type="button" role="switch" aria-checked={active}
                  aria-label={`Account status for ${student.fullName || student.studentNumber}`}
                  className="admin-account-switch"
                  onClick={(event) => {
                    event.stopPropagation();
                    onChangeAccountStatus(student);
                  }}>
                  <span className="admin-account-switch-track" aria-hidden="true">
                    <span className="admin-account-switch-thumb" />
                  </span>
                  <span>{active ? "Active" : "Inactive"}</span>
                </button>
              );
            },
          }] : []),
        ]}
        getRowClassName={studentDirectoryRowClassName}
        rows={students}
        scrollLabel={scrollLabel}
        getRowId={(student) => student.id}
        emptyMessage="No students match your search and filters."
        onRowClick={onViewStudent ? (student) => onViewStudent(student.id) : undefined}
      />
    </div>
  );
}
