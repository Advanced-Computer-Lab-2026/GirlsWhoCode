
import { Eye } from "lucide-react";

import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes.jsx";
import ScheduleStatusBadge from "@/components/advising/ScheduleStatusBadge.jsx";

const label = (value) =>
  value
    ? String(value)
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) =>
          character.toUpperCase()
        )
    : "—";

const formatLastUpdated = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Cairo",
  }).format(date);
};

const columns = [
  {
    key: "studentNumber",
    label: "Student Number",
  },
  {
    key: "fullName",
    label: "Student Name",
  },
  {
    key: "gucEmail",
    label: "GUC Email",
  },
  {
    key: "studentType",
    label: "Student Type",
    render: (student) => label(student.studentType),
  },
  {
    key: "major",
    label: "Major",
  },
  {
    key: "currentSemester",
    label: "Semester",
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
      <ScheduleStatusBadge
        status={student.workflowStatus}
      />
    ),
  },
  {
    key: "blockingStep",
    label: "Blocking Step",
    render: (student) => label(student.blockingStep),
  },
  {
    key: "workflowLastUpdatedAt",
    label: "Last Updated",
    render: (student) =>
      formatLastUpdated(student.workflowLastUpdatedAt),
  },
  {
    key: "accountStatus",
    label: "Account Status",
    render: (student) => label(student.accountStatus),
  },
];

export function StudentDirectoryTable({
  students,
  onViewStudent,
}) {
  return (
    <TableWithoutCheckboxes
      columns={columns}
      rows={students}
      emptyMessage="No students match your search and filters."
      renderActions={(student) => (
        <button
          type="button"
          className="guc-student-view-button"
          onClick={() => onViewStudent(student.id)}
        >
          <Eye size={17} aria-hidden="true" />
          <span>View</span>
        </button>
      )}
    />
  );
}
