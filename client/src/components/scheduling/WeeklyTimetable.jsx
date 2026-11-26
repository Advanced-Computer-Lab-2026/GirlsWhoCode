import { useMemo, useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import {
  buildStudentTimetable,
  formatClassTime,
  compactBuilderGeometry,
  TIMETABLE_PIXELS_PER_HOUR,
} from './weeklyTimetableLayout.js';

const TYPES = {
  LECTURE: { label: 'Lecture', color: 'var(--guc-schedule-lecture)', className: 'border-l-[color:var(--guc-schedule-lecture)] bg-[color:var(--guc-schedule-lecture-bg)] text-[color:var(--guc-schedule-lecture-text)]' },
  TUTORIAL: { label: 'Tutorial', color: 'var(--guc-schedule-tutorial)', className: 'border-l-[color:var(--guc-schedule-tutorial)] bg-[color:var(--guc-schedule-tutorial-bg)] text-[color:var(--guc-schedule-tutorial-text)]' },
  LAB: { label: 'Lab', color: 'var(--guc-schedule-lab)', className: 'border-l-[color:var(--guc-schedule-lab)] bg-[color:var(--guc-schedule-lab-bg)] text-[color:var(--guc-schedule-lab-text)]' },
};
const getType = type => TYPES[String(type ?? '').toUpperCase()] ?? { label: 'Class', color: 'var(--guc-schedule-other)', className: 'border-l-[color:var(--guc-schedule-other)] bg-[color:var(--guc-schedule-other-bg)] text-[color:var(--guc-schedule-other-text)]' };
const timeRange = slot => `${formatClassTime(slot.startMinute)}–${formatClassTime(slot.endMinute)}`;
const countLabel = (value, singular, plural) => `${value} ${value === 1 ? singular : plural}`;

/** Role-neutral, read-only timetable. Container pages own access control and actions.
 * All seven days are visible; no nested scrollbars. No backend calls live here.
 */
export function WeeklyTimetable({ schedule, toolbar, onSelectEvent, onRetry, title = 'Weekly timetable', refined = false, emptyMessage, builderMode = false, timeBounds }) {
  const [view, setView] = useState('week');
  const layout = useMemo(() => buildStudentTimetable(schedule, builderMode ? (timeBounds ?? { startMinute: 480, endMinute: 1080 }) : undefined), [schedule, builderMode, timeBounds]);
  const dayColumns = builderMode ? '88px repeat(7, minmax(0,1fr))' : `58px ${layout.days.map(day => day.events.length ? 'minmax(0,1.6fr)' : 'minmax(0,1fr)').join(' ')}`;
  const compact = builderMode ? compactBuilderGeometry(layout) : null;
  const total = layout.events.length;
  const Selectable = onSelectEvent ? 'button' : 'article';
  const activeDays = layout.days.filter(day => day.events.length).length;
  const groupedDays = (
    <div className="divide-y divide-[color:var(--guc-schedule-divider)]" aria-label="Classes grouped by day">
      {layout.days.map(day => (
        <section key={day.value} className="grid gap-2 px-4 py-3 sm:grid-cols-[110px_minmax(0,1fr)] sm:px-5">
          <h3 className="text-sm font-semibold text-[color:var(--guc-schedule-ink)]">{day.label}</h3>
          {!day.events.length ? (
            <p className="text-sm text-[color:var(--guc-schedule-muted)]">{builderMode ? 'No classes scheduled' : 'Day off'}</p>
          ) : (
            <div className="space-y-2">
              {day.events.map(slot => {
                const style = getType(slot.type);
                return (
                  <Selectable {...(onSelectEvent ? { type: 'button' } : {})} key={slot.key} onClick={onSelectEvent ? () => onSelectEvent(slot) : undefined}
                    className={`flex w-full flex-wrap items-center gap-2 rounded-lg border border-[color:var(--guc-schedule-line)] bg-card px-3 py-3 text-left ${onSelectEvent ? 'hover:border-[color:var(--guc-schedule-hover-border)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)]' : ''}`}>
                    <span className="w-28 shrink-0 text-xs font-semibold tabular-nums text-[color:var(--guc-schedule-muted)]">{timeRange(slot)}</span>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: style.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-sm font-semibold text-[color:var(--guc-schedule-ink)]">{slot.courseCode} <span className="font-normal text-[color:var(--guc-schedule-muted)]">· {slot.courseName}</span></span>
                    <span className="text-xs text-[color:var(--guc-schedule-muted)]">{style.label} · Group {slot.groupNumber ?? '—'}</span>
                  </Selectable>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
  return (
    <section aria-labelledby="student-timetable-title" className={`overflow-hidden rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card shadow-[var(--guc-schedule-shadow-panel)] print:overflow-visible print:rounded-none print:border-0 print:shadow-none ${schedule?.state === 'PROCESSED' ? '' : 'print:hidden'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 print:hidden">
        <div className="min-w-0">
          <h2 id="student-timetable-title" className="text-lg font-semibold tracking-tight text-[color:var(--guc-schedule-ink)]">{title}</h2>
          <p className="mt-0.5 text-xs text-[color:var(--guc-schedule-muted)]">{countLabel(schedule.courses?.length ?? 0,'course','courses')} · {countLabel(total,'class session','class sessions')} · {countLabel(activeDays,'class day','class days')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <div className="inline-flex items-center rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-muted)] p-1" role="group" aria-label="Timetable view">
            <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[color:var(--guc-schedule-focus)] ${view === 'week' ? 'bg-card text-[color:var(--guc-schedule-ink)] shadow-sm' : 'text-[color:var(--guc-schedule-muted)]'}`}>Week</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[color:var(--guc-schedule-focus)] ${view === 'list' ? 'bg-card text-[color:var(--guc-schedule-ink)] shadow-sm' : 'text-[color:var(--guc-schedule-muted)]'}`}>List</button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-b border-[color:var(--guc-schedule-divider)] px-4 py-2.5 text-xs text-[color:var(--guc-schedule-muted)] sm:px-6 print:hidden">
        {Object.values(TYPES).map(type => (
          <span className="inline-flex items-center gap-2" key={type.label}><span className="size-2 rounded-full" style={{background:type.color}} />{type.label}</span>
        ))}
        <span className="ml-auto hidden text-[color:var(--guc-schedule-muted)] sm:inline">{onSelectEvent ? 'Select a class for details' : 'Read-only timetable'}</span>
      </div>
      {!total && !builderMode && <div className="space-y-3 px-5 py-10 text-center print:hidden">
        {emptyMessage ? <p className="text-sm text-[color:var(--guc-schedule-muted)]">{emptyMessage}</p> : <>
        <p role="alert" className="text-sm font-medium text-[color:var(--guc-schedule-warning-text)]">This {schedule?.state === 'PROCESSED' ? 'finalized' : 'review-ready'} schedule has no displayable class slots. We couldn't verify its timetable.</p>
        <p className="text-xs text-[color:var(--guc-schedule-muted)]">Try refreshing. If this continues, the university's schedule data may need correction.</p>
        {onRetry && <Button type="button" variant="outline" onClick={onRetry}><RefreshCw className="size-4"/> Retry timetable</Button>}
        </>}
      </div>}
      {(total > 0 || builderMode) && view === 'week' && (
        <>
          {/* Preserve the user's Week selection at every viewport width.
              Narrow screens may scroll the calendar horizontally; only the List control switches views. */}
          <div className={builderMode ? "template-compact-week print:hidden" : refined ? "overflow-x-auto print:hidden coordinator-advising-week-grid" : "overflow-x-auto print:hidden"}
            aria-label="Weekly calendar, Monday through Sunday" role={refined ? "region" : undefined} tabIndex={refined ? 0 : undefined}>
            <div className={`grid min-w-[720px] ${builderMode ? 'template-compact-week-head' : ''} border-b border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-day-header)]`} style={{gridTemplateColumns:dayColumns}}>
              <div className="border-r border-[color:var(--guc-schedule-line)] py-3 text-center text-[10px] font-bold uppercase tracking-wider text-[color:var(--guc-schedule-muted)]">Time</div>
              {layout.days.map(day => <div key={day.value} className={`border-r border-[color:var(--guc-schedule-line)] px-1 py-2.5 text-center last:border-r-0 ${day.events.length ? 'bg-[color:var(--guc-schedule-day-header-active)]' : ''}`}>
                <div className="text-xs font-semibold text-[color:var(--guc-schedule-ink)]">{day.short}</div>
                {!builderMode && <div className="text-[10px] text-[color:var(--guc-schedule-muted)]">{day.events.length ? countLabel(day.events.length,'class','classes') : 'Day off'}</div>}
              </div>)}
            </div>
            <div className="grid min-w-[720px]" style={{gridTemplateColumns:dayColumns}}>
              <div className="relative border-r border-[color:var(--guc-schedule-divider)] bg-[color:var(--guc-schedule-surface-soft)]" style={{height:compact?.height ?? layout.height}}>
                {compact ? compact.blocks.map(block => <span key={block.start} className="template-compact-time" style={{top:block.top,height:block.height}}>{formatClassTime(block.start)}–{formatClassTime(block.end)}</span>) : layout.hours.map((hour,i) => <span key={hour} className="absolute right-2 text-[10px] tabular-nums text-[color:var(--guc-schedule-muted)]" style={{top:Math.max(2,(hour-layout.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR-6)}}>{formatClassTime(hour)}</span>)}
              </div>
              {layout.days.map(day => <div key={day.value} className={`relative min-w-0 border-r border-[color:var(--guc-schedule-divider)] last:border-r-0 ${day.events.length ? 'bg-card' : 'bg-[color:var(--guc-schedule-surface-soft)]'}`}
                  style={{height:compact?.height ?? layout.height, backgroundImage:builderMode ? 'none' :`repeating-linear-gradient(to bottom,var(--guc-schedule-grid-line) 0px,var(--guc-schedule-grid-line) 1px,transparent 1px,transparent ${TIMETABLE_PIXELS_PER_HOUR}px)`}}>
                {compact && compact.blocks.map(block => <div aria-hidden="true" key={block.start} className="so-calendar-cell template-compact-cell" style={{top:block.top+2,height:Math.max(0,block.height-4)}} />)}
                {!builderMode && !day.events.length && <span className="absolute inset-x-0 top-8 text-center text-[11px] text-[color:var(--guc-schedule-muted)]">Day off</span>}
                {day.events.map(slot => {
                  const style = getType(slot.type);
                  const width = 100/slot.lanes;
                  const geometry = compact?.event(slot);
                  const height = geometry ? Math.max(1, geometry.height-4) : Math.max(24,(slot.endMinute-slot.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR-5);
                  return (
                    <Selectable key={slot.key} {...(onSelectEvent ? { type: 'button' } : {})} onClick={onSelectEvent ? () => onSelectEvent(slot) : undefined}
                      aria-label={`${slot.courseCode} ${style.label}, ${day.label}, ${timeRange(slot)}, group ${slot.groupNumber ?? 'unknown'}`}
                      title={refined || builderMode ? `${slot.courseCode} · ${style.label} · ${timeRange(slot)} · G${slot.groupNumber ?? '—'}` : undefined}
                      className={`absolute overflow-hidden rounded-lg border-l-[3px] p-2 text-left ${builderMode ? 'template-compact-event' : refined ? 'coordinator-advising-week-event' : ''} ${onSelectEvent ? 'transition hover:brightness-[0.97] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color:var(--guc-schedule-focus)]' : ''} ${style.className}`}
                      style={{top:(geometry?.top ?? (slot.startMinute-layout.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR)+2,height,left:`calc(${slot.lane*width}% + 3px)`,width:`calc(${width}% - 6px)`}}>
                      <span className="block truncate text-xs font-bold leading-snug">{slot.courseCode}</span>
                      {height>=(builderMode ? 48 : 49) && <span className="mt-0.5 block truncate text-[11px]">{style.label} · G{slot.groupNumber ?? '—'}</span>}
                      {(builderMode ? height >= 30 : refined ? height >= 32 : height >= 75) && <span className={refined ? "coordinator-advising-short-time" : "mt-1 block truncate text-[11px] tabular-nums"}>
                        {timeRange(slot)}
                      </span>}
                    </Selectable>
                  );
                })}
              </div>)}
            </div>
          </div>
        </>
      )}
      {(total > 0 || builderMode) && view === 'list' && <div className="print:hidden">{groupedDays}</div>}
      <div className="hidden print:block">
        <h2 className="text-lg font-semibold">{title}</h2>
        {layout.days.map(day => <section key={day.value} className="mb-4 break-inside-avoid">
          <h3 className="text-sm font-bold">{day.label}</h3>
          {day.events.length ? day.events.map(slot => <p key={slot.key} className="text-xs">{timeRange(slot)} · {slot.courseCode} {slot.courseName} · {getType(slot.type).label} · Group {slot.groupNumber} · Room {slot.room || 'TBA'}</p>) : <p className="text-xs">{builderMode ? 'No classes scheduled' : 'Day off'}</p>}
        </section>)}
      </div>
      <p className="border-t border-[color:var(--guc-schedule-divider)] px-5 py-2.5 text-xs text-[color:var(--guc-schedule-muted)] print:hidden">Times shown in Cairo time.{!builderMode && ' Days off are displayed for the academic week.'}</p>
    </section>
  );
}
