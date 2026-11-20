import { useId, useMemo, useState } from 'react';
import { buildStudentTimetable, formatClassTime, TIMETABLE_PIXELS_PER_HOUR } from '../../components/scheduling/weeklyTimetableLayout.js';

const sessionStyles = {
  LECTURE: { label: 'Lecture', dot: 'bg-[#3377b8]', card: 'border-l-[#3377b8] bg-[#e6f0fb] text-[#244a70]' },
  TUTORIAL: { label: 'Tutorial', dot: 'bg-[#c48837]', card: 'border-l-[#c48837] bg-[#fff1df] text-[#745020]' },
  LAB: { label: 'Lab', dot: 'bg-[#328c7c]', card: 'border-l-[#328c7c] bg-[#e3f3ee] text-[#245f55]' },
};
const otherSession = { label: 'Class', dot: 'bg-slate-500', card: 'border-l-slate-500 bg-slate-100 text-slate-800' };
const sessionStyle = slot => sessionStyles[String(slot.type).toUpperCase()] ?? otherSession;
const timeRange = slot => `${formatClassTime(slot.startMinute)}–${formatClassTime(slot.endMinute)}`;
const pixels = minutes => minutes * TIMETABLE_PIXELS_PER_HOUR / 60;
const focusStyle = 'focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ed852d]';

export function getRoomName(room) {
  const name = typeof room === 'string' ? room.trim() : '';
  return /^(?:t\.?b\.?[ad]\.?|n\/?a|unknown|unassigned|not assigned|to be (?:announced|determined)|[-–—]+)$/i.test(name) ? '' : name;
}

function WeekCard({ slot, day, weekStart, onSelect }) {
  const style = sessionStyle(slot);
  const room = getRoomName(slot.room);
  const duration = pixels(slot.endMinute - slot.startMinute);
  const inset = Math.min(2, duration / 8);
  const height = duration - 2 * inset;
  const width = 100 / slot.lanes;
  const label = [slot.courseCode, style.label, day, timeRange(slot), slot.groupNumber != null && `Group ${slot.groupNumber}`, room && `Room ${room}`].filter(Boolean).join(', ');

  return (
    <button type="button" aria-label={label} title={label} onClick={() => onSelect(slot)}
      className={`absolute flex flex-col justify-center overflow-hidden rounded-lg border-l-[3px] px-1.5 text-left transition hover:brightness-[0.97] ${focusStyle} ${style.card}`}
      style={{
        top: pixels(slot.startMinute - weekStart) + inset,
        height,
        left: `calc(${slot.lane * width}% + min(3px, ${width / 8}%))`,
        width: `calc(${width}% - min(6px, ${width / 4}%))`,
      }}>
      {height >= 13 && (!room || height >= 28) && <span className="w-full truncate text-xs font-bold leading-[13px]">{slot.courseCode}</span>}
      {height >= 13 && room && <span className="w-full truncate text-[11px] leading-[13px]">{room}</span>}
      {height >= 47 && <span className="w-full truncate text-[11px] leading-[13px]">{style.label}{slot.groupNumber != null && ` · G${slot.groupNumber}`}</span>}
      {height >= 64 && <span className="w-full truncate text-[11px] leading-[13px] tabular-nums">{timeRange(slot)}</span>}
    </button>
  );
}

