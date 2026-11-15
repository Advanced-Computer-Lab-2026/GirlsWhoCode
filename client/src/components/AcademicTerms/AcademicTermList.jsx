import { AlertCircle, LoaderCircle } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table.jsx';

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
  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Loading academic terms...
      </p>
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
        <p>Select any row to view its dates and deadlines above.</p>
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
          {terms.map((term) => {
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
    </div>
  );
}
