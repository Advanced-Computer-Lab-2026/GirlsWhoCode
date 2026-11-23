import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { SkeletonRows } from '../components/shared/ApprovedSkeletons.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getDeferralEligibility } from '../api/extraHoursDeferrals.js';
import DeferredPaymentPanel from '../features/extra-hours-payment/DeferredPaymentPanel.jsx';
import DeferralConfirmationForm from '../features/extra-hours-payment/DeferralConfirmationForm.jsx';
import { canConfirmReq92, canConfirmReq92Demo } from '../features/extra-hours-payment/req92DemoMode.js';

export default function ExtraHoursDeferredPaymentPage() {
  const { requestId } = useParams();
  return <DeferredPaymentReview key={requestId} requestId={requestId} />;
}

const statusMessages = {
  PAYMENT_PENDING: 'Deferral is not recorded. Approved extra hours remain inactive.',
  DEFERRED_TO_NEXT_INSTALLMENT: 'The request is recorded as deferred. Billing posting cannot be verified because the installment integration is unavailable.',
  FAILED: 'Settlement failed. No active authorization is established by this outcome.',
  CANCELLED: 'Settlement was cancelled. No active authorization is established by this outcome.',
  REFUNDED: 'The prior settlement was reversed. This request does not authorize extra hours.',
  PAID: 'The request is recorded as paid; it cannot also be deferred.',
};

export function DeferredPaymentReview({ requestId }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    getDeferralEligibility(requestId, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ requestId, attempt, data, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ requestId, attempt, data: null,
        error: error.response?.data?.error?.message || 'Unable to load deferral information. Refresh to try again.' });
    });
    return () => controller.abort();
  }, [requestId, attempt]);
  const loading = result?.requestId !== requestId || result?.attempt !== attempt;
  const data = !loading && !result.error ? result.data : null;
  const executionEnabled = canConfirmReq92(data) || canConfirmReq92Demo(import.meta.env, data);
  const fictionalDemo = data?.confirmationEnabled === true || (import.meta.env.DEV && import.meta.env.MODE === 'req92-demo' && data?.demoExecutionEnabled === true);
  return <section className="extra-hours eh-payment-page space-y-4">
    <RequestHeader title="Review deferred extra-hours payment" subtitle="Review the amount due with your next installment." back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to Extra-Hours Request" />
    {data?.postingVerified && <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/confirmation`}>View or download deferred confirmation</a>}
    {fictionalDemo && <p role="note">Fictional university demo. All installment amounts and charges are demonstration data.</p>}
    <a className={buttonVariants({ variant: 'outline' })} href={`/student/extra-hours/${encodeURIComponent(requestId)}/payment-choice`}>Review payment timing</a>
    {loading ? <SkeletonRows count={3} label="Loading deferral information" />
      : result.error ? <p role="alert">{result.error}</p>
        : <>
          <p>Confirmed payment timing: {data?.paymentChoice === 'PAY_LATER' ? 'Pay Later' : data?.paymentChoice === 'PAY_NOW' ? 'Pay Now' : 'Not confirmed'}</p>
          <p role="status">{data?.postingVerified ? 'Deferral recorded. The approved amount remains outstanding with the installment shown below.' : statusMessages[data?.settlementStatus] || 'This request is not available for deferral.'}</p>
          {data?.postingVerified && <dl>
            <dt>Installment</dt><dd>{data.installmentReference}</dd>
            <dt>Due date</dt><dd>{data.installmentDueDate}</dd>
            <dt>Outstanding deferred amount</dt><dd>{new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(data.deferredCharge.amountPiasters / 100)}</dd>
            <dt>Charge reference</dt><dd>{data.deferredCharge.reference}</dd>
          </dl>}
          {['BLOCKED', 'READY'].includes(data?.status) && data.paymentChoice === 'PAY_LATER' ? <>
            <DeferredPaymentPanel showAction={false} eligibility={data} installmentReference={data.installmentReference} installmentDueDate={data.installmentDueDate} />
            <DeferralConfirmationForm key={`${requestId}:${attempt}`} requestId={requestId} executionEnabled={executionEnabled}
              onRecorded={() => setAttempt(value => value + 1)} />
          </> : <p>This request cannot be submitted for a new deferral.</p>}
        </>}
    <button className={buttonVariants({ variant: 'outline' })} type="button" disabled={loading} onClick={() => setAttempt(value => value + 1)}>Refresh deferral information</button>
  </section>;
}
