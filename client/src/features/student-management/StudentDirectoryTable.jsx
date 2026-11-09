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
    key: "accountStatus",
    label: "Account",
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