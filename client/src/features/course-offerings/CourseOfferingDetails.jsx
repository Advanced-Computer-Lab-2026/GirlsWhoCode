import { CalendarDays, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { OfferingPagination } from './OfferingPagination';
import { TeachingGroupTabs, teachingTypeLabel } from './TeachingGroupTabs';
import { Button } from '@/components/ui/button';
import { DAYS } from './offeringPresentation';

const PAGE_SIZE = 7;

export function CourseOfferingDetails({ offering, children, onDeleteSlot, deleteDisabled = false }) {
  const term = offering.academicTerm;
  const [activeType, setActiveType] = useState(() => ['LECTURE', 'LAB', 'TUTORIAL'].find(type => offering.slots.some(slot => slot.type === type)) ?? 'LECTURE');
  const [pages, setPages] = useState({});
  return <section aria-label="Offering details" className="co-details">
    <div className="co-section-header"><CalendarDays className="size-4" aria-hidden="true" />Offering Information</div>
    <dl className="co-info-grid">
      <div><dt>Academic Term</dt><dd>{term ? `${term.season} ${term.academicYear}` : offering.academicTermId}</dd></div>
      <div><dt>Publication</dt><dd><span className={`co-status ${offering.isPublished ? 'co-status-published' : 'co-status-unpublished'}`}>{offering.isPublished ? 'Published' : 'Unpublished'}</span></dd></div>
      <div className="co-info-wide"><dt>Eligible Major / Semester Groups</dt><dd>{offering.eligibleGroups?.length ? offering.eligibleGroups.map(group => `${group.major} Semester ${group.semester}`).join(' · ') : 'No eligible groups recorded'}</dd></div>
    </dl>
    <div className="co-section-header"><CalendarDays className="size-4" aria-hidden="true" />Teaching Slots</div>
    <TeachingGroupTabs slots={offering.slots} value={activeType} onChange={setActiveType} disabled={deleteDisabled}>{type => {
      const label = `${teachingTypeLabel(type)} Groups`;
      const slots = offering.slots.filter(slot => slot.type === type);
      const page = Math.min(pages[type] ?? 1, Math.max(1, Math.ceil(slots.length / PAGE_SIZE)));
      const visibleSlots = slots.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      return <section key={type} className="co-detail-group" aria-label={label}>
        <div className="co-teaching-summary">{new Set(slots.map(slot => String(slot.groupNumber))).size} groups · {slots.length} meetings</div>
        {slots.length === 0 ? <p className="co-empty-message">No {label.toLowerCase()} recorded.</p> :
          <>
          <div className="co-slot-scroll" role="region" aria-label={`${label} table`} tabIndex={0}>
            <table className="co-slot-table">
              <thead><tr>{['Group', 'Day', 'Start', 'End', 'Room', 'Instructors', 'Capacity', 'Assigned', 'Remaining', 'Actions'].map(value => <th scope="col" key={value}>{value}</th>)}</tr></thead>
              <tbody>{visibleSlots.map(slot => <tr key={slot._id}>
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
          </div>
          {slots.length > PAGE_SIZE && <OfferingPagination page={page} pageSize={PAGE_SIZE} total={slots.length}
            totalPages={Math.ceil(slots.length / PAGE_SIZE)} itemLabel="meetings" ariaLabel={`${label} pagination`}
            busy={deleteDisabled} onPage={next => setPages(previous => ({ ...previous, [type]: next }))} />}
          </>}
      </section>;
    }}</TeachingGroupTabs>
    {children}
  </section>;
}
