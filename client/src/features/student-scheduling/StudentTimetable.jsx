import { WeeklyTimetable } from '../../components/scheduling/WeeklyTimetable.jsx';

/** Backwards-compatible wrapper for the Advising Student experience.
 * Generic timetable visuals live in components/scheduling/WeeklyTimetable.
 */
export function StudentTimetable({ schedule, requestControl, onSelectClass, onRetry }) {
  return <WeeklyTimetable
    schedule={schedule}
    toolbar={requestControl}
    onSelectEvent={onSelectClass}
    onRetry={onRetry}
  />;
}
