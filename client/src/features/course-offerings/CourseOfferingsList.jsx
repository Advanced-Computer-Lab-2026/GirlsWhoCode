import { List } from 'lucide-react';
import { OfferingPagination } from './OfferingPagination';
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
    <OfferingPagination page={result.meta.page} pageSize={result.meta.pageSize ?? pageSize} total={result.meta.total}
      totalPages={result.meta.totalPages} busy={busy} onPage={onPage} />
  </section>;
}
