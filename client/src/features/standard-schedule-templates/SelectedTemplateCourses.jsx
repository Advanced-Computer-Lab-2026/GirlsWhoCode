import { weekdayLabel } from '@/lib/weekdays';

export default function SelectedTemplateCourses({ assignments, offerings }) {
  const offeringsById = new Map(offerings.map((offering) => [String(offering._id), offering]));

  return (
    <aside className="schedule-templates-summary" aria-labelledby="selected-template-courses">
      <div className="schedule-templates-summary-heading">
        <h2 id="selected-template-courses">Selected Courses</h2>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {assignments.length}
        </span>
      </div>

      {assignments.length === 0 ? (
        <p className="text-sm text-muted-foreground">Select a course offering to add it here.</p>
      ) : (
        <ul className="schedule-templates-summary-list">
          {assignments.map(({ courseOfferingId, assignedSlotIds }) => {
            const offering = offeringsById.get(String(courseOfferingId));
            const course = offering?.courseId;
            const slotsById = new Map((offering?.slots ?? []).map((slot) => [String(slot._id), slot]));

            return (
              <li key={courseOfferingId}>
                <h3>{course ? `${course.courseCode} · ${course.name}` : 'Course details unavailable'}</h3>
                {assignedSlotIds.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No slots selected</p>
                ) : (
                  <ul className="schedule-templates-summary-slots">
                    {assignedSlotIds.map((slotId) => {
                      const slot = slotsById.get(String(slotId));
                      return (
                        <li key={slotId}>
                          {slot
                            ? `${slot.type} · Group ${slot.groupNumber} · ${weekdayLabel(slot.day)} ${slot.startTime}–${slot.endTime}`
                            : 'Slot details unavailable'}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
