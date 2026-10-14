import { ChevronLeft, ChevronRight, Eye, List } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CourseOfferingsList({ result, busy, onSelect, onPage, highlightedId }) {
  return <section aria-label="Offering list" className="space-y-4">
    {result.data.length === 0 && <p role="status" className="rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground"><List className="mx-auto mb-2 size-5" aria-hidden="true" />{result.meta.total === 0 ? 'No offerings for the selected term.' : 'No offerings on this page. Return to the previous page.'}</p>}
    <ul className="space-y-3">{result.data.map((offering) => <li key={offering._id} className={`space-y-3 rounded-lg border bg-card p-4 ${offering._id === highlightedId ? 'border-primary' : 'border-border'}`}>
      {offering._id === highlightedId && <p className="text-sm font-medium">Newly created offering</p>}
      <h2 className="font-semibold">{offering.course?.courseCode ?? offering.courseId} — {offering.course?.name ?? 'Course reference unavailable'}</h2>
      <p className="text-sm text-muted-foreground">{offering.isPublished ? 'Published' : 'Unpublished'}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => onSelect(offering._id)}><Eye className="size-4" aria-hidden="true" />View full details<span className="sr-only"> for {offering.course?.courseCode ?? offering._id}</span></Button>
    </li>)}</ul>
    <p>{result.meta.totalPages ? `Page ${result.meta.page} of ${result.meta.totalPages}` : '0 pages'} · {result.meta.total} offerings</p>
    <nav aria-label="Offering pages" className="flex gap-3">
      <Button type="button" variant="outline" disabled={busy || result.meta.page <= 1} onClick={() => onPage(result.meta.page - 1)}><ChevronLeft className="size-4" aria-hidden="true" />Previous</Button>
      <Button type="button" variant="outline" disabled={busy || result.meta.page >= result.meta.totalPages} onClick={() => onPage(result.meta.page + 1)}>Next<ChevronRight className="size-4" aria-hidden="true" /></Button>
    </nav>
  </section>;
}
