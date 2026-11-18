import { usePendingWorkReturn } from '../student-management/usePendingWorkReturn.js';
import { ExtraHoursHistory } from './ExtraHoursHistory.jsx';
import { ExtraHoursWithdrawal } from './ExtraHoursWithdrawal.jsx';
import { StudentExtraHoursDetails } from './StudentExtraHoursDetails.jsx';
import { PaymentStatus } from './PaymentStatus.jsx';
import { CoordinatorResponse, DecisionConfirmation } from './DecisionFeedback.jsx';
import { EligibilitySnapshot } from './EligibilitySnapshot.jsx';
import { RequestHeader, RequestBadge } from './ExtraHoursUI.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { decisionFormSchema } from './formSchemas.js';
import { getExtraHours, decideExtraHours } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { ExtraHoursItems } from './ExtraHoursItems.jsx';
import { displayStatus, cairoDate, errorMessage, fieldClass, money } from './presentation.js';

function DecisionForm({ request, onSaved }) {
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(decisionFormSchema), defaultValues: { decision: 'approved', responseNote: '' } });
  const submit = async values => {
    if (controller.current) return;
    setError('');
    const operation = new AbortController(); controller.current = operation;
    try { await decideExtraHours(request.id, { ...values, expectedUpdatedAt: request.updatedAt }, { signal: operation.signal }); if (!operation.signal.aborted) onSaved(values.decision); }
    catch (failure) { if (!operation.signal.aborted) setError(errorMessage(failure)); }
    finally { if (controller.current === operation) controller.current = null; }
  };
  return <form onSubmit={event => { const decision = event.nativeEvent.submitter?.value; if (!['approved', 'rejected'].includes(decision)) { event.preventDefault(); setError('Choose Approve request or Reject request.'); return; } return handleSubmit(values => submit({ ...values, decision }))(event); }} className="eh-decision eh-coordinator-decision" aria-label="Coordinator decision" aria-busy={isSubmitting}>
    <div className="eh-decision-heading"><h2 className="eh-section-title">Coordinator decision</h2>
      <p>Review the eligibility checks and itemized costs above before approving or rejecting this request. Approval rechecks eligibility and cost; hours remain inactive until settlement.</p></div>
    <div className="eh-response-field"><label htmlFor="coordinator-response-note">Response note <span className="eh-required">(required)</span></label>
      <textarea id="coordinator-response-note" placeholder="Explain your decision to the Advisor and student..." aria-describedby={`response-help${errors.responseNote ? ' response-error' : ''}`} className={fieldClass} rows={4} maxLength={2000} required {...register('responseNote')} aria-invalid={Boolean(errors.responseNote)} disabled={isSubmitting} />
      <div id="response-help" className="eh-field-help"><span>Visible to the Advisor and student.</span><span>Maximum 2,000 characters</span></div>
      {errors.responseNote && <p id="response-error" role="alert" className="text-sm text-destructive">{errors.responseNote.message}</p>}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error} Reload the request before trying another decision.</p>}
    <div className="eh-decision-actions"><Button disabled={isSubmitting} type="submit" name="decision" value="approved">{isSubmitting ? 'Saving decision…' : 'Approve request'}</Button><Button disabled={isSubmitting} variant="outline" className="eh-reject-button" type="submit" name="decision" value="rejected">Reject request</Button></div>
  </form>;
}

export function ExtraHoursDetails({ role }) {
  const { requestId } = useParams();
  const pendingOrigin = usePendingWorkReturn();
  const pendingReturn = role === 'coordinator' ? pendingOrigin : null;
  const loader = useCallback(signal => getExtraHours(requestId, { signal }), [requestId]);
  const resource = useExtraHoursResource(loader);
  const [saved, setSaved] = useState(null);
  const request = resource.data?.data;
  const canDecide = role === 'coordinator' && request?.coordinatorDecision === 'pending' && request?.requestStatus === 'submitted' && request?.settlementStatus === 'not_started';
  if (role === 'student') return <StudentExtraHoursDetails resource={resource} />;
  return <section className="extra-hours eh-request-details space-y-4">
    <RequestHeader title="Extra-hours request" subtitle="Review the student, course charges and Coordinator response." backButton back={pendingReturn ?? `/${role}/extra-hours`} backLabel={pendingReturn ? 'Back to Pending Work' : undefined} action={<Button variant="outline" disabled={resource.loading} onClick={resource.retry}>{resource.loading ? 'Loading…' : 'Refresh request'}</Button>} />
    {saved && saved.requestId === requestId && <DecisionConfirmation decision={saved.decision} />}
    {resource.loading ? <p role="status">Loading request…</p> : resource.error ? <p role="alert" className="text-destructive">{resource.error}</p> : <>
      <dl className="eh-metadata">
        {[
          ['Student', `${request.studentName ?? 'Student'} · ${request.studentNumber ?? 'Unavailable'}`], ['Requesting Advisor', request.requestingAdvisor.name ?? 'Unavailable'], ['Term', request.termLabel ?? 'Unavailable'],
          ['Submitted', cairoDate(request.submittedAt)], ['Request status', <RequestBadge key="requestStatus" value={request.requestStatus} />], ['Coordinator decision', <RequestBadge key="coordinatorDecision" value={request.coordinatorDecision} />], ['Settlement status', <RequestBadge key="settlementStatus" value={request.settlementStatus} />],
          ['Settlement option', displayStatus(request.settlementOption)], ['Requested hours', request.requestedHours], ['Approved total', money(request.approvedAmountPiasters)],
        ].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
      </dl>
      <h2 className="eh-section-title">Course charges</h2><ExtraHoursItems courses={request.requestedCourses} total={request.totalAmountPiasters} />
      {role !== 'student' && <EligibilitySnapshot eligibility={request.eligibility} pending={request.coordinatorDecision === 'pending' && request.requestStatus === 'submitted'} />}
      {canDecide && <DecisionForm key={request.updatedAt} request={request} onSaved={decision => { setSaved({ requestId, decision }); resource.retry(); }} />}
      {(request.responseNote || ['approved', 'rejected'].includes(request.coordinatorDecision)) && <CoordinatorResponse request={request} />}
      <PaymentStatus request={request} />
      <ExtraHoursHistory request={request} />
      {role === 'advisor' && <ExtraHoursWithdrawal key={request.updatedAt} request={request} onSaved={resource.retry} />}
    </>}
  </section>;
}
