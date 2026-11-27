import { Button } from '@/components/ui/button';

export const COURSE_PAGE_SIZE = 5;

export function CourseListPagination({ count, page, onPageChange }) {
  const pages = Math.ceil(count / COURSE_PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav aria-label="Course pages" className="flex flex-wrap items-center justify-between gap-2 py-3">
      <span className="text-sm text-muted-foreground">Showing {page * COURSE_PAGE_SIZE + 1}–{Math.min((page + 1) * COURSE_PAGE_SIZE, count)} of {count}</span>
      <div className="flex items-center gap-1">
        <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>Previous</Button>
        {Array.from({ length: pages }, (_, i) => <Button key={i} type="button" size="sm" variant={i === page ? 'default' : 'ghost'} aria-current={i === page ? 'page' : undefined} onClick={() => onPageChange(i)}>{i + 1}</Button>)}
        <Button type="button" variant="outline" size="sm" disabled={page === pages - 1} onClick={() => onPageChange(page + 1)}>Next</Button>
      </div>
    </nav>
  );
}
