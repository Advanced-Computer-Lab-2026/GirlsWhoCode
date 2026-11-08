const isAmount = value => Number.isFinite(value) && value >= 0;
const isCurrency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
const formatAmount = value => new Intl.NumberFormat('en', { maximumFractionDigits: 20 }).format(value);

// Presentational preview: method selection is local only; no payment API or checkout.
// Wallet values and eligibility are supplied by the caller, never fetched here.
export default function ImmediatePaymentPanel({ eligibility = null, walletBalance = null, walletCurrency = null, selectedMethod = '', onMethodChange }) {
  const approvedAmount = eligibility?.approvedAmount;
  const hasApprovedAmount = isAmount(approvedAmount) && approvedAmount > 0;
  const currency = isCurrency(eligibility?.currency) ? eligibility.currency : null;
  const hasWalletBalance = isAmount(walletBalance);
  const knownWalletCurrency = isCurrency(walletCurrency) ? walletCurrency : null;
  const comparable = hasApprovedAmount && hasWalletBalance && currency && currency === knownWalletCurrency;
  const insufficient = comparable && walletBalance < approvedAmount;
  const ineligible = eligibility?.status === 'INELIGIBLE';

  return (
    <section aria-label="Immediate extra-hours payment" className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6 text-card-foreground">
      <h2 className="text-2xl font-bold tracking-tight">Immediate extra-hours payment</h2>
      <p role="status">Payment is not yet available. This preview cannot charge money or activate courses.</p>
      <p>{ineligible ? 'This request is not eligible for immediate payment.'
        : eligibility?.status === 'BLOCKED' ? 'Payment is blocked by missing integration contracts.'
          : 'Payment eligibility is unconfirmed.'}</p>
      <dl className="space-y-2">
        <div><dt className="font-medium">Approved amount</dt><dd>{hasApprovedAmount ? formatAmount(approvedAmount) : 'Unavailable'}</dd></div>
        <div><dt className="font-medium">Approved currency</dt><dd>{currency || 'Unknown / unconfirmed'}</dd></div>
        <div><dt className="font-medium">Wallet balance</dt><dd>{hasWalletBalance ? formatAmount(walletBalance) : 'Not provided'}{hasWalletBalance && ` (${knownWalletCurrency || 'currency unknown / unconfirmed'})`}</dd></div>
      </dl>
      {hasApprovedAmount && <p className="text-sm text-muted-foreground">The displayed amount is not a locked payment quote.</p>}
      {!currency && <p>Approved currency must be confirmed before payment.</p>}
      {insufficient && <p role="alert">Insufficient wallet balance for the approved amount.</p>}
      {comparable && !insufficient && <p>Wallet balance covers the approved amount. Payment is still unavailable.</p>}
      {hasApprovedAmount && hasWalletBalance && !comparable && <p>Wallet sufficiency cannot be confirmed until matching currencies are established.</p>}
      {eligibility?.blockingReasons?.length > 0 && <ul className="list-disc space-y-1 pl-5">
        {eligibility.blockingReasons.map(({ code, message }) => <li key={code}>{message}</li>)}
      </ul>}
      <fieldset disabled={!onMethodChange} className="space-y-3">
        <legend className="font-medium">Payment method preview</legend>
        <label className="flex items-center gap-2"><input type="radio" name="immediatePaymentMethod" value="WALLET" checked={selectedMethod === 'WALLET'} readOnly={!onMethodChange} onChange={onMethodChange ? () => onMethodChange('WALLET') : undefined} />Wallet</label>
        <label className="flex items-center gap-2"><input type="radio" name="immediatePaymentMethod" value="PAYMENT_GATEWAY" checked={selectedMethod === 'PAYMENT_GATEWAY'} readOnly={!onMethodChange} onChange={onMethodChange ? () => onMethodChange('PAYMENT_GATEWAY') : undefined} />Sandbox payment gateway</label>
      </fieldset>
      {selectedMethod && <p>Selected for preview: {selectedMethod === 'WALLET' ? 'Wallet' : 'Sandbox payment gateway'}. No payment has been initiated.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Pay with Wallet</button>
        <button type="button" disabled className="rounded-md border px-4 py-2 disabled:opacity-50">Pay with Payment Gateway</button>
      </div>
      <p className="text-sm text-muted-foreground">Do not enter card details here. Payment execution awaits validation and approval.</p>
    </section>
  );
}
