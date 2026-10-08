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
      <p className="text-sm text-muted-foreground">
        Loading academic terms...
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (terms.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No academic terms have been created yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {terms.map((term) => (
        <article
          key={term._id}
          className="rounded-lg border border-border bg-background p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold">
                {term.academicYear}{' '}
                —{' '}
                {term.season}
              </h3>

              <div className="mt-3 space-y-1 text-sm text-muted-foreground">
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
              View / Edit
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}