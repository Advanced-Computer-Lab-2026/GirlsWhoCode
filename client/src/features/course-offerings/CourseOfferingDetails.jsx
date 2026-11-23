import { CalendarDays, BookOpen, FlaskConical, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DAYS } from './offeringPresentation';

const GROUPS = [
  { type: 'LECTURE', label: 'Lecture Groups', Icon: BookOpen },
  { type: 'TUTORIAL', label: 'Tutorial Groups', Icon: Users },
  { type: 'LAB', label: 'Lab Groups', Icon: FlaskConical },
];

export function CourseOfferingDetails({ offering, children, onDeleteSlot, deleteDisabled = false }) {
  const term = offering.academicTerm;
  return <section aria-label="Offering details" className="co-details">
    <div className="co-section-header"><CalendarDays className="size-4" aria-hidden="true" />Offering Information</div>
    <dl className="co-info-grid">
      <div><dt>Academic Term</dt><dd>{term ? `${term.season} ${term.academicYear}` : offering.academicTermId}</dd></div>
      <div><dt>Publication</dt><dd><span className={`co-status ${offering.isPublished ? 'co-status-published' : 'co-status-unpublished'}`}>{offering.isPublished ? 'Published' : 'Unpublished'}</span></dd></div>
      <div className="co-info-wide"><dt>Eligible Major / Semester Groups</dt><dd>{offering.eligibleGroups?.length ? offering.eligibleGroups.map(group => `${group.major} Semester ${group.semester}`).join(' · ') : 'No eligible groups recorded'}</dd></div>
    </dl>
    {GROUPS.map(({ type, label, Icon }) => {
      const slots = offering.slots.filter(slot => slot.type === type);
      return <section key={type} className="co-detail-group" aria-label={label}>
        <div className="co-section-header"><Icon className="size-4" aria-hidden="true" />{label}<span className="co-group-total">{new Set(slots.map(slot => slot.groupNumber)).size} groups · {slots.length} meetings</span></div>
        {slots.length === 0 ? <p className="co-empty-message">No {label.toLowerCase()} recorded.</p> :
          <div className="co-slot-scroll" role="region" aria-label={`${label} table`} tabIndex={0}>
            <table className="co-slot-table">
              <thead><tr>{['Group', 'Day', 'Start', 'End', 'Room', 'Instructors', 'Capacity', 'Assigned', 'Remaining', 'Actions'].map(value => <th scope="col" key={value}>{value}</th>)}</tr></thead>
              <tbody>{slots.map(slot => <tr key={slot._id}>
                <th scope="row">{type === 'LECTURE' ? 'L' : type === 'TUTORIAL' ? 'T' : 'LB'}{slot.groupNumber}</th>
                <td>{DAYS[slot.day - 1] ?? slot.day}</td><td>{slot.startTime}</td><td>{slot.endTime}</td><td>{slot.room}</td>
                <td>{slot.instructorIds.map((id, index) => <span className="co-line" key={id}>{slot.instructors?.[index]?.fullName ?? 'Instructor reference unavailable'}</span>)}</td>
                <td>{slot.maximumCapacity}</td><td>{slot.assignedStudentCount}</td><td>{slot.remainingCapacity}</td>
                <td><Button type="button" variant="destructive" size="icon" className="size-8"
                  aria-label={`Delete ${type.toLowerCase()} group ${slot.groupNumber}`}
                  title={`Delete ${type.toLowerCase()} group ${slot.groupNumber}`}
                  disabled={deleteDisabled} onClick={() => onDeleteSlot?.(slot._id)}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>;
    })}
    {children}
  </section>;
}
