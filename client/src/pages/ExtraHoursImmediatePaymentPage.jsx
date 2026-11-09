import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getImmediatePayment, payExtraHoursWallet, startExtraHoursGateway, reconcileExtraHoursGateway } from '../api/extraHoursImmediatePayments.js';

const money = value => Number.isSafeInteger(value) && value >= 0 ? new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(value / 100) : 'Unavailable';
export default function ExtraHoursImmediatePaymentPage() {
  const { requestId } = useParams();
  return <ImmediatePaymentReview key={requestId} requestId={requestId} />;
}
export function ImmediatePaymentReview({ requestId }) {
  const [attempt, setAttempt] = useState(0), [result, setResult] = useState(null), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [phone, setPhone] = useState(''), [method, setMethod] = useState('WALLET');
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const operation = new AbortController();
    getImmediatePayment(requestId, { signal: operation.signal }).then(data => {
      if (!operation.signal.aborted) setResult({ attempt, data });
    }).catch(failure => { if (!operation.signal.aborted) setResult({ attempt, error: failure.response?.data?.error?.message || 'Unable to load payment details. Please refresh.' }); });
    return () => operation.abort();
  }, [requestId, attempt]);
  const loading = result?.attempt !== attempt, data = !loading && !result?.error ? result?.data : null;
  const enough = data && Number.isSafeInteger(data.walletBalancePiasters) && data.walletBalancePiasters >= data.amountPiasters;
  async function act(kind) {
    if (pending.current || loading) return;
    if (kind === 'wallet' && (!data?.walletEnabled || !enough)) return;
    if (kind === 'gateway' && (!data?.gatewayEnabled || !/^\+[1-9]\d{7,14}$/.test(phone))) return;
    const operation = new AbortController(); pending.current = operation; setBusy(true); setError('');
    try {
      if (kind === 'wallet') await payExtraHoursWallet(requestId, { signal: operation.signal });
      else if (kind === 'gateway') await startExtraHoursGateway(requestId, phone, { signal: operation.signal });
      else await reconcileExtraHoursGateway(requestId, { signal: operation.signal });
    } catch (failure) { if (!operation.signal.aborted) setError(failure.response?.data?.error?.message || 'Payment result is uncertain. Refresh before trying again; do not create another payment.'); }
    finally {
      if (!operation.signal.aborted) { setBusy(false); setAttempt(value => value + 1); }
      pending.current = null;
    }
  }
  return <section className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
    <h1 className="text-2xl font-bold">Pay approved extra hours now</h1>
    <Link className="underline" to={`/student/extra-hours/${requestId}`}>Back to extra-hours details</Link>
    {loading ? <p role="status">Loading payment details...</p> : result?.error ? <p role="alert">{result.error}</p> : data && <>
      <dl><dt>Approved amount</dt><dd>{money(data.amountPiasters)}</dd><dt>Wallet balance</dt><dd>{money(data.walletBalancePiasters)}</dd><dt>Request settlement</dt><dd>{data.settlementStatus}</dd></dl>
      {data.paymentVerified ? <div role="status"><h2>Payment verified. Approved hours are active.</h2><p>Method: {data.payment.paymentMethod}</p><p>Transaction reference: {data.payment.transactionReference}</p><time dateTime={data.payment.verifiedAt}>{new Date(data.payment.verifiedAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}</time></div>
        : <>
          {data.paymentReviewRequired ? <p role="alert">Payment requires review. Extra-hours authorization is paused. Do not make another payment.</p>
            : <p>Hours remain inactive until the server verifies successful payment. Gateway redirects are not proof of payment.</p>}
          {data.attempt && <div role="status"><p>Gateway status: {data.attempt.status}</p>
            {data.attempt.reconciliationRequired && <p>Reconciliation is required. No replacement checkout or wallet switch is permitted.</p>}
            {data.attempt.status === 'FAILED' && <p>The transaction failed. Its checkout token may already be consumed; check the provider outcome before retrying.</p>}
            {data.attempt.status === 'CANCELLED' && <p>The provider transaction was cancelled. Refresh its status before continuing.</p>}
            {data.attempt.status === 'EXPIRED' && <p>Checkout expired. Reconcile the provider outcome; no new charge is started automatically.</p>}
            {data.attempt.checkoutUrl && <a href={data.attempt.checkoutUrl} rel="noreferrer" className="underline">Continue secure sandbox checkout</a>}
            <button type="button" disabled={busy} onClick={() => act('reconcile')}>Check gateway payment status</button></div>}
          {!data.gatewayConfigured && <p>Sandbox payment gateway is not configured. Wallet payment is available only when enabled and sufficiently funded.</p>}
          {!data.attempt && <fieldset disabled={busy}><legend>Payment method</legend>
            <label><input type="radio" name="method" value="WALLET" checked={method === 'WALLET'} onChange={() => setMethod('WALLET')} />Wallet</label>
            <label><input type="radio" name="method" value="PAYMENT_GATEWAY" checked={method === 'PAYMENT_GATEWAY'} onChange={() => setMethod('PAYMENT_GATEWAY')} />Sandbox payment gateway</label>
            {method === 'WALLET' ? <><p>{enough ? 'Wallet covers the full approved amount.' : 'Insufficient wallet balance. Split payments are not supported.'}</p>
              <button type="button" disabled={!data.walletEnabled || !enough || busy} onClick={() => act('wallet')}>{busy ? 'Processing...' : 'Pay with Wallet'}</button></>
              : <><label>International phone number for checkout<input type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+20..." /></label>
                <button type="button" disabled={!data.gatewayEnabled || busy || !/^\+[1-9]\d{7,14}$/.test(phone)} onClick={() => act('gateway')}>{busy ? 'Preparing checkout...' : 'Start secure sandbox payment'}</button></>}
          </fieldset>}
        </>}
    </>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy || loading} onClick={() => setAttempt(value => value + 1)}>Refresh payment details</button>
    <p>Do not enter card numbers, CVVs or gateway passwords in this application.</p>
  </section>;
}
