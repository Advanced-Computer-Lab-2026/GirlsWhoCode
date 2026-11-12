import { useEffect, useRef, useState } from 'react';
import { withdrawExtraHours } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { errorMessage } from './presentation.js';

const canWithdrawExtraHours = request => request.requestStatus === 'submitted'
  && request.coordinatorDecision === 'pending' && request.settlementStatus === 'not_started'
  && request.paymentChoice == null && request.settlementOption == null && !request.paymentReviewRequired;

export function ExtraHoursWithdrawal({ request, onSaved }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef(null);
  useEffect(() => () => operation.current?.abort(), []);
  async function withdraw() {
    if (operation.current) return;
    const controller = new AbortController(); operation.current = controller;
    setPending(true); setError('');
    try {
      await withdrawExtraHours(request.id, { expectedUpdatedAt: request.updatedAt }, { signal: controller.signal });
      if (!controller.signal.aborted) onSaved();
    } catch (failure) {
      if (!controller.signal.aborted) setError(`${errorMessage(failure)} Refresh the request before trying again.`);
    } finally {
      if (operation.current === controller) { operation.current = null; if (!controller.signal.aborted) setPending(false); }
    }
  }
  if (!canWithdrawExtraHours(request)) return null;
  return <section className="eh-decision space-y-4" aria-busy={pending}>
    <h2 className="eh-section-title">Withdraw request</h2>
    <p>Withdrawal releases the reserved hours and preserves the request history. This is available only before a Coordinator decision.</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {confirming ? <><p>Withdraw this extra-hours request?</p><div className="flex gap-2"><Button disabled={pending} onClick={withdraw}>{pending ? 'Withdrawing…' : 'Confirm withdrawal'}</Button><Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>Keep request</Button></div></> : <Button variant="outline" onClick={() => setConfirming(true)}>Withdraw request</Button>}
  </section>;
}
