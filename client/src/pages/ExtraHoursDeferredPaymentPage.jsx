import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { ExtraHoursConfirmationDownload } from '../features/extra-hours/ExtraHoursConfirmationDownload.jsx';
import { SkeletonRows } from '../components/shared/ApprovedSkeletons.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getDeferralEligibility } from '../api/extraHoursDeferrals.js';
import DeferralConfirmationForm from '../features/extra-hours-payment/DeferralConfirmationForm.jsx';
import { canConfirmReq92, canConfirmReq92Demo } from '../features/extra-hours-payment/req92DemoMode.js';
import { deferralAvailabilityMessage } from '../features/extra-hours-payment/deferralAvailabilityMessage.js';

export default function ExtraHoursDeferredPaymentPage() {
  const { requestId } = useParams();
  return <DeferredPaymentReview key={requestId} requestId={requestId} />;
}

export function DeferredPaymentReview({ requestId, embedded = false, onRecorded }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    getDeferralEligibility(requestId, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ requestId, attempt, data, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ requestId, attempt, data: null,
        error: 'We couldn\'t load installment details. Please try again.' });
    });
    return () => controller.abort();
  }, [requestId, attempt]);
  const loading = result?.requestId !== requestId || result?.attempt !== attempt;
  const data = !loading && !result.error ? result.data : null;
  const executionEnabled = canConfirmReq92(data) || canConfirmReq92Demo(import.meta.env, data);
  const amount = Number.isSafeInteger(data?.approvedAmountPiasters)
    ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(data.approvedAmountPiasters / 100) : null;
  const blocked = !executionEnabled && !data?.postingVerified;
  return <section className="extra-hours eh-payment-page eh-deferral-simple space-y-4">
    {!embedded && <RequestHeader title="Pay with next installment" subtitle="Review your approved amount." back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to request details" />}
    {loading ? <SkeletonRows count={2} label="Loading installment details" />
      : result.error ? <p role="alert">{result.error}</p>
        : data?.postingVerified ? <div className="space-y-3" role="status">
          <h2 className="text-lg font-semibold">Added to your next installment</h2>
          <p>{amount} is due with your next university installment.</p>
          <ExtraHoursConfirmationDownload requestId={requestId} />
        </div>
          : data?.paymentChoice !== 'PAY_LATER' || data?.settlementStatus !== 'PAYMENT_PENDING'
            ? <p role="status">This request is not awaiting installment confirmation.</p>
            : <>
              <div className="eh-deferral-summary">
                <span>Amount to add to next installment</span><strong>{amount || 'Unavailable'}</strong>
                {data?.installmentAvailable && data?.installmentDueDate && <p>Due {data.installmentDueDate}</p>}
              </div>
              {blocked ? <div role="status" className="eh-deferral-notice">
                <strong>Pay Later isn't available yet</strong>
                <p>{deferralAvailabilityMessage(data)}</p>
              </div> : <>
                <p className="text-sm text-muted-foreground">The amount will remain due with your next installment. Your approved hours become active after confirmation.</p>
                <DeferralConfirmationForm key={`${requestId}:${attempt}`} requestId={requestId} executionEnabled
                  onRecorded={record => { setAttempt(value => value + 1); onRecorded?.(record); }} />
              </>}
            </>}
    {!loading && !data?.postingVerified && <button className={`${buttonVariants({ variant: 'ghost' })} eh-deferral-refresh`} type="button" onClick={() => setAttempt(value => value + 1)}>Refresh installment status</button>}
  </section>;
}
