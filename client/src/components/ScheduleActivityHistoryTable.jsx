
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
      <table className="w-full min-w-[1050px] text-left text-sm">
        <thead className="bg-muted text-muted-foreground">
          <tr>
            <th scope="col" className="p-3">Student ID</th>
            <th scope="col" className="p-3">Action</th>
            <th scope="col" className="p-3">Version</th>
            <th scope="col" className="p-3">Staff Member</th>
            <th scope="col" className="p-3">GUC Email</th>
            <th scope="col" className="p-3">Role</th>
            <th scope="col" className="p-3">Date & Time (Cairo)</th>
            <th scope="col" className="p-3">Reopening Reason</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {entries.map((entry) => (
            <tr key={entry.id} className="align-top hover:bg-muted/30">
              <td className="p-3">
                <div className="font-medium">
                  {entry.studentNumber ?? entry.studentId}
                </div>
                {entry.studentNumber && (
                  <div className="break-all text-xs text-muted-foreground">
                    {entry.studentId}
                  </div>
                )}
              </td>

              <td className="p-3">
                <span className="rounded-md border border-border px-2 py-1 text-xs font-medium">
                  {entry.action === "REOPENED"
                    ? "Reopened"
                    : "Processed"}
                </span>
              </td>

              <td className="p-3">{entry.scheduleVersion}</td>

              <td className="p-3">{entry.staffName}</td>

              <td className="break-all p-3">{entry.staffEmail}</td>

              <td className="p-3">
                {entry.staffRole
                  ?.replaceAll("_", " ")
                  .toLowerCase()
                  .replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </td>

              <td className="whitespace-nowrap p-3">
                {formatDate(entry.occurredAt)}
              </td>

              <td className="max-w-[250px] break-words p-3">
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
