import { useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCheck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { validateDraftSchedule, markAdvisingDraftReady } from '@/api/sprint2Scheduling';

export function AdvisingDraftValidationPanel({ studentId, termId, onReady }) {
  const [state, setState] = useState({ loading: false, result: null, error: '' });
  async function markReady() {
    if (state.loading || !state.result?.valid) return;
    setState(current => ({ ...current, loading: true, error: '' }));
    try {
      await markAdvisingDraftReady(studentId, termId);
      onReady?.();
    } catch (error) {
      setState(current => ({ ...current, loading: false, result: null, error: error?.message ?? 'Unable to mark the schedule ready. Please validate again.' }));
    }
  }
  async function validate() {
    if (state.loading) return;
    setState({ loading: true, result: null, error: '' });
    try {
      const response = await validateDraftSchedule(studentId, termId);
      setState({ loading: false, result: response.data, error: '' });
    } catch (error) {
      setState({ loading: false, result: null, error: error?.message ?? 'Unable to validate the draft.' });
    }
  }
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-base font-semibold"><ClipboardCheck className="size-4" />Schedule Validation</h2>
          <p className="text-sm text-muted-foreground">Check the saved draft for missing courses, slots, conflicts, prerequisites and credit-hour issues.</p>
        </div>
        <Button type="button" onClick={validate} disabled={state.loading}>
          <RefreshCw className={`mr-2 size-4 ${state.loading ? 'animate-spin' : ''}`} />{state.loading ? 'Validating…' : 'Validate Draft'}
        </Button>
      </div>
      {state.result?.valid && !state.loading && (
        <Button type="button" onClick={markReady}>Mark Ready for Student Review</Button>
      )}
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.result && (state.result.valid ? (
        <p role="status" className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" />No validation issues found.</p>
      ) : (
        <div className="space-y-3" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold"><AlertCircle className="size-4 text-destructive" />Validation found {state.result.issueCount} issue{state.result.issueCount === 1 ? '' : 's'}.</p>
          <ul className="divide-y rounded-md border">
            {state.result.issues.map((item, index) => (
              <li key={`${item.code}:${index}`} className="p-3 text-sm">
                <p className="font-medium">{item.code.replaceAll('_', ' ').toLowerCase()}</p>
                <p className="text-muted-foreground">{item.message}</p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Correct the issues, then validate the updated draft again.</p>
        </div>
      ))}
    </Card>
  );
}
