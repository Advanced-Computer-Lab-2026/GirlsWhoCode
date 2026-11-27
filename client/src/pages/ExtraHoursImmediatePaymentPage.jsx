import { useEffect, useRef, useState } from 'react';
import { Check, ArrowRight, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import { ExtraHoursPaymentSkeleton } from '../features/extra-hours/ExtraHoursPaymentSkeleton.jsx';
import { ExtraHoursConfirmationDownload } from '../features/extra-hours/ExtraHoursConfirmationDownload.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { stripeResumeDecision } from '../features/extra-hours-payment/stripeResumeDecision.js';
import { getImmediatePayment, payExtraHoursWallet, startExtraHoursGateway, retryExtraHoursGateway, reconcileExtraHoursGateway } from '../api/extraHoursImmediatePayments.js';

const money = value => Number.isSafeInteger(value) && value >= 0 ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(value / 100) : 'Unavailable';
export default function ExtraHoursImmediatePaymentPage() {
  const { requestId } = useParams();
  return <ImmediatePaymentReview key={requestId} requestId={requestId} />;
}
export function ImmediatePaymentReview({ requestId, embedded = false, loadingVariant = 'method', onUpdated }) {
  const [attempt, setAttempt] = useState(0), [result, setResult] = useState(null), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [method, setMethod] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState(false);
  // A wallet submission is not safe to offer again while its result is being refreshed.
  const [walletSubmitted, setWalletSubmitted] = useState(false);
  const pending = useRef(null);
  const verifiedNotified = useRef(false);
  const updatedRef = useRef(onUpdated);
  updatedRef.current = onUpdated;
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const operation = new AbortController();
    getImmediatePayment(requestId, { signal: operation.signal }).then(data => {
      if (!operation.signal.aborted) setResult({ attempt, data });
    }).catch(failure => { if (!operation.signal.aborted) setResult(previous => ({ attempt, data: previous?.data, code: failure.response?.data?.error?.code, error: failure.response?.data?.error?.message || 'Unable to load payment details. Please refresh.' })); });
    return () => operation.abort();
  }, [requestId, attempt]);
  // Rechecking the payment must not remove the mounted checkout or receipt UI.
  const refreshing = result?.attempt !== attempt;
  const loading = !result?.data && refreshing;
  const data = !result?.error ? result?.data : null;
  // Mochi celebrates only when the server's own state moves from unpaid to verified
  // while this page is open — never for an unconfirmed payment.
  const seenUnverified = useRef(false);
  const paymentVerified = data?.paymentVerified;
  useEffect(() => {
    if (paymentVerified === false) seenUnverified.current = true;
    else if (paymentVerified === true && seenUnverified.current) {
      seenUnverified.current = false;
      window.dispatchEvent(new Event('mochi:celebrate'));
    }
  }, [paymentVerified]);
  // The student may return from Stripe in this tab or focus a different tab.
  // Reconcile the existing attempt; never create a replacement checkout automatically.
  const gatewayAttemptId = result?.data?.attempt?.attemptId;
  const gatewayVerified = result?.data?.paymentVerified === true;
  const gatewayNeedsReview = result?.data?.attempt?.reconciliationRequired === true;
  const gatewayPending = result?.data?.attempt?.status === 'PENDING';
  const gatewayExpired = result?.data?.attempt?.status === 'EXPIRED';
  // Update the table and advance the drawer only after the server verifies payment.
  useEffect(() => {
    if (gatewayVerified && !verifiedNotified.current) {
      verifiedNotified.current = true;
      updatedRef.current?.({ settlementStatus: 'PAID' });
    }
  }, [gatewayVerified]);
  // One bounded, non-blocking reconciliation on mount/return. Repeated polling
  // previously saturated the UI with Stripe inquiries and disabled the actions.
  useEffect(() => {
    if (!gatewayAttemptId || gatewayVerified || gatewayNeedsReview || !gatewayPending
        || typeof window === 'undefined' || typeof document === 'undefined') return;
    let active = true;
    let inFlight = false;
    let lastChecked = 0;
    const check = async () => {
      if (!active || document.visibilityState === 'hidden' || pending.current || inFlight) return;
      if (Date.now() - lastChecked < 12000) return;
      lastChecked = Date.now();
      inFlight = true;
      setVerifying(true);
      setVerificationError(false);
      try {
        await reconcileExtraHoursGateway(requestId);
        if (active) setAttempt(value => value + 1);
      } catch {
        // The outcome is unknown, not unpaid; keep the previous attempt protected.
        if (active) setVerificationError(true);
      } finally {
        inFlight = false;
        if (active) setVerifying(false);
      }
    };
    void check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [requestId, gatewayAttemptId, gatewayVerified, gatewayNeedsReview, gatewayPending]);
  const enough = data && Number.isSafeInteger(data.walletBalancePiasters) && data.walletBalancePiasters >= data.amountPiasters;
  function openVerifiedCheckout(url) {
    // The backend limits checkout URLs to Stripe; enforce the same allowlist at navigation.
    try {
      const target = new URL(url);
      if (target.protocol !== 'https:' || target.hostname !== 'checkout.stripe.com'
          || target.username || target.password || target.port) throw new Error('Unsafe checkout URL');
      window.location.assign(target.href);
    } catch {
      setError('The checkout link is unavailable. Your payment has not been retried.');
    }
  }
  async function act(kind) {
    if (pending.current || refreshing || busy || verifying || !data || data.paymentVerified) return;
    if ((data.paymentReviewRequired || data.attempt?.reconciliationRequired) && kind !== 'reconcile') return;
    if (kind === 'retry' && !data.attempt?.canRetry) return;
    if (kind === 'continue' && stripeResumeDecision(data) !== 'checkout') return;
    if (walletSubmitted && kind !== 'reconcile') return;
    if (kind === 'wallet' && (walletSubmitted || data?.paymentVerified || !data?.walletEnabled || !enough)) return;
    if (kind === 'gateway' && !data?.gatewayEnabled && !(data?.attempt?.canRetry && data?.walletEnabled)) return;
    const operation = new AbortController(); pending.current = operation; setBusy(true); setError('');
    if (kind === 'reconcile' || kind === 'continue') setVerificationError(false);
    try {
      if (kind === 'wallet') {
        // Keep the submit action locked across the POST and any stale GET responses.
        setWalletSubmitted(true);
        await payExtraHoursWallet(requestId, { signal: operation.signal });
      } else if (kind === 'gateway') {
        if (data?.attempt && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(data.attempt.status)) {
          const renewed = await retryExtraHoursGateway(requestId, { signal: operation.signal });
          const current = await getImmediatePayment(requestId, { signal: operation.signal });
          setResult({ attempt, data: current });
          if (stripeResumeDecision(current) === 'checkout' && current.attempt?.attemptId === renewed?.attemptId) {
            openVerifiedCheckout(current.attempt.checkoutUrl);
          } else if (stripeResumeDecision(current) !== 'receipt') {
            setError('No new unpaid checkout could be verified.');
          }
          return;
        }
        await startExtraHoursGateway(requestId, { signal: operation.signal });
        // Redirect straight to Checkout, instead of requiring another click.
        const current = await getImmediatePayment(requestId, { signal: operation.signal });
        if (stripeResumeDecision(current) === 'receipt') {
          setResult({ attempt, data: current });
        } else if (stripeResumeDecision(current) === 'checkout') {
          openVerifiedCheckout(current.attempt.checkoutUrl);
        } else {
          setError('Checkout could not be opened. Check the saved payment attempt before trying again.');
        }
      } else if (kind === 'retry') {
        // Never rely on the old checkout URL. The backend verifies/terminates
        // the previous unpaid Stripe session before it issues a new attempt.
        const renewed = await retryExtraHoursGateway(requestId, { signal: operation.signal });
        const current = await getImmediatePayment(requestId, { signal: operation.signal });
        setResult({ attempt, data: current });
        if (stripeResumeDecision(current) === 'receipt') {
          // Backend verification drives the existing receipt transition.
        } else if (stripeResumeDecision(current) === 'checkout'
          && current.attempt?.attemptId === renewed?.attemptId) {
          openVerifiedCheckout(current.attempt.checkoutUrl);
        } else {
          setError('No new unpaid checkout could be verified. Review payment status before trying again.');
        }
      } else if (kind === 'continue') {
        // A stored Stripe URL can already be consumed or expired. Never open it
        // before querying Stripe through the trusted backend reconciliation.
        await reconcileExtraHoursGateway(requestId, { signal: operation.signal });
        const current = await getImmediatePayment(requestId, { signal: operation.signal });
        setResult({ attempt, data: current });
        if (stripeResumeDecision(current) === 'checkout') {
          openVerifiedCheckout(current.attempt.checkoutUrl);
        } else if (stripeResumeDecision(current) !== 'receipt') {
          if (current.attempt?.status === 'EXPIRED' || current.attempt?.status === 'CANCELLED') {
            setError('This checkout has ended. Use Retry payment after the previous attempt is verified unpaid.');
          } else if (current.attempt?.reconciliationRequired) {
            setError('The payment needs reconciliation before another checkout can be offered. No second charge was created.');
          }
        }
      } else {
        await reconcileExtraHoursGateway(requestId, { signal: operation.signal });
      }
    } catch (failure) {
      if (!operation.signal.aborted) setError(kind === 'wallet'
        ? 'We could not confirm your wallet payment. Reopen this request to verify its status before attempting another charge.'
        : failure.response?.data?.error?.message || 'Payment verification could not finish. No new charge was started.');
    } finally {
      if (!operation.signal.aborted) { setBusy(false); setAttempt(value => value + 1); }
      pending.current = null;
    }
  }
  if (!loading && result?.code === 'PAYMENT_DISABLED') return <section className="extra-hours space-y-4">
    {!embedded && <RequestHeader title="Pay approved extra hours now" subtitle="Review payment for your approved extra-hours request."
      back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to request details" />}
    <div role="status" className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-foreground">Payment currently unavailable</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Payment cannot be completed right now. No money has been deducted by opening this page.</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">You can return to your request to review its details and payment status.</p>
      {result.data && <dl className="eh-metadata mt-4">
        <div><dt>Approved amount</dt><dd>{money(result.data.amountPiasters)}</dd></div>
        <div><dt>Payment timing</dt><dd>Pay Now</dd></div>
        <div><dt>Request information</dt><dd>Previously loaded details; return to your request for the latest status.</dd></div>
      </dl>}
      <Link to={`/student/extra-hours/${requestId}`} className={`${buttonVariants({ variant: 'default' })} mt-4 max-w-full h-auto min-h-8 whitespace-normal py-2 text-center`}>Return to request details</Link>
    </div>
  </section>;
  return <section className="extra-hours eh-payment-page eh-immediate-payment">
    {!embedded && <RequestHeader title="Pay approved extra hours now" subtitle="Review your approved amount and choose a payment method." back={`/student/extra-hours/${requestId}`} backButton backLabel="Back to request details" />}
    {loading ? <ExtraHoursPaymentSkeleton variant={loadingVariant} /> : result?.error ? <p role="alert" className="eh-immediate-error">{result.error}</p> : data && <>
      {!data.paymentVerified && <div className="eh-immediate-summary" aria-label="Payment summary">
        <div><span>Total approved</span><strong>{money(data.amountPiasters)}</strong></div>
        {!data.attempt && <div className="eh-immediate-wallet-available"><span>Available in wallet</span><strong>{money(data.walletBalancePiasters)}</strong></div>}
      </div>}
      {data.paymentVerified ? <section className="eh-receipt" role="status" aria-label="Payment receipt">
        <div className="eh-receipt-status"><span className="eh-receipt-status-icon"><Check size={19} strokeWidth={2.5} aria-hidden="true" /></span><div><span className="eh-receipt-eyebrow">PAYMENT CONFIRMED</span><h2>You're all set.</h2><p>Your approved extra hours are now active.</p></div></div>
        <div className="eh-receipt-document">
          <span className="eh-receipt-eyebrow">TOTAL PAID</span>
          <strong className="eh-receipt-amount">{money(data.amountPiasters)}</strong>
          <dl className="eh-receipt-facts">
            <div><dt>Method</dt><dd>{data.payment?.paymentMethod === 'WALLET' ? 'Wallet' : 'Online payment'}</dd></div>
            <div><dt>Paid on</dt><dd>{data.payment?.verifiedAt ? new Date(data.payment.verifiedAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Verified'}</dd></div>
          </dl>
        </div>
        <div className="eh-receipt-download"><ExtraHoursConfirmationDownload requestId={requestId} paid /></div>
      </section> : data.paymentReviewRequired || data.attempt?.reconciliationRequired ? <div className="eh-immediate-outcome" role="alert">
        <h2>Payment needs review</h2>
        <p>The payment outcome cannot be verified yet. Please don't start another payment.</p>
        <button className={buttonVariants({ variant: 'outline' })} type="button" disabled={busy || verifying || refreshing} onClick={() => act('reconcile')}>Check status again</button>
      </div> : data.attempt && data.walletEnabled && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(data.attempt.status) ? <fieldset className="eh-immediate-method" disabled={busy || walletSubmitted || refreshing || verifying}>
        <legend>Choose how to pay this time</legend>
        <p className="eh-immediate-hint">Your previous Stripe checkout ended without a verified payment. Choose a new method.</p>
        <label className={method === 'WALLET' ? 'is-selected' : ''}><input type="radio" name="method" value="WALLET" checked={method === 'WALLET'} onChange={() => setMethod('WALLET')} /><span><strong>Wallet</strong><small>Use your available balance</small></span><span className="eh-method-radio-visual" aria-hidden="true">{method === 'WALLET' && <Check size={13} />}</span></label>
        <label className={method === 'PAYMENT_GATEWAY' ? 'is-selected' : ''}><input type="radio" name="method" value="PAYMENT_GATEWAY" checked={method === 'PAYMENT_GATEWAY'} onChange={() => setMethod('PAYMENT_GATEWAY')} /><span><strong>Stripe</strong><small>Start a new secure test checkout</small></span><span className="eh-method-radio-visual" aria-hidden="true">{method === 'PAYMENT_GATEWAY' && <Check size={13} />}</span></label>
        <button className={`${buttonVariants()} w-full`} type="button" disabled={!method || busy || walletSubmitted || refreshing || verifying || (method === 'WALLET' ? !data.walletEnabled || !enough : !data.attempt.canRetry)} onClick={() => { if (method) return act(method === 'WALLET' ? 'wallet' : 'gateway'); }}>{busy ? 'Checking payment…' : !method ? 'Choose a payment method' : method === 'WALLET' ? 'Pay with wallet' : 'Start fresh Stripe checkout'}</button>
      </fieldset>  : data.attempt ? <div className="eh-immediate-outcome" aria-live="polite" aria-busy={verifying || busy}>
        <div className="eh-immediate-heading">
          <div><h2>{gatewayExpired ? 'Checkout expired' : gatewayPending ? 'Previous checkout' : ['FAILED', 'CANCELLED'].includes(data.attempt.status) ? 'Payment not completed' : 'Checking payment outcome'}</h2>
          <p>{gatewayPending ? 'We must confirm whether your previous Stripe checkout was paid before starting another one.' : data.attempt.canRetry ? 'You can safely start a new checkout after the old one is verified unpaid.' : 'No new payment has been started.'}</p></div>
        </div>
        {(verifying || busy) ? <div className="eh-verification-feedback" role="status">
          <LoaderCircle size={22} className="eh-verification-spinner" aria-hidden="true" />
          <div><strong>{busy ? 'Processing your request…' : 'Verifying your previous checkout…'}</strong><p>Checking the payment outcome securely. Do not start another payment while this is in progress.</p></div>
        </div> : verificationError ? <div className="eh-verification-feedback is-error" role="alert">
          <div><strong>Payment status could not be verified</strong><p>We could not complete the status check. The outcome is unknown; please check again before trying another payment method.</p></div>
        </div> : gatewayPending ? <div className="eh-verification-feedback" role="status">
          <div><strong>Checkout status not yet confirmed</strong><p>Resume your previous checkout or check its status. Another charge must not start until the previous attempt is confirmed unpaid.</p></div>
        </div> : null}
        <div className="eh-immediate-actions">
          {data.attempt.canRetry && !verificationError ? <button className={buttonVariants()} type="button" disabled={busy || verifying || refreshing} onClick={() => act('retry')}>{busy ? <><LoaderCircle size={17} className="eh-verification-spinner" aria-hidden="true" /> Preparing checkout…</> : gatewayPending ? 'Close previous checkout and retry' : 'Try payment again'}</button>
            : gatewayPending && data.attempt.checkoutUrl && !verificationError ? <button className={buttonVariants()} type="button" disabled={busy || verifying || refreshing} onClick={() => act('continue')}>{busy ? <><LoaderCircle size={17} className="eh-verification-spinner" aria-hidden="true" /> Checking payment…</> : 'Continue existing checkout'}</button>
              : null}
          {(verificationError || (!data.attempt.canRetry && !(gatewayPending && data.attempt.checkoutUrl))) && <button className={buttonVariants({ variant: 'outline' })} type="button" disabled={busy || verifying || refreshing} onClick={() => act('reconcile')}>{busy || verifying ? 'Checking…' : 'Check payment status again'}</button>}
          {gatewayPending && !verificationError && !busy && !verifying && !refreshing && <button type="button" className="eh-verification-refresh" onClick={() => act('reconcile')}>Recheck payment status</button>}
        </div>
        {gatewayPending && <p className="eh-verification-safety">Retry first requires the server to confirm the old checkout is unpaid and close it safely.</p>}
      </div> : data.paymentChoice !== 'PAY_NOW' && !data.walletEnabled && !data.gatewayEnabled ? <div className="eh-immediate-outcome" role="status">
        {/* The server only accepts payment after a confirmed Pay Now choice. */}
        <h2>Choose Pay now first</h2>
        <p>Select when you want to pay before choosing a payment method. Nothing has been charged.</p>
        <div className="eh-immediate-actions">
          <Link to={`/student/extra-hours/${requestId}/payment-choice`} className={buttonVariants()}>Choose payment timing</Link>
        </div>
      </div> : <fieldset className="eh-immediate-method" disabled={busy || walletSubmitted || refreshing || verifying}>
        <legend>Payment method</legend>
        <label className={method === 'WALLET' ? 'is-selected' : ''}><input type="radio" name="method" value="WALLET" checked={method === 'WALLET'} onChange={() => setMethod('WALLET')} /><span><strong>Wallet</strong><small>Use your available balance</small></span><span className="eh-method-radio-visual" aria-hidden="true">{method === 'WALLET' && <Check size={13} />}</span></label>
        <label className={method === 'PAYMENT_GATEWAY' ? 'is-selected' : ''}><input type="radio" name="method" value="PAYMENT_GATEWAY" checked={method === 'PAYMENT_GATEWAY'} onChange={() => setMethod('PAYMENT_GATEWAY')} /><span><strong>Card payment</strong><small>Secure checkout with Stripe (test mode)</small></span><span className="eh-method-radio-visual" aria-hidden="true">{method === 'PAYMENT_GATEWAY' && <Check size={13} />}</span></label>
        {method === 'WALLET' && !enough && <p className="eh-immediate-hint">You need {money(Math.max(0, data.amountPiasters - (data.walletBalancePiasters ?? 0)))} more in your wallet.</p>}
        {method === 'PAYMENT_GATEWAY' && !data.gatewayConfigured && <p className="eh-immediate-hint">Online checkout is currently unavailable.</p>}
        <button className={`${buttonVariants()} w-full`} type="button" disabled={busy || walletSubmitted || refreshing || verifying || !method || (method === 'WALLET' ? !data.walletEnabled || !enough : !data.gatewayEnabled)} onClick={() => { if (method) return act(method === 'WALLET' ? 'wallet' : 'gateway'); }}>{walletSubmitted ? 'Verifying wallet payment…' : busy ? 'Processing…' : !method ? 'Choose a payment method' : method === 'WALLET' ? 'Pay with wallet' : <>Continue to Stripe <ArrowRight size={17} aria-hidden="true" /></>}</button>
      </fieldset>}
    </>}
    {!loading && !data?.paymentVerified && !data?.attempt && (data || result?.error) && !(walletSubmitted && (busy || refreshing || verifying) && !error && !result?.error) && <div className="eh-immediate-actions">
      {walletSubmitted && <p role="status">Check the latest payment status before attempting another charge.</p>}
      <button type="button" className={buttonVariants({ variant: 'outline' })}
        disabled={busy || refreshing || verifying} onClick={() => { if (!pending.current && !refreshing && !verifying) setAttempt(value => value + 1); }}>
        {refreshing ? 'Refreshing payment details…' : 'Refresh payment details'}
      </button>
    </div>}
    {error && <p role="alert" className="eh-immediate-error">{error}</p>}
  </section>;
}