export function SwapPreviewTimetable({ schedule, title, onSelect }) {
  const [view, setView] = useState('week');
  const titleId = useId();
  const layout = useMemo(() => buildStudentTimetable(schedule), [schedule]);
  const columns = `58px ${layout.days.map(day => day.events.length ? 'minmax(0,1.6fr)' : 'minmax(0,1fr)').join(' ')}`;

  return (
    <section aria-labelledby={titleId} className="overflow-hidden rounded-2xl border border-[#d9e3ee] bg-white shadow-[0_8px_28px_rgba(31,58,86,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div>
          <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[#253e59]">{title}</h2>
          <p className="mt-0.5 text-xs text-[#536a80]">{layout.events.length} class {layout.events.length === 1 ? 'session' : 'sessions'}</p>
        </div>
        <div role="group" aria-label="Timetable view" className="inline-flex items-center rounded-lg border border-[#e0e7ef] bg-[#f3f6fa] p-1">
          {[['week', 'Week'], ['list', 'List']].map(([value, label]) => (
            <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${focusStyle} ${view === value ? 'bg-white text-[#263f5a] shadow-sm' : 'text-[#536a80]'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[#edf1f5] px-4 py-2.5 text-xs text-[#61788e] sm:px-6">
        {Object.values(sessionStyles).map(style => (
          <span key={style.label} className="inline-flex items-center gap-2"><span aria-hidden="true" className={`size-2 rounded-full ${style.dot}`} />{style.label}</span>
        ))}
      </div>
      {!layout.events.length ? (
        <p role="alert" className="px-5 py-8 text-center text-sm text-[#8b4b24]">This schedule has no displayable class slots.</p>
      ) : view === 'week' ? (
        <div className="overflow-x-auto" aria-label="Weekly calendar, Monday through Sunday">
          <div className="grid min-w-[720px] border-b border-[#e0e8f0] bg-[#f6f8fb]" style={{ gridTemplateColumns: columns }}>
            <div className="border-r border-[#e2eaf1] py-3 text-center text-[10px] font-bold uppercase tracking-wider text-[#536a80]">Time</div>
            {layout.days.map(day => (
              <div key={day.value} className={`border-r border-[#e2eaf1] px-1 py-2.5 text-center last:border-r-0 ${day.events.length ? 'bg-[#f0f5fb]' : ''}`}>
                <div className="text-xs font-semibold text-[#314c68]">{day.short}</div>
                <div className="text-[10px] text-[#536a80]">{day.events.length ? `${day.events.length} ${day.events.length === 1 ? 'class' : 'classes'}` : 'Day off'}</div>
              </div>
            ))}
          </div>
          <div className="grid min-w-[720px]" style={{ gridTemplateColumns: columns, height: layout.height }}>
            <div className="relative border-r border-[#e5ecf2] bg-[#fbfcfe]">
              {layout.hours.slice(0, -1).map(hour => (
                <span key={hour} className="absolute right-2 text-[10px] tabular-nums text-[#536a80]" style={{ top: Math.max(2, pixels(hour - layout.startMinute) - 6) }}>{formatClassTime(hour)}</span>
              ))}
            </div>
            {layout.days.map(day => (
              <div key={day.value} className={`relative min-w-0 border-r border-[#e5ecf2] last:border-r-0 ${day.events.length ? 'bg-white' : 'bg-[#f9fbfd]'}`}
                style={{ backgroundImage: `repeating-linear-gradient(to bottom,#edf1f6 0px,#edf1f6 1px,transparent 1px,transparent ${TIMETABLE_PIXELS_PER_HOUR}px)` }}>
                {!day.events.length && <span className="absolute inset-x-0 top-8 text-center text-[11px] text-[#536a80]">Day off</span>}
                {day.events.map(slot => <WeekCard key={slot.key} slot={slot} day={day.label} weekStart={layout.startMinute} onSelect={onSelect} />)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#e6edf3]" aria-label="Classes grouped by day">
          {layout.days.map(day => (
            <section key={day.value} className="grid gap-2 px-4 py-3 sm:grid-cols-[110px_minmax(0,1fr)] sm:px-5">
              <h3 className="text-sm font-semibold text-[#2d4763]">{day.label}</h3>
              {!day.events.length ? <p className="text-sm text-[#536a80]">Day off</p> : (
                <div className="space-y-2">
                  {day.events.map(slot => {
                    const style = sessionStyle(slot);
                    const room = getRoomName(slot.room);
                    return (
                      <button type="button" key={slot.key} onClick={() => onSelect(slot)}
                        className={`grid w-full gap-y-1 rounded-lg border border-[#dce6ef] bg-white px-3 py-3 text-left hover:border-[#9eb9d3] ${focusStyle}`}>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-[#45627d]">
                          <span className="font-semibold tabular-nums">{timeRange(slot)}</span>
                          <span aria-hidden="true" className={`size-2 rounded-full ${style.dot}`} />
                          <span>{style.label}{slot.groupNumber != null && ` · Group ${slot.groupNumber}`}</span>
                        </span>
                        <span className="text-sm font-semibold text-[#273f58]">{slot.courseCode} <span className="font-normal text-[#536a80]">· {slot.courseName}</span></span>
                        {room && <span className="text-xs font-medium text-[#45627d] [overflow-wrap:anywhere]">Room {room}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      <p className="border-t border-[#edf1f5] px-5 py-2.5 text-xs text-[#536a80]">
        Times shown in Cairo time. {view === 'week' ? 'Select a class or switch to List for full room details.' : 'Select a class for details.'}
      </p>
    </section>
  );
}
