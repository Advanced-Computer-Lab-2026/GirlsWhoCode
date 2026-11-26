import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Check, X } from 'lucide-react';
import { decisionFormSchema } from './formSchemas.js';
import { decideExtraHours } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { errorMessage, fieldClass } from './presentation.js';
export function DecisionForm({ request, onSaved, onStateChange }) {
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm({ resolver: zodResolver(decisionFormSchema), defaultValues: { decision: 'approved', responseNote: '' } });
  useEffect(() => { onStateChange?.({ dirty: isDirty, saving: isSubmitting }); }, [isDirty, isSubmitting, onStateChange]);
  const submit = async values => {
    if (controller.current) return;
    setError('');
    const operation = new AbortController(); controller.current = operation;
    try { await decideExtraHours(request.id, { ...values, expectedUpdatedAt: request.updatedAt }, { signal: operation.signal }); if (!operation.signal.aborted) onSaved(values.decision); }
    catch (failure) { if (!operation.signal.aborted) setError(errorMessage(failure)); }
    finally { if (controller.current === operation) controller.current = null; }
  };
  return <form noValidate onSubmit={event => { const decision = event.nativeEvent.submitter?.value; if (!['approved', 'rejected'].includes(decision)) { event.preventDefault(); setError('Choose Approve request or Reject request.'); return; } return handleSubmit(values => submit({ ...values, decision }))(event); }} className="eh-decision eh-coordinator-decision" aria-label="Coordinator decision" aria-busy={isSubmitting}>
    <div className="eh-decision-heading"><h2 className="eh-section-title">Coordinator decision</h2>
      <p>Review the course charges and eligibility before recording your decision. Approval rechecks eligibility and cost; hours remain inactive until settlement.</p></div>
    <div className="eh-decision-actions"><Button disabled={isSubmitting} className="eh-approve-button" type="submit" name="decision" value="approved"><Check className="size-4" aria-hidden="true" />{isSubmitting ? 'Saving decision...' : 'Approve request'}</Button><Button disabled={isSubmitting} variant="outline" className="eh-reject-button" type="submit" name="decision" value="rejected"><X className="size-4" aria-hidden="true" />Reject request</Button></div>
    <div className="eh-response-field"><label htmlFor="coordinator-response-note">Response note <span className="eh-required">(required)</span> <span className="action-dialog-required text-red-500 font-bold">*</span></label>
      <textarea id="coordinator-response-note" placeholder="Explain your decision to the Advisor and student..." aria-describedby={`response-help${errors.responseNote ? ' response-error' : ''}`} className={fieldClass} rows={4} maxLength={2000} required {...register('responseNote')} aria-invalid={Boolean(errors.responseNote)} disabled={isSubmitting} />
      {errors.responseNote && <p id="response-error" role="alert" className="flex items-center gap-1.5 text-xs text-destructive font-medium mt-1"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" /><span>{errors.responseNote.message}</span></p>}
      <div id="response-help" className="eh-field-help"><span>Visible to the Advisor and student.</span><span>Maximum 2,000 characters</span></div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error} Reload the page before trying another decision.</p>}

  </form>;
}

