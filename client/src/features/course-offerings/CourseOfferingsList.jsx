import { ChevronLeft, ChevronRight, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableDeleteButton } from '@/components/shared/TableDeleteButton.jsx';

export function CourseOfferingsList({ result, busy, onSelect, onPage, onDeleteOffering, highlightedId, loading = false, pageSize = 7 }) {
  if (loading) return <div className="co-list-skeleton" role="status" aria-label="Loading course offerings" aria-busy="true">
    <span className="sr-only">Loading course offerings</span>
    <div className="co-table-scroll"><table className="co-table" aria-hidden="true">
      <thead><tr>{['Course Code', 'Course Name', 'Publication Status', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{Array.from({ length: pageSize }, (_, row) => <tr key={row}>{Array.from({ length: 4 }, (_, col) => <td key={col}><span className="co-skeleton co-skeleton-cell" /></td>)}</tr>)}</tbody>
    </table></div>
    <div className="co-list-pagination"><span className="co-skeleton co-skeleton-count" />
      <div className="co-pagination-buttons">{[0,1,2].map(index => <span key={index} className="co-skeleton co-skeleton-page" />)}</div>
    </div>
  </div>;
  return <section aria-label="Offering list" className="space-y-4">
    {result.data.length === 0 && <p role="status" className="rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground"><List className="mx-auto mb-2 size-5" aria-hidden="true" />{result.meta.total === 0 ? 'No offerings for the selected term.' : 'No offerings on this page. Return to the previous page.'}</p>}
    {result.data.length > 0 && <div className="co-table-scroll" role="region" aria-label="Course offerings table" tabIndex={0}>
      <table className="co-table">
        <caption className="sr-only">Course offerings for the loaded academic term</caption>
        <thead><tr>{['Course Code', 'Course Name', 'Publication Status', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{result.data.map(offering => {
          return <tr key={offering._id} className="co-offering-row" aria-selected={offering._id === highlightedId} onClick={() => { if (!busy) onSelect(offering._id); }}>
            <th scope="row"><button type="button" className="co-row-select" disabled={busy} onClick={(event) => { event.stopPropagation(); onSelect(offering._id); }} aria-label={`Select ${offering.course?.courseCode ?? offering._id}`}><strong className="co-course-code">{offering.course?.courseCode ?? offering.courseId}</strong></button></th>
            <td><span className="co-course-name">{offering.course?.name ?? 'Course reference unavailable'}</span></td>
            <td><span className={`co-status ${offering.isPublished ? 'co-status-published' : 'co-status-unpublished'}`}>{offering.isPublished ? 'Published' : 'Unpublished'}</span></td>
            <td><TableDeleteButton label={`Delete offering ${offering.course?.courseCode ?? offering.courseId}`} disabled={busy || !onDeleteOffering} onDelete={() => onDeleteOffering(offering)} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <div className="co-list-pagination">
      <p>Showing {result.meta.total === 0 ? 0 : (result.meta.page - 1) * (result.meta.pageSize ?? pageSize) + 1}–{Math.min(result.meta.page * (result.meta.pageSize ?? pageSize), result.meta.total)} of {result.meta.total} offerings</p>
      <nav aria-label="Offering pages" className="co-pagination-buttons">
      <Button type="button" variant="outline" disabled={busy || result.meta.page <= 1} onClick={() => onPage(result.meta.page - 1)}><ChevronLeft className="size-4" aria-hidden="true" /><span className="sr-only">Previous page</span></Button>
      {Array.from({ length: Math.min(3, result.meta.totalPages || 0) }, (_, index) => Math.max(1, Math.min(result.meta.page - 1, Math.max(1, result.meta.totalPages - 2))) + index).map(page =>
        <Button key={page} type="button" variant={page === result.meta.page ? 'default' : 'outline'} aria-current={page === result.meta.page ? 'page' : undefined} disabled={busy} onClick={() => onPage(page)}>{page}</Button>)}
      <Button type="button" variant="outline" disabled={busy || result.meta.page >= result.meta.totalPages} onClick={() => onPage(result.meta.page + 1)}><span className="sr-only">Next page</span><ChevronRight className="size-4" aria-hidden="true" /></Button>
      </nav>
    </div>
  </section>;
}
