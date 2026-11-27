import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function OfferingPagination({ page, pageSize, total, totalPages, onPage, busy = false, itemLabel = 'offerings', ariaLabel = 'Offering pages' }) {
  return <div className="co-list-pagination">
    <p>Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total} {itemLabel}</p>
    <nav aria-label={ariaLabel} className="co-pagination-buttons">
      <Button type="button" variant="outline" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="size-4" aria-hidden="true" /><span className="sr-only">Previous page</span></Button>
      {Array.from({ length: Math.min(3, totalPages || 0) }, (_, index) => Math.max(1, Math.min(page - 1, Math.max(1, totalPages - 2))) + index).map(pageNumber =>
        <Button key={pageNumber} type="button" variant={pageNumber === page ? 'default' : 'outline'} aria-current={pageNumber === page ? 'page' : undefined} disabled={busy} onClick={() => onPage(pageNumber)}>{pageNumber}</Button>)}
      <Button type="button" variant="outline" disabled={busy || page >= totalPages} onClick={() => onPage(page + 1)}><span className="sr-only">Next page</span><ChevronRight className="size-4" aria-hidden="true" /></Button>
    </nav>
  </div>;
}
