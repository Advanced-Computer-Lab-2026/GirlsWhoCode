const cairoTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  dateStyle: 'short',
  timeStyle: 'medium',
});

function csvCell(value) {
  let text = String(value ?? '');
  // Prevent user-entered notes and names from becoming spreadsheet formulas.
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function scheduleActivityHistoryCsv(entries) {
  const header = ['Student ID', 'Student Record ID', 'Action', 'Version', 'Staff Member',
    'GUC Email', 'Role', 'Date & Time (Cairo)', 'Reopening Reason'];
  const rows = entries.map((entry) => [
    entry.studentNumber ?? entry.studentId,
    entry.studentNumber ? entry.studentId : '',
    entry.action === 'REOPENED' ? 'Reopened' : 'Processed',
    entry.scheduleVersion,
    entry.staffName,
    entry.staffEmail,
    entry.staffRole?.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()),
        Number.isFinite(Date.parse(entry.occurredAt))
      ? cairoTime.format(new Date(entry.occurredAt))
      : '',
    entry.action === 'REOPENED' ? entry.reopeningReason : '',
  ]);
  return '\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function exportScheduleActivityHistory(entries) {
  const blob = new Blob([scheduleActivityHistoryCsv(entries)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'schedule-activity-history.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
