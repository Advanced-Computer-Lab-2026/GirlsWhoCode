/** Shared page header composition: left term/status and right contextual actions.
 * Reuse for Normal Student or staff views by passing different actions.
 */
export function ScheduleHeader({ title = 'My Schedule', context, actions, className }) {
  return <header className={className ? `print:hidden ${className}` : "print:hidden"}>
    <h1 className="text-[clamp(1.65rem,2.6vw,2.1rem)] font-bold tracking-tight text-[color:var(--guc-schedule-ink)]">{title}</h1>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">{context}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  </header>;
}
