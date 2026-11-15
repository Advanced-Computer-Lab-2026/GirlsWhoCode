import { useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table.jsx';

const TERMS_PER_PAGE = 7;

function formatDate(value) {
  if (!value) return '—';
  const datePart = String(value).slice(0, 10);
  const date = new Date(`${datePart}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(date);
}

function DateRange({ start, end }) {
  return (
    <span className="admin-terms-date-range">
      <span>{formatDate(start)}</span>
      <span aria-hidden="true" className="admin-terms-date-separator">–</span>
      <span>{formatDate(end)}</span>
    </span>
  );
}

export function AcademicTermList({
  terms,
  loading,
  error,
  selectedTermId,
  onSelectTerm,
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(terms.length / TERMS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * TERMS_PER_PAGE;
  const visibleTerms = terms.slice(startIndex, startIndex + TERMS_PER_PAGE);

  function goToPage(nextPage) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) return;
    setPage(nextPage);
    // The selected summary should always refer to a row visible on the new page.
    const firstTerm = terms[(nextPage - 1) * TERMS_PER_PAGE];
    if (firstTerm) onSelectTerm(firstTerm);
  }

  if (loading) {
    const headings = ['Academic Year', 'Season', 'Term Dates', 'Registration Dates', 'Teaching Dates'];
    return (
      <div className="admin-terms-list admin-terms-list-skeleton" role="status" aria-busy="true" aria-label="Loading academic terms">
        <span className="sr-only">Loading academic terms</span>
        <div className="admin-terms-list-heading" aria-hidden="true">
          <span className="admin-terms-skeleton-line" style={{ width: '210px', height: '22px' }} />
          <span className="admin-terms-skeleton-line" style={{ width: '65%', height: '11px' }} />
        </div>
        <div aria-hidden="true">
          <Table className="admin-terms-table">
            <TableHeader><TableRow>{headings.map((heading) => <TableHead key={heading}>{heading}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{Array.from({ length: TERMS_PER_PAGE }, (_, row) => (
              <TableRow key={row}>
                {headings.map((heading, col) => (
                  <TableCell key={heading}>
                    <span className="admin-terms-skeleton-line" style={{ width: col === 1 ? '64px' : col === 0 ? '86px' : row % 2 ? '85%' : '95%', height: '12px' }} />
                  </TableCell>
                ))}
              </TableRow>
            ))}</TableBody>
          </Table>
          <div className="admin-terms-pagination">
            <span className="admin-terms-skeleton-line" style={{ width: '138px', height: '12px' }} />
            <div className="admin-terms-skeleton-page-controls">
              {[0, 1, 2].map((i) => <span key={i} className="admin-terms-skeleton-line" style={{ width: '36px', height: '36px', borderRadius: '8px' }} />)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive p-4 text-sm text-destructive">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
        {error}
      </p>
    );
  }

  if (terms.length === 0) {
    return (
      <p role="status" className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No academic terms have been created yet.
      </p>
    );
  }

  return (
    <div className="admin-terms-list">
      <div className="admin-terms-list-heading">
        <h2>All Academic Terms</h2>
        <p>Select a row to view its dates and deadlines in the card beside the table.</p>
      </div>
      <Table className="admin-terms-table">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Academic Year</TableHead>
            <TableHead scope="col">Season</TableHead>
            <TableHead scope="col">Term Dates</TableHead>
            <TableHead scope="col">Registration Dates</TableHead>
            <TableHead scope="col">Teaching Dates</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibleTerms.map((term) => {
            const selected = term._id === selectedTermId;
            return (
              <TableRow
                key={term._id}
                aria-selected={selected}
                data-state={selected ? 'selected' : undefined}
                onClick={() => onSelectTerm(term)}
                className="admin-terms-table-row"
              >
                <TableCell>
                  <button
                    type="button"
                    className="admin-terms-row-select"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectTerm(term);
                    }}
                    aria-label={`Select ${term.season} ${term.academicYear}`}
                    aria-pressed={selected}
                  >
                    {term.academicYear}
                  </button>
                </TableCell>
                <TableCell className="admin-terms-season">{term.season}</TableCell>
                <TableCell><DateRange start={term.termStartDate} end={term.termEndDate} /></TableCell>
                <TableCell><DateRange start={term.registrationStartDate} end={term.registrationEndDate} /></TableCell>
                <TableCell><DateRange start={term.teachingStartDate} end={term.teachingEndDate} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="admin-terms-pagination" aria-label="Academic term pagination">
        <p className="admin-terms-pagination-summary">
          Showing {startIndex + 1}–{Math.min(startIndex + TERMS_PER_PAGE, terms.length)} of {terms.length} terms
        </p>
        {totalPages > 1 && (
          <nav className="admin-terms-pagination-controls" aria-label="Academic term pages">
            <button type="button" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page">
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                onClick={() => goToPage(pageNumber)}
                aria-label={`Page ${pageNumber}`}
                aria-current={currentPage === pageNumber ? 'page' : undefined}
                className={currentPage === pageNumber ? 'admin-terms-pagination-active' : undefined}
              >
                {pageNumber}
              </button>
            ))}
            <button type="button" onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} aria-label="Next page">
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
