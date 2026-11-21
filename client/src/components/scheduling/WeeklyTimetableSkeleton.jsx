import { SkeletonLine } from '../../features/student-scheduling/SchedulingContentSkeleton.jsx';
import { STUDENT_WEEKDAYS, TIMETABLE_PIXELS_PER_HOUR } from './weeklyTimetableLayout.js';

const COLUMNS = `58px repeat(${STUDENT_WEEKDAYS.length}, minmax(0, 1fr))`;
const HOUR_ROWS = 6;
// Pure visual placeholders, not sample courses or a prediction of the loaded schedule.
const PLACEHOLDER_BLOCKS = [[0, 2], [1, 3], [0, 3, 5], [], [1, 4], [2, 4], []];

export function ScheduleControlSkeleton({ width = 210, height = 44 }) {
  return <SkeletonLine width={width} height={height} style={{ borderRadius: 10 }} />;
}

export function WeeklyTimetableSkeleton({ label = 'Loading schedule…' }) {
  return (
    <section role="status" aria-live="polite" aria-busy="true" aria-label={label}
      className="overflow-hidden rounded-2xl border border-[color:var(--guc-schedule-line)] bg-card shadow-[var(--guc-schedule-shadow-panel)] print:hidden">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonLine width={180} height={22} />
            <SkeletonLine width="min(280px, 90%)" height={12} />
          </div>
          <div className="flex flex-wrap gap-2"><ScheduleControlSkeleton width={78} height={34} /><ScheduleControlSkeleton width={108} height={34} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[color:var(--guc-schedule-divider)] px-4 py-3 sm:px-6">
          {[62, 70, 48].map((width, i) => <div className="flex items-center gap-2" key={i}><SkeletonLine width={9} height={9} style={{borderRadius: '50%'}} /><SkeletonLine width={width} height={12} /></div>)}
        </div>
        <div className="overflow-hidden sm:overflow-x-auto">
          <div className="grid min-w-[720px] border-b border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-day-header)]" style={{ gridTemplateColumns: COLUMNS }}>
            <div className="flex items-center justify-center border-r border-[color:var(--guc-schedule-line)] px-2 py-3"><SkeletonLine width={32} height={11} /></div>
            {STUDENT_WEEKDAYS.map(day => <div key={day.value} className="flex flex-col items-center gap-2 border-r border-[color:var(--guc-schedule-line)] px-2 py-2.5 last:border-r-0"><SkeletonLine width="55%" height={13} /><SkeletonLine width="40%" height={10} /></div>)}
          </div>
          <div className="grid min-w-[720px]" style={{ gridTemplateColumns: COLUMNS, height: HOUR_ROWS * TIMETABLE_PIXELS_PER_HOUR }}>
            <div className="border-r border-[color:var(--guc-schedule-divider)] bg-[color:var(--guc-schedule-surface-soft)]">
              {Array.from({ length: HOUR_ROWS }, (_, index) => <div key={index} className="flex items-start justify-center px-2 pt-2" style={{height: TIMETABLE_PIXELS_PER_HOUR}}><SkeletonLine width={35} height={10} /></div>)}
            </div>
            {PLACEHOLDER_BLOCKS.map((blocks, day) => <div key={day} className="relative min-w-0 border-r border-[color:var(--guc-schedule-divider)] last:border-r-0" style={{ backgroundImage: `repeating-linear-gradient(to bottom, var(--guc-schedule-grid-line) 0px, var(--guc-schedule-grid-line) 1px, transparent 1px, transparent ${TIMETABLE_PIXELS_PER_HOUR}px)` }}>
              {blocks.map((hour, index) => <div key={hour} className="absolute inset-x-1.5 space-y-2 rounded-lg border border-[color:var(--guc-schedule-line)] bg-[color:var(--guc-schedule-surface-soft)] p-2" style={{top: hour * TIMETABLE_PIXELS_PER_HOUR + 4, height: TIMETABLE_PIXELS_PER_HOUR - 8}}><SkeletonLine width={index % 2 ? '76%' : '65%'} height={13} /><SkeletonLine width="47%" height={10} /></div>)}
            </div>)}
          </div>
        </div>
        <div className="border-t border-[color:var(--guc-schedule-divider)] px-5 py-3"><SkeletonLine width="min(320px, 85%)" height={11} /></div>
      </div>
    </section>
  );
}

export function StudentScheduleHeaderSkeleton({ actions = true }) {
  return <div className="space-y-4 print:hidden" aria-hidden="true">
    <SkeletonLine width={200} height={32} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3"><ScheduleControlSkeleton /><SkeletonLine width={130} height={18}/></div>
      {actions && <div className="flex flex-wrap gap-2"><ScheduleControlSkeleton width={130} /><ScheduleControlSkeleton width={155} /></div>}
    </div>
  </div>;
}

export function ScheduleListSkeleton({ label = 'Loading requests…', count = 3 }) {
  return <div role="status" aria-label={label} aria-busy="true" className="space-y-3 print:hidden">
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }, (_, index) => <div key={index} aria-hidden="true" className="flex min-h-16 items-center justify-between gap-4 rounded-xl border border-[color:var(--guc-schedule-line)] bg-card p-4">
      <div className="min-w-0 flex-1 space-y-2"><SkeletonLine width="min(195px, 85%)" height={15}/><SkeletonLine width="min(130px, 60%)" height={12}/></div>
      <ScheduleControlSkeleton width={72} height={28}/>
    </div>)}
  </div>;
}
