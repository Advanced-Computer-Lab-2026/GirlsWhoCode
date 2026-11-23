import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { ExtraHoursPaymentSkeleton } from '../features/extra-hours/ExtraHoursPaymentSkeleton.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowRight, Check, LoaderCircle } from 'lucide-react';
import { getPaymentChoice, confirmPaymentChoice } from '../api/extraHoursPayments.js';

const labels = { PAY_NOW: 'Pay Now', PAY_LATER: 'Pay Later' };

export default function ExtraHoursPaymentChoicePage() {
  const { requestId } = useParams();
  // Remount when the URL changes so an old request can never be confirmed here.
  return <PaymentChoiceForm key={requestId} requestId={requestId} />;
}

export function PaymentChoiceForm({ requestId, embedded = false, onConfirmed }) {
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
      if (!controller.current.signal.aborted) { setRequest(data); onConfirmed?.(data); }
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

  const amount = request && Number.isFinite(Number(request.approvedTotalCost))
    ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(Number(request.approvedTotalCost))
    : 'Amount unavailable';

  return (
    <div className="extra-hours eh-payment-page eh-timing-choice">
      {!embedded && <RequestHeader title="Extra-hours payment choice" subtitle="Choose the payment timing that suits you." back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to Extra-Hours Request" />}
      {loading && <ExtraHoursPaymentSkeleton variant="timing" />}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!loading && request && <>
        <section className="eh-timing-summary" aria-label="Approved payment amount">
          <span className="eh-timing-summary-label">Total approved</span>
          <strong className="eh-timing-summary-amount">{amount}</strong>
        </section>
        {request.paymentChoice ? <div role="status" className="eh-timing-confirmed">
          <Check size={19} aria-hidden="true" />
          <div><strong>{labels[request.paymentChoice]} confirmed</strong><p>Your payment timing has been saved.</p></div>
        </div> : <form onSubmit={confirm} className="eh-timing-form">
          <fieldset disabled={saving} className="eh-timing-options">
            <legend className="eh-timing-legend">Choose when to pay</legend>
            <label className={`eh-timing-option ${choice === 'PAY_NOW' ? 'is-selected' : ''}`}>
              <input type="radio" name="paymentChoice" value="PAY_NOW" checked={choice === 'PAY_NOW'} onChange={() => setChoice('PAY_NOW')} required />
              <span className="eh-timing-option-copy"><strong>Pay now</strong><small>Wallet or secure online payment</small></span>
              <span className="eh-timing-radio-visual" aria-hidden="true">{choice === 'PAY_NOW' && <Check size={13} />}</span>
            </label>
            <label className={`eh-timing-option ${choice === 'PAY_LATER' ? 'is-selected' : ''}`}>
              <input type="radio" name="paymentChoice" value="PAY_LATER" checked={choice === 'PAY_LATER'} onChange={() => setChoice('PAY_LATER')} required />
              <span className="eh-timing-option-copy"><strong>Pay with next installment</strong><small>Add to your upcoming university installment</small></span>
              <span className="eh-timing-radio-visual" aria-hidden="true">{choice === 'PAY_LATER' && <Check size={13} />}</span>
            </label>
          </fieldset>
          <button type="submit" disabled={!choice || saving} className={`${buttonVariants()} eh-timing-submit`}>
            {saving ? 'Saving your choice…' : <>Continue <ArrowRight size={17} aria-hidden="true" /></>}
          </button>
        </form>}
        {!embedded && request.paymentChoice === 'PAY_LATER' && request.paymentChoiceConfirmedAt && request.settlementStatus === 'PAYMENT_PENDING'
          && <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/deferred-payment`}>Review installment deferral</a>}
        {!embedded && request.paymentChoice === 'PAY_NOW' && request.paymentChoiceConfirmedAt && request.settlementStatus === 'PAYMENT_PENDING'
          && <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/pay-now`}>Continue Pay Now</a>}
      </>}
    </div>
  );
}
