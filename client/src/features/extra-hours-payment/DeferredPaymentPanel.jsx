const formatAmount = value => new Intl.NumberFormat('en', { maximumFractionDigits: 20 }).format(value);

// Presentational preview. The caller is responsible for supplying authoritative
// installment values; absent values are never generated from a date or term.
export default function DeferredPaymentPanel({ eligibility = null, installmentReference = null, installmentDueDate = null, showAction = true }) {
  const amount = eligibility?.approvedAmount;
  const hasAmount = Number.isFinite(amount) && amount > 0;
  const currency = typeof eligibility?.currency === 'string' && /^[A-Z]{3}$/.test(eligibility.currency)
    ? eligibility.currency : null;
  const reference = typeof installmentReference === 'string' && installmentReference.trim()
    ? installmentReference : null;
  // Installment due dates are calendar dates. Validate rather than rolling an
  // invalid date into another month or shifting it across browser time zones.
  const validDate = typeof installmentDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(installmentDueDate)
    && Number.isFinite(Date.parse(`${installmentDueDate}T00:00:00Z`))
    && new Date(`${installmentDueDate}T00:00:00Z`).toISOString().slice(0, 10) === installmentDueDate;

  return (
    <section aria-label="Deferred extra-hours payment" className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6 text-card-foreground">
      <h2 className="text-2xl font-bold tracking-tight">Deferred extra-hours payment</h2>
      <p role="status">{eligibility?.status === 'READY' ? 'Review the fictional installment and confirm below.' : 'Deferral confirmation is not yet available. This is a read-only Stage 1 preview.'}</p>
      <p>{eligibility?.status === 'INELIGIBLE' ? 'This request is not eligible for deferral.'
        : eligibility?.status === 'BLOCKED' ? 'Deferral is blocked by missing integration contracts.'
          : eligibility?.status === 'READY' ? 'This fictional request is ready for demo deferral.' : 'Deferral eligibility is unconfirmed.'}</p>
      <p>After successful confirmation, the approved amount will be added to your next university installment.</p>
      <p>The deferred amount remains outstanding: it is an amount due, not a payment or a paid receipt.</p>
      <p>Successful confirmation will immediately activate the approved hours and courses.{eligibility?.status !== 'READY' && ' This preview does not create a charge or activate anything.'}</p>
      <dl className="space-y-2">
        <div><dt className="font-medium">Approved amount</dt><dd>{hasAmount ? formatAmount(amount) : 'Unavailable'}</dd></div>
        <div><dt className="font-medium">Approved currency</dt><dd>{currency || 'Unknown / unconfirmed'}</dd></div>
        <div><dt className="font-medium">Next installment reference</dt><dd>{reference || 'Unconfirmed / not provided'}</dd></div>
        <div><dt className="font-medium">Installment due date</dt><dd>{reference && validDate ? <time dateTime={installmentDueDate}>{installmentDueDate}</time> : 'Unconfirmed / not provided'}</dd></div>
      </dl>
      {hasAmount && <p className="text-sm text-muted-foreground">The displayed amount is not an immutable approved quote.</p>}
      {eligibility?.blockingReasons?.length > 0 && <ul className="list-disc space-y-1 pl-5">
        {eligibility.blockingReasons.map(({ code, message }) => <li key={code}>{message}</li>)}
      </ul>}
      {showAction && <button type="button" disabled className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Confirm deferral (unavailable)</button>}
    </section>
  );
}
