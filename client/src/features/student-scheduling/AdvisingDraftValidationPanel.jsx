import { useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCheck, RefreshCw, Lock, Info, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { SkeletonText } from './SchedulingContentSkeleton.jsx';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { validateDraftSchedule, markAdvisingDraftReady } from '@/api/sprint2Scheduling';

export function AdvisingDraftValidationPanel({ studentId, termId, onReady, reopened = false }) {
  const [state, setState] = useState({ loading: false, result: null, error: '' });
  async function markReady() {
    if (state.loading || !state.result?.valid) return;
    setState(current => ({ ...current, loading: true, action: 'ready', error: '' }));
    try {
      await markAdvisingDraftReady(studentId, termId);
      onReady?.();
    } catch (error) {
      setState(current => ({ ...current, loading: false, result: null, error: error?.response?.data?.error?.message ?? error?.message ?? 'Unable to mark the schedule ready. Please validate again.' }));
    }
  }
  async function validate() {
    if (state.loading) return;
    setState({ loading: true, action: 'validate', result: null, error: '' });
    try {
      const response = await validateDraftSchedule(studentId, termId);
      setState({ loading: false, result: response.data, error: '' });
      if (response.data?.valid) toast.success('Schedule validation passed.');
    } catch (error) {
      setState({ loading: false, result: null, error: error?.response?.data?.error?.message ?? error?.message ?? 'Unable to validate the draft.' });
    }
  }
  return (
    <Card className="mai-review-panel space-y-4 p-4 sm:p-5" aria-busy={state.loading}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-base font-semibold"><ClipboardCheck className="size-4" />Schedule Validation</h2>
          <p className="text-sm text-muted-foreground">Check the saved draft for missing courses, slots, conflicts, prerequisites and credit-hour issues.</p>
        </div>
        <Button type="button" variant="outline" onClick={validate} disabled={state.loading}>
          <RefreshCw className={`mr-2 size-4 ${state.loading ? 'animate-spin' : ''}`} />{state.action === 'validate' && state.loading ? 'Validating…' : state.error ? 'Retry validation' : state.result ? 'Revalidate' : 'Validate Draft'}
        </Button>
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.loading && state.action === 'validate' && <div role="status" className="mai-review-loading space-y-3"><div className="flex items-center gap-3"><LoaderCircle className="size-6 animate-spin shrink-0" /><div><p className="font-medium">Validating schedule…</p><p className="text-sm text-muted-foreground">Checking courses, slots, prerequisites, published offerings, clashes, capacity and credit hours.</p></div></div><SkeletonText lines={3} /></div>}
      {!state.loading && !state.result && !state.error && <div className="mai-review-result" role="status"><Info className="size-4 shrink-0" />{reopened ? 'Revalidation required after reopening.' : 'This draft has not been validated yet.'}</div>}
      {state.result && (state.result.valid ? (
        <p role="status" className="mai-review-result flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" />No validation issues found.</p>
      ) : (
        <div className="space-y-3" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold"><AlertCircle className="size-4 text-destructive" />Validation found {state.result.issueCount} issue{state.result.issueCount === 1 ? '' : 's'}.</p>
          <ul className="divide-y rounded-md border">
            {(state.result.issues ?? []).map((item, index) => (
              <li key={`${item.code}:${index}`} className="p-3 text-sm">
                <p className="font-medium">{item.code.replaceAll('_', ' ').toLowerCase()}</p>
                <p className="text-muted-foreground">{item.message}</p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Correct the issues, then validate the updated draft again.</p>
        </div>
      ))}
      <div className="mai-review-actions mai-review-footer">
        <span className="scheduling-next-gate" tabIndex={!state.result?.valid || state.loading ? 0 : undefined}>
          <Button type="button" onClick={markReady} disabled={!state.result?.valid || state.loading}>{state.loading && state.action === 'ready' ? 'Marking ready…' : 'Mark Ready for Student Review'}</Button>
          {(!state.result?.valid || state.loading) && <span className="scheduling-next-gate__tooltip" role="tooltip">
            <span className="scheduling-next-gate__icon"><Lock size={16} /></span>
            <span className="scheduling-next-gate__copy"><strong>Schedule not ready</strong><span>{state.loading ? 'Wait for the current operation to finish.' : state.result ? 'Resolve all validation issues and validate again.' : 'Validate the saved draft before continuing.'}</span></span>
          </span>}
        </span>
      </div>
    </Card>
  );
}
