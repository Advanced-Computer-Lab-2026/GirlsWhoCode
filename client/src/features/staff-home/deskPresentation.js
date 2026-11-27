const calendarDay = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'});
const shortDay = new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Cairo',day:'numeric',month:'short'});
const clock = new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Cairo',hour:'numeric',minute:'2-digit',hour12:true});
export function deskRequestTime(value, now = new Date()) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  const today = calendarDay.format(now);
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate()-1);
  const day = calendarDay.format(date);
  const label = day === today ? 'Today' : day === calendarDay.format(yesterday) ? 'Yesterday' : shortDay.format(date);
  return `${label}, ${clock.format(date)}`;
}
export function uniquePendingRequests(students) {
  const seen = new Set();
  const result = [];
  for (const student of students) for (const request of student.requests ?? []) {
    if (!request.isPending || !request.id) continue;
    const key = `${request.requestType}:${request.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({...request, student});
  }
  return result;
}
