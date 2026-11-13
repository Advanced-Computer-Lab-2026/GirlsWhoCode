
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
}

export default function ScheduleActivityHistoryTable({ entries = [] }) {
  if (entries.length === 0) {
    return (
      <p className="p-8 text-center text-sm text-muted-foreground">
        No schedule processing or reopening history found.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="schedule-history-table">
        <thead>
          <tr>
            <th scope="col">Student ID</th>
            <th scope="col">Action</th>
            <th scope="col">Version</th>
            <th scope="col">Staff Member</th>
            <th scope="col">GUC Email</th>
            <th scope="col">Role</th>
            <th scope="col">Date & Time (Cairo)</th>
            <th scope="col">Reopening Reason</th>
          </tr>
        </thead>

        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>
                <div className="font-semibold">
                  {entry.studentNumber ?? entry.studentId}
                </div>
                {entry.studentNumber && (
                  <div className="schedule-history-internal-id">
                    {entry.studentId}
                  </div>
                )}
              </td>

              <td>
                <span className="schedule-history-badge" data-action={entry.action}>
                  {entry.action === "REOPENED"
                    ? "Reopened"
                    : "Processed"}
                </span>
              </td>

              <td>{entry.scheduleVersion}</td>

              <td>{entry.staffName}</td>

              <td>{entry.staffEmail}</td>

              <td>
                {entry.staffRole
                  ?.replaceAll("_", " ")
                  .toLowerCase()
                  .replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </td>

              <td className="schedule-history-time">
                {formatDate(entry.occurredAt)}
              </td>

              <td>
                {entry.action === "REOPENED"
                  ? entry.reopeningReason || "—"
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
