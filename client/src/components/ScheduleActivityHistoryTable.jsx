import MatchedTableSkeleton from "./shared/MatchedTableSkeleton.jsx";
import TableWithoutCheckboxes from "./advising/TableWithoutCheckboxes.jsx";
import ContextNotePopover from "./shared/ContextNotePopover.jsx";

// ACL HISTORY REOPENING POPOVER — FINAL SEVEN-COLUMN TABLE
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
    render: ({ studentNumber }) => <strong>{studentNumber ?? "—"}</strong>,
  },
  {
    key: "action",
    label: "Action",
    render: ({ action, reopeningReason, studentNumber }) => (
      <span className="schedule-history-action-with-note">
        <span className="schedule-history-badge" data-action={action}>
          {action === "REOPENED" ? "Reopened" : "Processed"}
        </span>
        {action === "REOPENED" && (
          <ContextNotePopover
            title="Reopening reason"
            label={`View reopening reason for student ${studentNumber ?? "unknown"}`}
            content={String(reopeningReason || "No reopening reason recorded.")}
          />
        )}
      </span>
    ),
  },
  { key: "scheduleVersion", label: "Version" },
  { key: "staffName", label: "Staff member" },
  {
    key: "staffEmail",
    label: "GUC email",
    render: ({ staffEmail }) => (
      <span className="schedule-history-email">{staffEmail || "—"}</span>
    ),
  },
  {
    key: "staffRole",
    label: "Role",
    render: ({ staffRole }) =>
      staffRole?.replaceAll("_", " ").toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? "—",
  },
  {
    key: "occurredAt",
    label: "Date and time (Cairo)",
    render: ({ occurredAt }) => (
      <span className="schedule-history-time">{formatDate(occurredAt)}</span>
    ),
  },
];

export default function ScheduleActivityHistoryTable({ entries = [], scrollLabel }) {
  return (
    <TableWithoutCheckboxes
      columns={columns}
      rows={entries}
      scrollLabel={scrollLabel}
      emptyMessage="No schedule processing or reopening history found."
    />
  );
}

export function ScheduleActivityHistorySkeleton(props) {
  return <MatchedTableSkeleton {...props} columns={columns.map((column, index) => ({ ...column,
    skeletonWidth: ["9ch", "12ch", "3ch", "16ch", "24ch", "11ch", "20ch"][index],
    skeletonPill: column.key === "action",
  }))} />;
}
