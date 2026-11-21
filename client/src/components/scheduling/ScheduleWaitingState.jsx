import { CalendarClock, Info } from 'lucide-react';

/** Shared informational waiting state; does not claim an API failure. */
export function ScheduleWaitingState({ unavailable = false, footer, title, description, guidance }) {
  return <section aria-labelledby="student-schedule-waiting-title" className="rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card px-6 py-12 shadow-[var(--guc-schedule-shadow-panel)] sm:px-10">
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
      <div className="grid size-24 shrink-0 place-items-center rounded-[28px] bg-[color:var(--guc-schedule-review-bg)] text-[color:var(--guc-schedule-review-text)]"><CalendarClock className="size-11" aria-hidden="true"/></div>
      <div>
        <h2 id="student-schedule-waiting-title" className="text-xl font-semibold tracking-tight text-[color:var(--guc-schedule-ink)]">{title ?? (unavailable ? 'Your schedule is being prepared' : 'No schedule is available for the selected academic term')}</h2>
        <p className="mt-2 text-sm leading-6 text-[color:var(--guc-schedule-muted)]">{description ?? (unavailable
          ? 'Your schedule is not available for viewing yet. Your Advisor is finalizing class assignments; your timetable will appear here when it is ready for student review.'
          : 'There is no schedule to display for this academic term. You can choose another term or check again later.')}</p>
        {unavailable && <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[color:var(--guc-schedule-review-text)]"><Info className="mt-0.5 size-4 shrink-0"/> {guidance ?? 'Once your schedule is ready for review, you can request changes to individual class slots before the advising deadline.'}</p>}
      </div>
    </div>
    {footer && <div className="mt-5 flex justify-center sm:justify-end">{footer}</div>}
  </section>;
}
