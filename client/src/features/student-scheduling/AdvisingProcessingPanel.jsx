import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { processAdvisingSchedule } from '../../api/sprint2Scheduling.js';

export function AdvisingProcessingPanel({ studentId, termId, onProcessed }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function handleProcess() {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await processAdvisingSchedule(studentId, termId);
      onProcessed();
    } catch (err) {
      setError(err?.message || 'Could not process the schedule.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="mai-review-panel rounded-lg border p-4 space-y-3">
      <h3 className="font-semibold">Finalize advising schedule</h3>
      <p className="text-sm text-muted-foreground">Processing requires a valid schedule, no pending slot-change requests, and resolved approvals and payments.</p>
      {error && <OfferingFeedback kind="error">{error}</OfferingFeedback>}
      <div className="mai-review-actions"><Button type="button" disabled={loading} onClick={handleProcess}>
        {loading ? 'Processing…' : 'Process Advising Schedule'}
      </Button></div>
    </div>
  );
}
