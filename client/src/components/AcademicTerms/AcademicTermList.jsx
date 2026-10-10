import { LoaderCircle, AlertCircle, CalendarDays, Pencil } from 'lucide-react';
import { Button } from '../ui/button.jsx';

function formatDate(value) {
  if (!value) {
    return '—';
  }

  return value;
}

export function AcademicTermList({
  terms,
  loading,
  error,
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
    <div className="space-y-4">
      {terms.map((term) => (
        <article
          key={term._id}
          className="rounded-lg border border-border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-semibold">
                <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                {term.academicYear}{' '}
                —{' '}
                {term.season}
              </h3>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 text-sm text-muted-foreground">
                <p>
                  Registration:{' '}
                  {formatDate(
                    term.registrationStartDate,
                  )}{' '}
                  →{' '}
                  {formatDate(
                    term.registrationEndDate,
                  )}
                </p>

                <p>
                  Term:{' '}
                  {formatDate(
                    term.termStartDate,
                  )}{' '}
                  →{' '}
                  {formatDate(
                    term.termEndDate,
                  )}
                </p>

                <p>
                  Teaching:{' '}
                  {formatDate(
                    term.teachingStartDate,
                  )}{' '}
                  →{' '}
                  {formatDate(
                    term.teachingEndDate,
                  )}
                </p>

                <p>
                  Advising deadline:{' '}
                  {formatDate(
                    term.advisingDeadline,
                  )}
                </p>

                <p>
                  Schedule swap deadline:{' '}
                  {formatDate(
                    term.wholeScheduleSwapDeadline,
                  )}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={() =>
                onSelectTerm(term)
              }
            >
              <Pencil aria-hidden="true" className="size-4" /> View / Edit
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}