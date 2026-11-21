import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AdvisingErrorAlert } from '@/features/error-feedback/AdvisingErrorAlert';
import { advisingErrorMessage } from '@/features/error-feedback/AdvisorErrorMessages';
import { reopenAdvisingSchedule } from '../../api/sprint2Scheduling.js';

export function AdvisingReopeningPanel({ studentId, termId, onReopened }) {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const reasonId = useId();
  const reasonRef = useRef(null);
  const [reasonError, setReasonError] = useState('');
  const cleanedReason = reason.trim();

  async function handleReopen(event) {
    event.preventDefault();
    if (loading) return;
    if (!cleanedReason) {
      setReasonError(advisingErrorMessage({ code: 'REOPENING_REASON_REQUIRED' }));
      reasonRef.current?.focus();
      return;
    }
    setReasonError('');
    setLoading(true);
    setError('');
    try {
      await reopenAdvisingSchedule(studentId, termId, cleanedReason);
      onReopened();
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form noValidate onSubmit={handleReopen} className="rounded-lg border p-4 space-y-3">
      <h3 className="font-semibold">Reopen processed advising schedule</h3>
      <p className="text-sm text-muted-foreground">
        Reopening returns this schedule to DRAFT and hides it from the student until it is ready again.
      </p>
      <label htmlFor={reasonId} className="block text-sm font-medium">Reason for reopening (required)</label>
      <textarea id={reasonId} ref={reasonRef} value={reason}
        aria-invalid={Boolean(reasonError)} aria-describedby={reasonError ? `${reasonId}-error` : undefined}
        onChange={event => { setReason(event.target.value); if (event.target.value.trim()) setReasonError(''); }}
        maxLength={2000} required rows={3} disabled={loading}
        className="w-full rounded-md border aria-invalid:border-destructive bg-background p-2 text-sm" />
       {reasonError && <p id={`${reasonId}-error`} role="alert" className="text-sm text-destructive">{reasonError}</p>}
      {error && <AdvisingErrorAlert error={error} title="Couldn’t reopen the schedule" message="Reload the schedule and check its status before trying again." />}
      <Button type="submit" disabled={loading}>
        {loading ? 'Reopening…' : 'Reopen Advising Schedule'}
      </Button>
    </form>
  );
}
