import { ScheduleControlSkeleton } from './WeeklyTimetableSkeleton.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.jsx';

/** Shared term selector; parent owns active-term policy and fetch/retry state. */
export function AcademicTermSelector({ id = 'schedule-term', terms = [], value, onChange, disabled = false, loading = false, variant = 'native' }) {
  if (loading) return <span role="status" aria-label="Loading academic terms…"><ScheduleControlSkeleton /></span>;
  if (variant === 'dropdown') {
    return (
      <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} aria-label="Academic term">
          <SelectValue>{terms.find(term => String(term._id) === String(value))
            ? `${terms.find(term => String(term._id) === String(value)).season} ${terms.find(term => String(term._id) === String(value)).academicYear}`
            : 'Select an academic term'}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {terms.map(term => (
            <SelectItem key={term._id} value={String(term._id)}>
              {term.season} {term.academicYear}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return <>
    <label className="sr-only" htmlFor={id}>Academic term</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
      className="h-11 min-w-[210px] max-w-full rounded-xl border border-[color:var(--guc-schedule-control-border)] bg-card px-3 text-sm font-semibold text-[color:var(--guc-schedule-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guc-schedule-focus)]">
      <option value="" disabled>Select academic term</option>
      {terms.map(item => <option key={item._id} value={item._id}>{item.academicYear} · {item.season}</option>)}
    </select>
  </>;
}
