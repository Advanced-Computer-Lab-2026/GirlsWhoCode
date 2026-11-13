import { CalendarClock, Info } from 'lucide-react';

/** Shared informational waiting state; does not claim an API failure. */
export function ScheduleWaitingState({ unavailable = false, footer, title, description, guidance }) {
  return <section aria-labelledby="student-schedule-waiting-title" className="rounded-2xl border border-[#dce5ef] bg-white px-6 py-12 shadow-[0_8px_28px_rgba(31,58,86,0.05)] sm:px-10">
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
      <div className="grid size-24 shrink-0 place-items-center rounded-[28px] bg-[#f0eefb] text-[#5c5685]"><CalendarClock className="size-11" aria-hidden="true"/></div>
      <div>
        <h2 id="student-schedule-waiting-title" className="text-xl font-semibold tracking-tight text-[#273f5c]">{title ?? (unavailable ? 'Your schedule is being prepared' : 'No schedule is available for the selected academic term')}</h2>
        <p className="mt-2 text-sm leading-6 text-[#536a80]">{description ?? (unavailable
          ? 'Your schedule is not available for viewing yet. Your Advisor is finalizing class assignments; your timetable will appear here when it is ready for student review.'
          : 'There is no schedule to display for this academic term. You can choose another term or check again later.')}</p>
        {unavailable && <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#5c5685]"><Info className="mt-0.5 size-4 shrink-0"/> {guidance ?? 'Once your schedule is ready for review, you can request changes to individual class slots before the advising deadline.'}</p>}
      </div>
    </div>
    {footer && <div className="mt-5 flex justify-center sm:justify-end">{footer}</div>}
  </section>;
}
