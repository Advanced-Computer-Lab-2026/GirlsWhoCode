import { useMemo, useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import {
  buildStudentTimetable,
  formatClassTime,
  TIMETABLE_PIXELS_PER_HOUR,
} from './weeklyTimetableLayout.js';

const TYPES = {
  LECTURE: { label: 'Lecture', color: '#3377b8', className: 'border-l-[#3377b8] bg-[#e6f0fb] text-[#244a70]' },
  TUTORIAL: { label: 'Tutorial', color: '#c48837', className: 'border-l-[#c48837] bg-[#fff1df] text-[#745020]' },
  LAB: { label: 'Lab', color: '#328c7c', className: 'border-l-[#328c7c] bg-[#e3f3ee] text-[#245f55]' },
};
const getType = type => TYPES[String(type ?? '').toUpperCase()] ?? { label: 'Class', color: '#64748b', className: 'border-l-slate-500 bg-slate-100 text-slate-800' };
const timeRange = slot => `${formatClassTime(slot.startMinute)}–${formatClassTime(slot.endMinute)}`;
const countLabel = (value, singular, plural) => `${value} ${value === 1 ? singular : plural}`;

/** Role-neutral, read-only timetable. Container pages own access control and actions.
 * All seven days are visible; no nested scrollbars. No backend calls live here.
 */
export function WeeklyTimetable({ schedule, toolbar, onSelectEvent, onRetry, title = 'Weekly timetable' }) {
  const [view, setView] = useState('week');
  const layout = useMemo(() => buildStudentTimetable(schedule), [schedule]);
  const dayColumns = `58px ${layout.days.map(day => day.events.length ? 'minmax(0,1.6fr)' : 'minmax(0,1fr)').join(' ')}`;
  const total = layout.events.length;
  const Selectable = onSelectEvent ? 'button' : 'article';
  const activeDays = layout.days.filter(day => day.events.length).length;
  const groupedDays = (
    <div className="divide-y divide-[#e6edf3]" aria-label="Classes grouped by day">
      {layout.days.map(day => (
        <section key={day.value} className="grid gap-2 px-4 py-3 sm:grid-cols-[110px_minmax(0,1fr)] sm:px-5">
          <h3 className="text-sm font-semibold text-[#2d4763]">{day.label}</h3>
          {!day.events.length ? (
            <p className="text-sm text-[#536a80]">Day off</p>
          ) : (
            <div className="space-y-2">
              {day.events.map(slot => {
                const style = getType(slot.type);
                return (
                  <Selectable {...(onSelectEvent ? { type: 'button' } : {})} key={slot.key} onClick={onSelectEvent ? () => onSelectEvent(slot) : undefined}
                    className={`flex w-full flex-wrap items-center gap-2 rounded-lg border border-[#dce6ef] bg-white px-3 py-3 text-left ${onSelectEvent ? 'hover:border-[#9eb9d3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ef852a]' : ''}`}>
                    <span className="w-28 shrink-0 text-xs font-semibold tabular-nums text-[#45627d]">{timeRange(slot)}</span>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: style.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-sm font-semibold text-[#273f58]">{slot.courseCode} <span className="font-normal text-[#536a80]">· {slot.courseName}</span></span>
                    <span className="text-xs text-[#60778e]">{style.label} · Group {slot.groupNumber ?? '—'}</span>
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
    <section aria-labelledby="student-timetable-title" className={`overflow-hidden rounded-2xl border border-[#d9e3ee] bg-white shadow-[0_8px_28px_rgba(31,58,86,0.05)] print:overflow-visible print:rounded-none print:border-0 print:shadow-none ${schedule?.state === 'PROCESSED' ? '' : 'print:hidden'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 print:hidden">
        <div className="min-w-0">
          <h2 id="student-timetable-title" className="text-lg font-semibold tracking-tight text-[#253e59]">{title}</h2>
          <p className="mt-0.5 text-xs text-[#536a80]">{countLabel(schedule.courses?.length ?? 0,'course','courses')} · {countLabel(total,'class session','class sessions')} · {countLabel(activeDays,'class day','class days')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <div className="hidden items-center rounded-lg border border-[#e0e7ef] bg-[#f3f6fa] p-1 md:inline-flex" role="group" aria-label="Timetable view">
            <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#ee8330] ${view === 'week' ? 'bg-white text-[#263f5a] shadow-sm' : 'text-[#536a80]'}`}>Week</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#ee8330] ${view === 'list' ? 'bg-white text-[#263f5a] shadow-sm' : 'text-[#536a80]'}`}>List</button>
          </div>
          <span className="text-xs font-medium text-[#536a80] md:hidden">Day list on compact screens</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-b border-[#edf1f5] px-4 py-2.5 text-xs text-[#61788e] sm:px-6 print:hidden">
        {Object.values(TYPES).map(type => (
          <span className="inline-flex items-center gap-2" key={type.label}><span className="size-2 rounded-full" style={{background:type.color}} />{type.label}</span>
        ))}
        <span className="ml-auto hidden text-[#536a80] sm:inline">{onSelectEvent ? 'Select a class for details' : 'Read-only timetable'}</span>
      </div>
      {!total && <div className="space-y-3 px-5 py-10 text-center print:hidden">
        <p role="alert" className="text-sm font-medium text-[#8b4b24]">This {schedule?.state === 'PROCESSED' ? 'finalized' : 'review-ready'} schedule has no displayable class slots. We couldn't verify its timetable.</p>
        <p className="text-xs text-[#536a80]">Try refreshing. If this continues, the university's schedule data may need correction.</p>
        {onRetry && <Button type="button" variant="outline" onClick={onRetry}><RefreshCw className="size-4"/> Retry timetable</Button>}
      </div>}
      {total > 0 && view === 'week' && (
        <>
          {/* On narrow screens use the accessible day list instead of a horizontal timetable scrollbar. */}
          <div className="md:hidden print:hidden">{groupedDays}</div>
          <div className="hidden md:block print:hidden" aria-label="Weekly calendar, Monday through Sunday">
            <div className="grid border-b border-[#e0e8f0] bg-[#f6f8fb]" style={{gridTemplateColumns:dayColumns}}>
              <div className="border-r border-[#e2eaf1] py-3 text-center text-[10px] font-bold uppercase tracking-wider text-[#536a80]">Time</div>
              {layout.days.map(day => <div key={day.value} className={`border-r border-[#e2eaf1] px-1 py-2.5 text-center last:border-r-0 ${day.events.length ? 'bg-[#f0f5fb]' : ''}`}>
                <div className="text-xs font-semibold text-[#314c68]">{day.short}</div>
                <div className="text-[10px] text-[#536a80]">{day.events.length ? countLabel(day.events.length,'class','classes') : 'Day off'}</div>
              </div>)}
            </div>
            <div className="grid" style={{gridTemplateColumns:dayColumns}}>
              <div className="relative border-r border-[#e5ecf2] bg-[#fbfcfe]" style={{height:layout.height}}>
                {layout.hours.map((hour,i) => <span key={hour} className="absolute right-2 text-[10px] tabular-nums text-[#536a80]" style={{top:Math.max(2,(hour-layout.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR-6)}}>{formatClassTime(hour)}</span>)}
              </div>
              {layout.days.map(day => <div key={day.value} className={`relative min-w-0 border-r border-[#e5ecf2] last:border-r-0 ${day.events.length ? 'bg-white' : 'bg-[#f9fbfd]'}`}
                  style={{height:layout.height, backgroundImage:`repeating-linear-gradient(to bottom,#edf1f6 0px,#edf1f6 1px,transparent 1px,transparent ${TIMETABLE_PIXELS_PER_HOUR}px)`}}>
                {!day.events.length && <span className="absolute inset-x-0 top-8 text-center text-[11px] text-[#536a80]">Day off</span>}
                {day.events.map(slot => {
                  const style = getType(slot.type);
                  const width = 100/slot.lanes;
                  const height = Math.max(24,(slot.endMinute-slot.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR-5);
                  return (
                    <Selectable key={slot.key} {...(onSelectEvent ? { type: 'button' } : {})} onClick={onSelectEvent ? () => onSelectEvent(slot) : undefined}
                      aria-label={`${slot.courseCode} ${style.label}, ${day.label}, ${timeRange(slot)}, group ${slot.groupNumber ?? 'unknown'}`}
                      className={`absolute overflow-hidden rounded-lg border-l-[3px] p-2 text-left ${onSelectEvent ? 'transition hover:brightness-[0.97] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ed852d]' : ''} ${style.className}`}
                      style={{top:(slot.startMinute-layout.startMinute)/60*TIMETABLE_PIXELS_PER_HOUR+2,height,left:`calc(${slot.lane*width}% + 3px)`,width:`calc(${width}% - 6px)`}}>
                      <span className="block truncate text-xs font-bold leading-snug">{slot.courseCode}</span>
                      {height>=49 && <span className="mt-0.5 block truncate text-[11px]">{style.label} · G{slot.groupNumber ?? '—'}</span>}
                      {height>=75 && <span className="mt-1 block truncate text-[11px] tabular-nums">{timeRange(slot)}</span>}
                    </Selectable>
                  );
                })}
              </div>)}
            </div>
          </div>
        </>
      )}
      {total > 0 && view === 'list' && <div className="print:hidden">{groupedDays}</div>}
      <div className="hidden print:block">
        <h2 className="text-lg font-semibold">{title}</h2>
        {layout.days.map(day => <section key={day.value} className="mb-4 break-inside-avoid">
          <h3 className="text-sm font-bold">{day.label}</h3>
          {day.events.length ? day.events.map(slot => <p key={slot.key} className="text-xs">{timeRange(slot)} · {slot.courseCode} {slot.courseName} · {getType(slot.type).label} · Group {slot.groupNumber} · Room {slot.room || 'TBA'}</p>) : <p className="text-xs">Day off</p>}
        </section>)}
      </div>
      <p className="border-t border-[#edf1f5] px-5 py-2.5 text-xs text-[#536a80] print:hidden">Times shown in Cairo time. Days off are displayed for the academic week.</p>
    </section>
  );
}
