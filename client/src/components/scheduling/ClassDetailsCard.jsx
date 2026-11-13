import { weekdayLabel } from '../../lib/weekdays.js';
import { formatClassTime } from './weeklyTimetableLayout.js';

/** Pure presentation: readable class information; permissions belong to the parent. */
export function ClassDetailsCard({ event }) {
  if (!event) return null;
  return (
    <section aria-label="Class information" className="space-y-5">
      <div className="border-b border-[#e2eaf2] pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#62778e]">{event.courseCode} · {String(event.type ?? 'Class').toLowerCase()}</p>
        <h3 className="mt-1 text-xl font-semibold leading-snug text-[#203a55]">{event.courseName || event.courseCode}</h3>
      </div>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div className="space-y-1"><dt className="text-xs font-medium text-[#60768c]">Day and time</dt><dd className="text-sm font-semibold text-[#243f5b]">{weekdayLabel(event.day)} · {formatClassTime(event.startMinute)}–{formatClassTime(event.endMinute)}</dd></div>
        <div className="space-y-1"><dt className="text-xs font-medium text-[#60768c]">Group</dt><dd className="text-sm font-semibold text-[#243f5b]">{event.groupNumber ?? 'Not assigned'}</dd></div>
        {event.room && <div className="space-y-1"><dt className="text-xs font-medium text-[#60768c]">Room</dt><dd className="break-words text-sm font-medium text-[#243f5b]">{event.room}</dd></div>}
        {event.instructorName && <div className="space-y-1"><dt className="text-xs font-medium text-[#60768c]">Instructor</dt><dd className="text-sm font-medium text-[#243f5b]">{event.instructorName}</dd></div>}
      </dl>
    </section>
  );
}
