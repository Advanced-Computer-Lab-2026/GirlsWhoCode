import { CalendarDays, Pencil } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import { Card } from '../ui/card.jsx';

function formatDate(value) {
  if (!value) return '—';
  // Calendar dates must not shift when viewed in another timezone.
  const datePart = String(value).slice(0, 10);
  const parsed = new Date(`${datePart}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(parsed);
}

function DateRow({ label, start, end }) {
  return (
    <div className="admin-terms-summary-row">
      <dt>{label}</dt>
      <dd>{formatDate(start)} <span aria-hidden="true">–</span> {formatDate(end)}</dd>
    </div>
  );
}

export function AcademicTermSummary({ term, loading, onEdit, disabled = false }) {
  return (
    <Card className="admin-terms-summary" aria-label="Selected academic term">
      <div className="admin-terms-summary-heading">
        <div>
          <p className="admin-terms-eyebrow">SELECTED TERM</p>
          <h2>
            <CalendarDays aria-hidden="true" className="size-5" />
            {loading ? 'Loading academic terms...' : term ? `${term.season} ${term.academicYear}` : 'No term selected'}
          </h2>
        </div>
        <Button type="button" onClick={onEdit} disabled={!term || loading || disabled}>
          <Pencil aria-hidden="true" className="size-4" /> Edit this term
        </Button>
      </div>
      {term ? (
        <dl className="admin-terms-summary-grid">
          <DateRow label="Registration period" start={term.registrationStartDate} end={term.registrationEndDate} />
          <DateRow label="Term period" start={term.termStartDate} end={term.termEndDate} />
          <DateRow label="Teaching period" start={term.teachingStartDate} end={term.teachingEndDate} />
          <div className="admin-terms-summary-row">
            <dt>Advising deadline</dt><dd>{formatDate(term.advisingDeadline)}</dd>
          </div>
          <div className="admin-terms-summary-row">
            <dt>Whole schedule swap deadline</dt><dd>{formatDate(term.wholeScheduleSwapDeadline)}</dd>
          </div>
        </dl>
      ) : (
        <p className="admin-terms-summary-placeholder" role="status">
          {loading ? 'Retrieving dates and deadlines…' : 'No academic terms are available yet. Create the first term to get started.'}
        </p>
      )}
    </Card>
  );
}
