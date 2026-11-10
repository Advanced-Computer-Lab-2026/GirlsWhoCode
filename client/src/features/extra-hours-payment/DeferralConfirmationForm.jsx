import { buttonVariants } from '../../components/ui/button-variants.js';
import { useEffect, useRef, useState } from 'react';
import { confirmDeferral } from '../../api/extraHoursDeferrals.js';

// The caller derives readiness from server activation and installment checks.
// The protected backend independently authorizes and validates every submission.
export default function DeferralConfirmationForm({ requestId, executionEnabled = false, onRecorded }) {
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [recorded, setRecorded] = useState(null);
  const pending = useRef(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function submit(event) {
    event.preventDefault();
    if (!executionEnabled || !reviewed || pending.current || recorded) return;
    pending.current = true; setSaving(true); setError('');
    const operation = new AbortController(); controller.current = operation;
    try {
      const data = await confirmDeferral(requestId, { signal: operation.signal });
      if (operation.signal.aborted) return;
      if (data?.settlementStatus !== 'DEFERRED_TO_NEXT_INSTALLMENT' || !data.deferredChargeReference
          || !data.installmentReference || data.currency !== 'EGP' || !Number.isSafeInteger(data.amountPiasters) || data.amountPiasters <= 0) {
        throw new Error('Deferral could not be verified. Refresh before trying again.');
      }
      setRecorded(data); onRecorded?.(data);
    } catch (failure) {
      if (!operation.signal.aborted) setError(failure.response?.status === 409
        ? 'The request changed or was already settled. Refresh before submitting again.'
        : failure.response?.data?.error?.message || 'Deferral could not be confirmed. Refresh to check its state before trying again.');
    } finally {
      pending.current = false;
      if (!operation.signal.aborted) setSaving(false);
    }
  }
  return recorded ? <div role="status">Deferred amount remains due. Installment: {recorded.installmentReference}. Charge reference: {recorded.deferredChargeReference}.</div>
    : <form onSubmit={submit} className="space-y-3" aria-busy={saving}>
      <label className="flex items-start gap-2"><input type="checkbox" checked={reviewed} disabled={saving}
        onChange={event => setReviewed(event.target.checked)} />I understand this amount remains due with my next installment.</label>
      {!executionEnabled && <p>Review only. Confirmation is disabled for this server configuration or no eligible installment is available.</p>}
      {error && <p role="alert">{error}</p>}
      <button className={buttonVariants()} type="submit" disabled={!executionEnabled || !reviewed || saving}>{saving ? 'Recording deferral...' : 'Confirm deferral'}</button>
    </form>;
}
