import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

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

export const studentDirectoryColumnLabels = columns().map(({ label }) => label);

export function StudentDirectoryTable({
  students = [],
  onViewStudent,
}) {
  const containerRef = useRef(null);
  const [scrollState, setScrollState] = useState({ left: false, right: false });

  const updateScrollState = useCallback(() => {
    const scrollArea = containerRef.current?.querySelector(".guc-reference-table-scroll");
    if (!scrollArea) return;
    const maxScroll = scrollArea.scrollWidth - scrollArea.clientWidth;
    setScrollState({
      left: scrollArea.scrollLeft > 2,
      right: maxScroll - scrollArea.scrollLeft > 2,
    });
  }, []);

  useEffect(() => {
    const scrollArea = containerRef.current?.querySelector(".guc-reference-table-scroll");
    if (!scrollArea) return;
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(scrollArea);
    const table = scrollArea.querySelector("table");
    if (table) resizeObserver.observe(table);
    scrollArea.addEventListener("scroll", updateScrollState, { passive: true });
    updateScrollState();
    return () => {
      resizeObserver.disconnect();
      scrollArea.removeEventListener("scroll", updateScrollState);
    };
  }, [students, updateScrollState]);

  function scrollTable(direction) {
    containerRef.current?.querySelector(".guc-reference-table-scroll")?.scrollBy({
      left: direction * 440,
      behavior: "smooth",
    });
  }

  return (
    <div className="acl-admin-student-directory-table" ref={containerRef}>
      <div className="acl-admin-student-directory-table__toolbar">
        <p id="admin-student-columns-help" className="acl-admin-student-directory-table__hint">
          All student fields are included. Scroll horizontally to view additional columns; student ID and name stay visible.
        </p>
        <div className="acl-admin-student-directory-table__scroll-buttons" aria-label="Navigate student table columns">
          <button type="button" aria-label="Scroll student table left" onClick={() => scrollTable(-1)} disabled={!scrollState.left}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Scroll student table right" onClick={() => scrollTable(1)} disabled={!scrollState.right}>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <TableWithoutCheckboxes
        className="acl-admin-student-table"
        columns={columns(onViewStudent)}
        rows={students}
        getRowId={(student) => student.id}
        emptyMessage="No students match your search and filters."
        onRowClick={onViewStudent ? (student) => onViewStudent(student.id) : undefined}
      />
    </div>
  );
}
