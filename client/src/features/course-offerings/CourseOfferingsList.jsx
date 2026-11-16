import { ChevronLeft, ChevronRight, Eye, List } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CourseOfferingsList({ result, busy, onSelect, onPage, highlightedId }) {
  return <section aria-label="Offering list" className="space-y-4">
    {result.data.length === 0 && <p role="status" className="rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground"><List className="mx-auto mb-2 size-5" aria-hidden="true" />{result.meta.total === 0 ? 'No offerings for the selected term.' : 'No offerings on this page. Return to the previous page.'}</p>}
    {result.data.length > 0 && <div className="co-table-scroll" role="region" aria-label="Course offerings table" tabIndex={0}>
      <table className="co-table">
        <caption className="sr-only">Course offerings for the loaded academic term</caption>
        <thead><tr>{['Course', 'Instructors', 'Eligibility', 'Teaching groups', 'Publication', 'Action'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{result.data.map(offering => {
          const instructors = new Map();
          for (const slot of offering.slots) {
            slot.instructorIds.forEach((id, index) => {
              const name = slot.instructors?.[index]?.fullName;
              if (!instructors.has(id) || name) instructors.set(id, name ?? 'Instructor reference unavailable');
            });
          }
          return <tr key={offering._id} className={offering._id === highlightedId ? 'co-new-row' : undefined}>
            <th scope="row"><strong className="co-course-code">{offering.course?.courseCode ?? offering.courseId}</strong><span className="co-course-name">{offering.course?.name ?? 'Course reference unavailable'}</span>{offering._id === highlightedId && <span className="co-created">Newly created offering</span>}</th>
            <td>{instructors.size ? [...instructors].map(([id, name]) => <span className="co-line" key={id}>{name}</span>) : 'No instructors recorded.'}</td>
            <td>{offering.eligibleGroups.length ? offering.eligibleGroups.map((group, index) => <span className="co-line" key={index}>{group.major} · Semester {group.semester}</span>) : 'No eligible groups recorded.'}</td>
            <td>{[['LECTURE', 'Lecture'], ['TUTORIAL', 'Tutorial'], ['LAB', 'Lab']].map(([type, label]) => <span className={`co-group-count co-group-${type.toLowerCase()}`} key={type}><span>{label}</span><strong>{offering.slots.filter(slot => slot.type === type).length}</strong></span>)}</td>
            <td><span className={`co-status ${offering.isPublished ? 'co-status-published' : 'co-status-unpublished'}`}>{offering.isPublished ? 'Published' : 'Unpublished'}</span></td>
            <td><Button type="button" variant="outline" disabled={busy} onClick={() => onSelect(offering._id)}><Eye className="size-4" aria-hidden="true" />View Details<span className="sr-only"> for {offering.course?.courseCode ?? offering._id}</span></Button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <p>{result.meta.totalPages ? `Page ${result.meta.page} of ${result.meta.totalPages}` : '0 pages'} · {result.meta.total} offerings</p>
    <nav aria-label="Offering pages" className="flex gap-3">
      <Button type="button" variant="outline" disabled={busy || result.meta.page <= 1} onClick={() => onPage(result.meta.page - 1)}><ChevronLeft className="size-4" aria-hidden="true" />Previous</Button>
      <Button type="button" variant="outline" disabled={busy || result.meta.page >= result.meta.totalPages} onClick={() => onPage(result.meta.page + 1)}>Next<ChevronRight className="size-4" aria-hidden="true" /></Button>
    </nav>
  </section>;
}
