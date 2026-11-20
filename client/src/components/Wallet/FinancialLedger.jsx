import { useEffect, useState } from 'react';
import { Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../ui/button.jsx';
import { getExtraHoursConfirmation, downloadExtraHoursConfirmation } from '../../api/extraHoursConfirmations.js';

const money = (value) => value == null ? '—' : new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(value);
const date = (value) => value && !Number.isNaN(new Date(value).getTime())
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(value)) : '—';
const descriptions = {
  PAYMENT_ATTEMPT: 'Extra-hours payment',
  DEFERRED_CHARGE: 'Deferred installment charge',
  REFUND: 'Refund / reversal',
  DEFERRED_CHARGE_CANCELLATION: 'Deferred charge cancelled',
};
const methods = { WALLET: 'Wallet', PAYMENT_GATEWAY: 'Online payment', NEXT_UNIVERSITY_INSTALLMENT: 'University installment' };
const statuses = { SUCCEEDED: 'Completed', PENDING: 'Pending', FAILED: 'Failed', CANCELLED: 'Cancelled' };
const walletMovement = (row) => row.status === 'SUCCEEDED' && row.settlementOption === 'WALLET' &&
  (row.recordType === 'PAYMENT_ATTEMPT' || row.recordType === 'REFUND') && row.balanceAfter != null;

function DocumentCell({ row, proof }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const eligible = proof?.status === 'AVAILABLE' && proof.downloadAvailable === true &&
    ((proof.documentType === 'PAID_RECEIPT' && row.recordType === 'PAYMENT_ATTEMPT' && row.status === 'SUCCEEDED') ||
     (proof.documentType !== 'PAID_RECEIPT' && row.recordType === 'DEFERRED_CHARGE' && row.status === 'SUCCEEDED'));
  async function download() {
    setDownloading(true); setError('');
    try {
      // Revalidate independently on every download. The server decides ownership and eligibility.
      const blob = await downloadExtraHoursConfirmation(row.extraHoursRequestId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `extra-hours-confirmation-${row.extraHoursRequestId}.${blob.type.startsWith('application/pdf') ? 'pdf' : 'txt'}`;
      document.body.appendChild(anchor);
      anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Document is no longer available. Refresh the ledger and retry.'); }
    finally { setDownloading(false); }
  }
  return <div>
    {eligible ? <Button variant="ghost" size="sm" className="gap-1.5 text-primary" disabled={downloading} onClick={download} aria-label={`Download ${proof.documentType === 'PAID_RECEIPT' ? 'paid receipt' : 'deferral confirmation'} for request ${row.extraHoursRequestId}`}>
      <Download className="size-3.5" /> {downloading ? 'Downloading…' : proof.documentType === 'PAID_RECEIPT' ? 'Receipt' : 'Confirmation'}
    </Button> : <span className="text-muted-foreground">—</span>}
    {error && <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p>}
  </div>;
}

export default function FinancialLedger({ records, pagination, page, loading, onPageChange }) {
  const [proofs, setProofs] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    setProofs({});
    const eligibleRequests = [...new Set(records.filter(row =>
      row.status === 'SUCCEEDED' && ['PAYMENT_ATTEMPT', 'DEFERRED_CHARGE'].includes(row.recordType)
    ).map(row => row.extraHoursRequestId))];
    eligibleRequests.forEach(requestId => {
      getExtraHoursConfirmation(requestId, { signal: controller.signal })
        .then(proof => { if (!controller.signal.aborted) setProofs(previous => ({ ...previous, [requestId]: proof })); })
        .catch(() => { /* No permission or verified evidence: do not offer a download. */ });
    });
    return () => controller.abort();
  }, [records]);
  const total = pagination?.total ?? 0;
  return <div className="guc-directory-results guc-shared-table wallet-ledger-results overflow-hidden rounded-xl border border-border bg-card">
    <div className="overflow-x-auto" role="region" aria-label="Financial transactions" tabIndex={0}>
      <table className="guc-student-table w-full min-w-[910px] text-left text-sm">
        <thead >
          <tr>{['Date', 'Type / description', 'Amount', 'Status', 'Method', 'Reference / term', 'Balance after', 'Document'].map(head => <th scope="col" key={head}>{head}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.map((row, i) => <tr key={row.id} className={i % 2 ? 'wallet-ledger-alt' : ''}>
            <td className="whitespace-nowrap px-4 py-3 text-xs">{date(row.occurredAt)}</td>
            <td className="px-4 py-3 font-medium">{descriptions[row.recordType] ?? row.recordType}</td>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums font-semibold">{walletMovement(row) ? row.recordType === 'REFUND' ? '+' : '−' : ''}{money(row.amount)}</td>
            <td className="px-4 py-3">{statuses[row.status] ?? row.status}</td>
            <td className="px-4 py-3">{methods[row.settlementOption] ?? row.settlementOption}</td>
            <td className="px-4 py-3 text-xs"><span className="break-all">{row.transactionReference ?? row.deferredChargeReference ?? row.installmentReference ?? row.extraHoursRequestId}</span>
              {row.academicTerm && <div className="mt-1 text-muted-foreground">{row.academicTerm.season} {row.academicTerm.academicYear}</div>}
              {row.installmentDueDate && <div className="mt-1 text-muted-foreground">Due {date(row.installmentDueDate)}</div>}
            </td>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums">{walletMovement(row) ? money(row.balanceAfter) : '—'}</td>
            <td className="px-4 py-3"><DocumentCell row={row} proof={proofs[row.extraHoursRequestId]} /></td>
          </tr>)}
          {!records.length && <tr><td colSpan={8} className="px-4 py-14 text-center text-muted-foreground">{total === 0 ? 'No transactions found.' : 'No records on this page.'}</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
      <span>{total} {total === 1 ? 'record' : 'records'} · Page {page} of {Math.max(1, pagination?.totalPages ?? 0)}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft className="size-4" /> Previous</Button>
        <Button variant="outline" size="sm" disabled={loading || page >= (pagination?.totalPages ?? 0)} onClick={() => onPageChange(page + 1)}>Next <ChevronRight className="size-4" /></Button>
      </div>
    </div>
  </div>;
}
