import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { SkeletonRows } from '../components/shared/ApprovedSkeletons.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPaymentChoice, confirmPaymentChoice } from '../api/extraHoursPayments.js';

const labels = { PAY_NOW: 'Pay Now', PAY_LATER: 'Pay Later' };

export default function ExtraHoursPaymentChoicePage() {
  const { requestId } = useParams();
  // Remount when the URL changes so an old request can never be confirmed here.
  return <PaymentChoiceForm key={requestId} requestId={requestId} />;
}

export function PaymentChoiceForm({ requestId }) {
  const [request, setRequest] = useState(null);
  const [choice, setChoice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const controller = useRef(null);

  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort;
    getPaymentChoice(requestId, { signal: abort.signal })
      .then(data => { if (!abort.signal.aborted) setRequest(data); })
      .catch(err => {
        if (!abort.signal.aborted) setError(err.response?.data?.error?.message || 'Unable to load this request. It may be unavailable or not approved.');
      })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [requestId]);

  async function confirm(event) {
    event.preventDefault();
    if (!labels[choice] || pending.current || request?.paymentChoice || !request) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const data = await confirmPaymentChoice(requestId, choice, { signal: controller.current.signal });
      if (!controller.current.signal.aborted) setRequest(data);
    } catch (err) {
      if (!controller.current.signal.aborted) {
        setError(err.response?.data?.error?.message || 'Unable to confirm. You can retry the same choice safely.');
        if (err.response?.status === 409) {
          // A competing tab may have saved a choice or the approval may have changed.
          try {
            const current = await getPaymentChoice(requestId, { signal: controller.current.signal });
            if (!controller.current.signal.aborted) setRequest(current);
          } catch {
            if (!controller.current.signal.aborted) setRequest(null);
          }
        }
      }
    } finally {
      pending.current = false;
      if (!controller.current.signal.aborted) setSaving(false);
    }
  }

  return (
    <div className="extra-hours eh-payment-page space-y-5">
      <RequestHeader title="Extra-hours payment choice" subtitle="Choose the payment timing that suits you." back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to Extra-Hours Request" />
      <p className="text-sm text-muted-foreground">Choose when to pay. Confirming does not charge money, add an installment charge, or activate extra hours. Payment method is selected separately.</p>
      {loading && <SkeletonRows count={3} label="Loading payment choice" />}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!loading && request && <>
        <p>Approved cost: {new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(request.approvedTotalCost)}</p>
        {request.paymentChoice ? <div role="status" className="rounded-lg border p-4">
          <p>Confirmed: {labels[request.paymentChoice]}</p>
          <p>Confirmed at: {new Date(request.paymentChoiceConfirmedAt).toLocaleString()}</p>
          <p>Your payment timing is saved. No payment or installment charge has been processed.</p>
        </div> : <form onSubmit={confirm} className="space-y-4">
          <fieldset disabled={saving} className="space-y-3">
            <legend className="mb-2 font-medium">Payment timing</legend>
            {Object.entries(labels).map(([value, label]) => <label key={value} className="flex items-center gap-3 rounded-lg border p-4">
              <input type="radio" name="paymentChoice" value={value} checked={choice === value} onChange={() => setChoice(value)} required />
              <span>{label}{value === 'PAY_LATER' && ' — with your next university installment'}</span>
            </label>)}
          </fieldset>
          <p className="text-sm text-muted-foreground">Select an option, then confirm. Once confirmed, this choice cannot be changed here.</p>
          <button type="submit" disabled={!choice || saving} className={buttonVariants()}>{saving ? 'Confirming…' : 'Confirm choice'}</button>
        </form>}
        {request.paymentChoice === 'PAY_LATER' && request.paymentChoiceConfirmedAt && request.settlementStatus === 'PAYMENT_PENDING'
          && <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/deferred-payment`}>Review installment deferral</a>}
        {request.paymentChoice === 'PAY_NOW' && request.paymentChoiceConfirmedAt && request.settlementStatus === 'PAYMENT_PENDING'
          && <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/pay-now`}>Continue Pay Now</a>}
      </>}
    </div>
  );
}
