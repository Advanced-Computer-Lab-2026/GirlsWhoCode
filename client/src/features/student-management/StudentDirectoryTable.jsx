import { useState } from "react";
import { Link } from 'react-router-dom';
import { displayBlockingStep, displayUpdatedAt } from "../advising-directory/presentation.js";

import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes.jsx";
import ScheduleStatusBadge from "@/components/advising/ScheduleStatusBadge.jsx";

const label = (value) =>
  value
    ? String(value)
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) => character.toUpperCase())
    : "—";

const columns = (onViewStudent) => [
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
    key: "currentSemester",
    label: "Semester",
    render: (student) => student.currentSemester ?? "—",
  },
  {
    key: "assignedAdvisor",
    label: "Assigned Advisor",
    render: (student) =>
      student.assignedAdvisor?.fullName ?? "—",
  },
  {
    key: "workflowStatus",
    label: "Workflow Status",
    render: (student) => (
      student.workflowStatus ? <ScheduleStatusBadge status={student.workflowStatus} /> : "—"
    ),
  },
  {
    key: "blockingStep",
    label: "Blocking Step",
    render: (student) => displayBlockingStep(student.blockingStep),
  },
  {
    key: "workflowLastUpdatedAt",
    label: "Last Updated",
    render: (student) =>
      student.workflowLastUpdatedAt ? displayUpdatedAt(student.workflowLastUpdatedAt) : "—",
  },
  {
    key: "accountStatus",
    label: "Account Status",
    render: (student) => (
      <span className={`acl-admin-account-status acl-admin-account-status--${String(student.accountStatus ?? "unknown").toLowerCase()}`}>
        {label(student.accountStatus)}
      </span>
    ),
  },
];

// Existing shared column metadata is also used by the loading skeleton.
// eslint-disable-next-line react-refresh/only-export-components
export const studentDirectoryColumnLabels = columns().map(({ label }) => label);

export function StudentDirectoryTable({
  students = [],
  onViewStudent,
  profileHref,
  profileState,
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
        className="acl-admin-student-table"
        columns={columns(onViewStudent)}
        rows={students}
        scrollLabel={profileHref ? 'Student directory table. Scroll horizontally for all academic and workflow columns.' : undefined}
        getRowId={(student) => student.id}
        emptyMessage="No students match your search and filters."
        onRowClick={onViewStudent ? (student) => onViewStudent(student.id) : undefined}
        renderActions={profileHref ? (student) => (
          <Link className="coordinator-profile-link" data-profile-id={student.id}
            aria-label={`View profile for ${student.fullName || student.studentNumber}`}
            to={profileHref(student.id)} state={profileState?.(student.id)}
            onClick={event => {
              if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && onViewStudent) {
                event.preventDefault();
                onViewStudent(student.id);
              }
            }}>View Profile <span aria-hidden="true">→</span></Link>
        ) : undefined}
      />
    </div>
  );
}
