import { buttonVariants } from '../../components/ui/button-variants.js';
import { SkeletonRows } from '../../components/shared/ApprovedSkeletons.jsx';
const validAmount = value => Number.isFinite(value) && value > 0;
const validText = value => typeof value === 'string' && value.trim().length > 0
  && value.length <= 200 && Array.from(value).every(character => character.codePointAt(0) >= 32 && character.codePointAt(0) !== 127);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const formatAmount = value => new Intl.NumberFormat('en', { maximumFractionDigits: 20 }).format(value);
const formatDate = value => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(value));

export default function PaymentConfirmationPanel({ confirmation = null, loading = false, error = false,
  onDownload, downloading = false, downloadError = '' }) {
  const document = confirmation?.document;
  const paid = confirmation?.documentType === 'PAID_RECEIPT';
  const deferred = confirmation?.documentType === 'DEFERRED_CONFIRMATION';
  const currencyValid = typeof document?.currency === 'string' && /^[A-Z]{3}$/.test(document.currency);
  const complete = currencyValid && (paid
    ? validAmount(document.amount) && ['WALLET', 'PAYMENT_GATEWAY'].includes(document.paymentMethod)
      && validText(document.transactionReference) && validDate(document.settlementDate)
    : deferred && validAmount(document.amountDue) && validText(document.installmentReference) && validDate(document.confirmationDate));
  const available = !loading && !error && confirmation?.status === 'AVAILABLE' && complete;

  return (
    <section aria-label="Extra-hours payment confirmation" className="eh-confirmation-panel space-y-4">
      <h2 className="eh-section-title">Extra-hours payment confirmation</h2>
      <p className="text-sm text-muted-foreground">View your recorded settlement details or download a text document. Downloading does not create a payment or charge.</p>
      {loading ? <SkeletonRows count={3} label="Loading confirmation availability" />
        : error ? <p role="alert">Unable to load confirmation availability.</p>
          : available ? <>
            <h3 className="text-lg font-semibold">{paid ? 'Paid receipt' : 'Deferred-payment confirmation'}</h3>
            {deferred && <p>The deferred amount remains outstanding. This is not a paid receipt.</p>}
            <dl className="eh-confirmation-facts">
              {document.reference && <div><dt>Document reference</dt><dd>{document.reference}</dd></div>}
              <div><dt>{paid ? 'Amount paid' : 'Amount due'}</dt><dd>{formatAmount(paid ? document.amount : document.amountDue)} {document.currency}</dd></div>
              {paid ? <>
                <div><dt>Payment method</dt><dd>{document.paymentMethod === 'WALLET' ? 'Wallet' : 'Payment Gateway'}</dd></div>
                <div><dt>Transaction reference</dt><dd>{document.transactionReference}</dd></div>
                <div><dt>Payment date</dt><dd><time dateTime={document.settlementDate}>{formatDate(document.settlementDate)}</time></dd></div>
              </> : <>
                <div><dt>Related installment</dt><dd>{document.installmentReference}</dd></div>
                <div><dt>Confirmation date</dt><dd><time dateTime={document.confirmationDate}>{formatDate(document.confirmationDate)}</time></dd></div>
                {validDate(document.installmentDueDate) && <div><dt>Installment due date</dt><dd><time dateTime={document.installmentDueDate}>{formatDate(document.installmentDueDate)}</time></dd></div>}
                {document.deferredChargeReference && <div><dt>Deferred charge reference</dt><dd>{document.deferredChargeReference}</dd></div>}
              </>}
            </dl>
          </> : <>
            <p role="status">{confirmation?.status === 'UNAVAILABLE' ? 'No completed settlement confirmation is available.'
              : confirmation?.status === 'BLOCKED' || confirmation?.status === 'AVAILABLE'
                ? 'Confirmation is blocked by incomplete, inconsistent or unverified settlement evidence.'
                : 'Confirmation availability is unconfirmed.'}</p>
            {confirmation?.blockingReasons?.length > 0 && <ul className="list-disc space-y-1 pl-5">
              {confirmation.blockingReasons.map(({ code, message }) => <li key={code}>{message}</li>)}
            </ul>}
          </>}
      {downloadError && <p role="alert">{downloadError}</p>}
      <button type="button" onClick={onDownload} disabled={!available || !confirmation.downloadAvailable || !onDownload || downloading}
        className={buttonVariants()}>{downloading ? 'Downloading...' : 'Download confirmation (.txt)'}</button>
    </section>
  );
}
