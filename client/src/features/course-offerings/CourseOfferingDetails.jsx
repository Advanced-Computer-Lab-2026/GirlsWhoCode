import { DAYS } from './offeringPresentation';

export function CourseOfferingDetails({ offering }) {
  const term = offering.academicTerm;
  return <section aria-label="Offering details" className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6">
    <h2 className="text-xl font-semibold">{offering.course?.courseCode ?? offering.courseId} — {offering.course === undefined ? 'Course offering' : offering.course?.name ?? 'Course reference unavailable'}</h2>
    <details className="text-xs text-muted-foreground"><summary className="cursor-pointer focus-visible:outline-2 focus-visible:outline-ring">Technical references</summary><p className="mt-2 break-all leading-relaxed">Offering ID: {offering._id}<br />Course ID: {offering.courseId} · Academic term ID: {offering.academicTermId}</p></details>
    {term && <p>Academic year: {term.academicYear} · Term: {term.season}</p>}
    <p>Publication status: {offering.isPublished ? 'Published' : 'Unpublished'}</p>
    <h3 className="font-semibold">Eligible major/semester groups</h3>
    {offering.eligibleGroups.length ? <ul className="flex flex-wrap gap-2">{offering.eligibleGroups.map((group, index) => <li key={index} className="rounded-md bg-muted px-3 py-1 text-sm">{group.major} · Semester {group.semester}</li>)}</ul> : <p>No eligible groups recorded.</p>}
    <div className="overflow-x-auto rounded border border-border" role="region" aria-label="Teaching slots" tabIndex={0}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="p-3 text-left font-semibold">All lecture, tutorial and lab slots · Times in Africa/Cairo</caption>
        <thead className="bg-muted"><tr>{['Type / group', 'Instructors', 'Day', 'Start', 'End', 'Room', 'Maximum capacity', 'Assigned students', 'Remaining capacity'].map((heading) => <th key={heading} scope="col" className="border border-border p-2">{heading}</th>)}</tr></thead>
        <tbody>{offering.slots.map((slot) => <tr key={slot._id} className="align-top hover:bg-muted/30">
          <th scope="row" className="border border-border p-2 font-normal">{slot.type} / {slot.groupNumber}<details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">Slot references</summary><p className="break-all">{slot._id}<br />{slot.instructorIds.join(', ')}</p></details></th>
          <td className="border border-border p-2">{slot.instructorIds.map((instructorId, index) => <p key={instructorId}>{slot.instructors === undefined ? 'Instructor details unavailable' : slot.instructors[index]?.fullName ?? 'Instructor reference unavailable'}</p>)}</td>
          {[DAYS[slot.day - 1] ?? slot.day, slot.startTime, slot.endTime, slot.room, slot.maximumCapacity, slot.assignedStudentCount, slot.remainingCapacity].map((value, index) => <td key={index} className="border border-border p-2">{value}</td>)}
        </tr>)}</tbody>
      </table>
      {offering.slots.length === 0 && <p className="p-3">No teaching slots recorded.</p>}
    </div>
  </section>;
}
