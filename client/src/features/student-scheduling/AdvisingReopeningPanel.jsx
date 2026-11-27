import { useId, useRef, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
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
  const reopeningRef = useRef(false);

  async function handleReopen(event) {
    event.preventDefault();

    if (loading || reopeningRef.current) return;

    if (!cleanedReason) {
      setReasonError(
        advisingErrorMessage({
          code: 'REOPENING_REASON_REQUIRED',
        })
      );

      reasonRef.current?.focus();
      return;
    }

    reopeningRef.current = true;

    setReasonError('');
    setLoading(true);
    setError('');

    try {
      await reopenAdvisingSchedule(
        studentId,
        termId,
        cleanedReason
      );

      onReopened(cleanedReason);

    } catch (err) {
      setError(err);

    } finally {
      reopeningRef.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="mai-review-panel rounded-lg border p-4 space-y-3">
      <h3 className="font-semibold">Schedule processed · read only</h3>
      <p className="text-sm text-muted-foreground">The final schedule is available to the student. Reopen it only if further changes are needed.</p>
      <Dialog>
        <div className="mai-review-actions mai-review-footer"><DialogTrigger asChild><Button type="button">Reopen Schedule</Button></DialogTrigger></div>
        <DialogContent><DialogHeader><DialogTitle>Reopen Schedule</DialogTitle></DialogHeader>
    <form
      noValidate
      onSubmit={handleReopen}
      className="acl-reopening-panel rounded-lg border p-4 space-y-3"
    >
      <h3 className="font-semibold">
        Reopen processed advising schedule
      </h3>

      <p className="text-sm text-muted-foreground">
        Reopening returns this schedule to DRAFT and hides it
        from the student until it is ready again.
      </p>

      <div className="acl-reopening-field">
        <label
          htmlFor={reasonId}
          className="block text-sm font-medium"
        >
          Reason for reopening (required)
        </label>

        <textarea
          id={reasonId}
          ref={reasonRef}
          value={reason}
          aria-invalid={Boolean(reasonError)}
          aria-describedby={
            reasonError ? `${reasonId}-error` : undefined
          }
          onChange={event => {
            setReason(event.target.value);

            if (event.target.value.trim()) {
              setReasonError('');
            }
          }}
          maxLength={2000}
          required
          rows={3}
          disabled={loading}
          className="acl-reopening-textarea w-full rounded-md border aria-invalid:border-destructive bg-background p-2 text-sm"
        />

        {reasonError && (
          <p
            id={`${reasonId}-error`}
            role="alert"
            className="acl-reopening-inline-error"
          >
            <CircleAlert
              className="acl-reopening-error-icon"
              aria-hidden="true"
            />

            <span>{reasonError}</span>
          </p>
        )}
      </div>

      {error && (
        <AdvisingErrorAlert
          error={error}
          title="Couldn’t reopen the schedule"
          message="Reload the schedule and check its status before trying again."
        />
      )}

      <Button type="submit" disabled={loading || !cleanedReason}>
        {loading ? 'Reopening…' : 'Reopen Advising Schedule'}
      </Button>
    </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}