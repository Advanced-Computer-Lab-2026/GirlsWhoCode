import { Button } from '@/components/ui/button';

export function CourseOfferingsList({ result, busy, onSelect, onPage }) {
  return <section aria-label="Offering list" className="space-y-4">
    {result.data.length === 0 && <p role="status">{result.meta.total === 0 ? 'No offerings for the selected term.' : 'No offerings on this page. Return to the previous page.'}</p>}
    <ul className="space-y-3">{result.data.map((offering) => <li key={offering._id} className="space-y-2 rounded border border-border p-4">
      <h2 className="font-semibold">{offering.course?.courseCode ?? offering.courseId} — {offering.course?.name ?? 'Course reference unavailable'}</h2>
      <p>{offering.isPublished ? 'Published' : 'Unpublished'}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => onSelect(offering._id)}>View full details<span className="sr-only"> for {offering.course?.courseCode ?? offering._id}</span></Button>
    </li>)}</ul>
    <p>{result.meta.totalPages ? `Page ${result.meta.page} of ${result.meta.totalPages}` : '0 pages'} · {result.meta.total} offerings</p>
    <nav aria-label="Offering pages" className="flex gap-3">
      <Button type="button" variant="outline" disabled={busy || result.meta.page <= 1} onClick={() => onPage(result.meta.page - 1)}>Previous</Button>
      <Button type="button" variant="outline" disabled={busy || result.meta.page >= result.meta.totalPages} onClick={() => onPage(result.meta.page + 1)}>Next</Button>
    </nav>
  </section>;
}
