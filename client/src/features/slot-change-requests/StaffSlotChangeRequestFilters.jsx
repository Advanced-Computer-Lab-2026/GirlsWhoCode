import { Button } from '../../components/ui/button.jsx';

const controlClass =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function StaffSlotChangeRequestFilters({
  filters,
  filterError,
  options,
  onChange,
  onClear,
  onRetry,
}) {
  return (
    <section
      aria-label="Filter slot-change requests"
      className="space-y-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Filters</h2>

        <Button
          type="button"
          variant="outline"
          onClick={onClear}
          disabled={!Object.values(filters).some(Boolean)}
        >
          Clear filters
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor="slot-filter-status"
            className="text-sm font-medium"
          >
            Request status
          </label>

          <select
            id="slot-filter-status"
            className={controlClass}
            value={filters.status}
            onChange={(event) => onChange('status', event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="WITHDRAWN">Withdrawn</option>
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="slot-filter-advisor"
            className="text-sm font-medium"
          >
            Advisor
          </label>

          <select
            id="slot-filter-advisor"
            className={controlClass}
            value={filters.advisorId}
            disabled={options.loading || Boolean(options.error)}
            onChange={(event) => onChange('advisorId', event.target.value)}
          >
            <option value="">
              {options.loading
                ? 'Loading advisors…'
                : 'All permitted advisors'}
            </option>

            {options.advisors.map((advisor) => (
              <option key={advisor.value} value={advisor.value}>
                {advisor.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="slot-filter-course"
            className="text-sm font-medium"
          >
            Course code (exact)
          </label>

          <input
            id="slot-filter-course"
            className={controlClass}
            value={filters.courseCode}
            maxLength={100}
            placeholder="For example: CSEN501"
            onChange={(event) =>
              onChange(
                'courseCode',
                event.target.value.replace(/\s+/g, '').toUpperCase(),
              )
            }
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="slot-filter-from"
            className="text-sm font-medium"
          >
            Submitted from (Cairo)
          </label>

          <input
            id="slot-filter-from"
            type="date"
            className={controlClass}
            value={filters.dateFrom}
            aria-invalid={Boolean(filterError)}
            aria-describedby={
              filterError ? 'slot-filter-date-error' : undefined
            }
            onChange={(event) => onChange('dateFrom', event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="slot-filter-to"
            className="text-sm font-medium"
          >
            Submitted to (Cairo)
          </label>

          <input
            id="slot-filter-to"
            type="date"
            className={controlClass}
            value={filters.dateTo}
            aria-invalid={Boolean(filterError)}
            aria-describedby={
              filterError ? 'slot-filter-date-error' : undefined
            }
            onChange={(event) => onChange('dateTo', event.target.value)}
          />
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Filters apply automatically alongside your search.
        Both date boundaries are included.
      </p>

      {filterError && (
        <p
          id="slot-filter-date-error"
          role="alert"
          className="text-sm text-destructive"
        >
          {filterError}
        </p>
      )}

      {options.error && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {options.error}
          </p>

          <Button type="button" variant="outline" onClick={onRetry}>
            Retry advisor choices
          </Button>
        </div>
      )}
    </section>
  );
}