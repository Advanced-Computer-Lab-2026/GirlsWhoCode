import { DAYS } from './offeringPresentation';

export function CourseOfferingDetails({ offering }) {
  const term = offering.academicTerm;
  return <section aria-label="Offering details" className="co-details space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6">
    <header className="co-detail-header">
      <div>
        <p className="co-detail-eyebrow">Course offering</p>
        <h2><span className="co-detail-code">{offering.course?.courseCode ?? offering.courseId}</span><span className="co-detail-name">{offering.course === undefined ? 'Course offering' : offering.course?.name ?? 'Course reference unavailable'}</span></h2>
        {term && <p className="co-detail-term">Academic year: {term.academicYear} &middot; Term: {term.season}</p>}
      </div>
      <p className="co-detail-publication"><span>Publication status</span><span className={`co-status ${offering.isPublished ? 'co-status-published' : 'co-status-unpublished'}`}>{offering.isPublished ? 'Published' : 'Unpublished'}</span></p>
    </header>
    <details className="co-technical-references"><summary>Technical references</summary><p>Offering ID: {offering._id}<br />Course ID: {offering.courseId} &middot; Academic term ID: {offering.academicTermId}</p></details>
    <section className="co-eligibility" aria-label="Eligible major and semester groups">
      <h3>Eligible major/semester groups</h3>
      {offering.eligibleGroups.length ? <ul>{offering.eligibleGroups.map((group, index) => <li key={index}>{group.major} &middot; Semester {group.semester}</li>)}</ul> : <p>No eligible groups recorded.</p>}
    </section>
    <div className="co-slot-heading"><h3>Teaching slots</h3><p id="co-slot-scroll-help">Times in Africa/Cairo. Scroll horizontally to view all slot and capacity details.</p></div>
    <div className="co-slot-scroll" role="region" aria-label="Teaching slots" aria-describedby="co-slot-scroll-help" tabIndex={0}>
      <table className="co-slot-table w-full border-collapse text-left text-sm">
        <caption className="p-3 text-left font-semibold">All lecture, tutorial and lab slots · Times in Africa/Cairo</caption>
        <thead className="bg-muted"><tr>{['Type / group', 'Instructors', 'Day', 'Start', 'End', 'Room', 'Maximum capacity', 'Assigned students', 'Remaining capacity'].map((heading) => <th key={heading} scope="col" className="border border-border p-2">{heading}</th>)}</tr></thead>
        <tbody>{offering.slots.map((slot) => <tr key={slot._id} className="align-top hover:bg-muted/30">
          <th scope="row" className="border border-border p-2 font-normal"><span className={`co-slot-type co-group-${slot.type.toLowerCase()}`}>{slot.type}</span><span className="co-slot-group">Group {slot.groupNumber}</span><details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">Slot references</summary><p className="break-all">{slot._id}<br />{slot.instructorIds.join(', ')}</p></details></th>
          <td className="border border-border p-2">{slot.instructorIds.map((instructorId, index) => <p key={instructorId}>{slot.instructors === undefined ? 'Instructor details unavailable' : slot.instructors[index]?.fullName ?? 'Instructor reference unavailable'}</p>)}</td>
          {[DAYS[slot.day - 1] ?? slot.day, slot.startTime, slot.endTime, slot.room, slot.maximumCapacity, slot.assignedStudentCount, slot.remainingCapacity].map((value, index) => <td key={index} className="border border-border p-2">{value}</td>)}
        </tr>)}</tbody>
      </table>
      {offering.slots.length === 0 && <p className="p-3">No teaching slots recorded.</p>}
    </div>
  </section>;
}
