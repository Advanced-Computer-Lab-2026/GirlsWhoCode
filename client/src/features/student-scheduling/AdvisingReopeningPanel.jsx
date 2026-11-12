import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { reopenAdvisingSchedule } from '../../api/sprint2Scheduling.js';

export function AdvisingReopeningPanel({ studentId, termId, onReopened }) {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const cleanedReason = reason.trim();

  async function handleReopen(event) {
    event.preventDefault();
    if (loading || !cleanedReason || cleanedReason.length > 2000) return;
    setLoading(true);
    setError('');
    try {
      await reopenAdvisingSchedule(studentId, termId, cleanedReason);
      onReopened();
    } catch (err) {
      setError(err?.message || 'Could not reopen the schedule.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleReopen} className="rounded-lg border p-4 space-y-3">
      <h3 className="font-semibold">Reopen processed advising schedule</h3>
      <p className="text-sm text-muted-foreground">
        Reopening returns this schedule to DRAFT and hides it from the student until it is ready again.
      </p>
      <label htmlFor="reopening-reason" className="block text-sm font-medium">Reason for reopening (required)</label>
      <textarea id="reopening-reason" value={reason} onChange={event => setReason(event.target.value)}
        maxLength={2000} required rows={3} disabled={loading}
        className="w-full rounded-md border bg-background p-2 text-sm" />
      {error && <OfferingFeedback kind="error">{error}</OfferingFeedback>}
      <Button type="submit" disabled={loading || !cleanedReason || cleanedReason.length > 2000}>
        {loading ? 'Reopening…' : 'Reopen Advising Schedule'}
      </Button>
    </form>
  );
}
