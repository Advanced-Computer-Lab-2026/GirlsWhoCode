import TableWithoutCheckboxes from "./advising/TableWithoutCheckboxes.jsx";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
}

const columns = [
  {
    key: "studentNumber",
    label: "Student ID",
    render: ({ studentNumber, studentId }) => (
      <>
        <strong>{studentNumber ?? studentId}</strong>
        {studentNumber && studentId && (
          <div className="schedule-history-internal-id">{studentId}</div>
        )}
      </>
    ),
  },
  {
    key: "action",
    label: "Action",
    render: ({ action }) => (
      <span className="schedule-history-badge" data-action={action}>
        {action === "REOPENED" ? "Reopened" : "Processed"}
      </span>
    ),
  },
  { key: "scheduleVersion", label: "Version" },
  { key: "staffName", label: "Staff member" },
  { key: "staffEmail", label: "GUC email" },
  {
    key: "staffRole",
    label: "Role",
    render: ({ staffRole }) =>
      staffRole?.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? "—",
  },
  {
    key: "occurredAt",
    label: "Date and time (Cairo)",
    render: ({ occurredAt }) => <span className="schedule-history-time">{formatDate(occurredAt)}</span>,
  },
  {
    key: "reopeningReason",
    label: "Reopening reason",
    render: ({ action, reopeningReason }) => action === "REOPENED" ? reopeningReason || "—" : "—",
  },
];

export default function ScheduleActivityHistoryTable({ entries = [] }) {
  return (
    <TableWithoutCheckboxes
      columns={columns}
      rows={entries}
      emptyMessage="No schedule processing or reopening history found."
    />
  );
}
