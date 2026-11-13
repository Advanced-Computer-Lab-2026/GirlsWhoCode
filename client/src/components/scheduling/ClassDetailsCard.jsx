import { weekdayLabel } from '../../lib/weekdays.js';
import { formatClassTime } from './weeklyTimetableLayout.js';

/** Reusable class details: student read-only, advising request, staff inspection. */
export function ClassDetailsCard({ event }) {
  if (!event) return null;
  return (
    <section className="space-y-3 rounded-xl border border-[#e2eaf2] bg-[#f9fbfe] p-4">
      <h3 className="font-semibold">{event.courseCode} — {event.courseName}</h3>
      <p className="text-sm">{weekdayLabel(event.day)} · {formatClassTime(event.startMinute)}–{formatClassTime(event.endMinute)}</p>
      <p className="text-sm text-[#58718a]">{event.type} · Group {event.groupNumber ?? '—'}</p>
      {event.room && <p className="text-sm text-[#58718a]">Room: {event.room}</p>}
      {event.instructorName && <p className="text-sm text-[#58718a]">Instructor: {event.instructorName}</p>}
    </section>
  );
}
