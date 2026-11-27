import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import TableWithoutCheckboxes from "../advising/TableWithoutCheckboxes.jsx";
import { walletStatusLabel } from "./walletStatusLabel.js";
import { Button } from "../ui/button.jsx";
import {
  getExtraHoursRecordDocument,
  downloadExtraHoursRecordDocument,
  getExtraHoursConfirmation,
  downloadExtraHoursConfirmation,
} from "../../api/extraHoursConfirmations.js";
import { useAuth } from "../../context/useAuth.js";
import {
  fetchRevalidatingResource, isAbortError, peekRevalidatingResource, revalidatingIdentity, revalidatingKey,
} from "../../features/advising-directory/useDirectoryResource.js";

const money = (value) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${Number(value).toLocaleString("en-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
};

const date = (value) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date(value));
};

const descriptions = {
  PAYMENT_ATTEMPT: "Extra Hours payment",
  DEFERRED_CHARGE: "Deferred installment charge",
  REFUND: "Refund credited",
  DEFERRED_CHARGE_CANCELLATION: "Deferred charge cancelled",
};
const methods = {
  WALLET: "Wallet",
  PAYMENT_GATEWAY: "Online payment",
  NEXT_UNIVERSITY_INSTALLMENT: "Next university installment",
};

// Only an explicitly recorded balance change is shown as a Wallet movement.
function walletMovement(row) {
  if (row.status !== "SUCCEEDED" || row.balanceAfter == null) return false;
  return row.recordType === "REFUND" ||
    (row.recordType === "PAYMENT_ATTEMPT" && row.settlementOption === "WALLET");
}

function amountDirection(row) {
  if (!walletMovement(row)) return "neutral";
  return row.recordType === "REFUND" ? "credit" : "debit";
}

function amountContext(row) {
  if (row.recordType === "DEFERRED_CHARGE") return "Due with installment";
  if (row.recordType === "DEFERRED_CHARGE_CANCELLATION") return "Charge cancelled";
  if (row.recordType === "PAYMENT_ATTEMPT" && row.settlementOption === "PAYMENT_GATEWAY") return "Paid externally";
  if (row.recordType === "PAYMENT_ATTEMPT" && row.status !== "SUCCEEDED") return "No confirmed debit";
  return null;
}

function courseSummary(courses = []) {
  const labels = courses.map((course) => course.code || course.name).filter(Boolean);
  if (!labels.length) return null;
  return labels.length === 1 ? labels[0] : `${labels[0]} + ${labels.length - 1} more`;
}

function DocumentCell({ row, proofState }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const proof = proofState?.proof;
  const potentiallyEligible = row.status === "SUCCEEDED" &&
    ["PAYMENT_ATTEMPT", "REFUND", "DEFERRED_CHARGE"].includes(row.recordType);
  // Paid and refunded records have record-scoped historical PDFs. Deferrals
  // continue to use their existing request-scoped confirmation route.
  const eligible = proof?.status === "AVAILABLE" && proof.downloadAvailable === true &&
    String(proof.recordId ?? proof.document?.reference ?? "") === String(row.id) &&
    ((proof.documentType === "HISTORICAL_PAID_RECEIPT" && row.recordType === "PAYMENT_ATTEMPT") ||
      (proof.documentType === "REFUND_CONFIRMATION" && row.recordType === "REFUND") ||
      (proof.documentType === "DEFERRED_CONFIRMATION" && row.recordType === "DEFERRED_CHARGE"));

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError("");
    try {
      // The server rechecks ownership and document eligibility at download time.
      const blob = row.recordType === "DEFERRED_CHARGE"
        ? await downloadExtraHoursConfirmation(row.extraHoursRequestId)
        : await downloadExtraHoursRecordDocument(row.extraHoursRequestId, row.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = row.recordType === "DEFERRED_CHARGE"
        ? `extra-hours-deferral-${row.extraHoursRequestId}.${blob.type.startsWith("application/pdf") ? "pdf" : "txt"}`
        : `extra-hours-${row.recordType === "REFUND" ? "refund" : "payment"}-${row.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Document unavailable. Refresh and retry.");
    } finally {
      setDownloading(false);
    }
  }

  if (!potentiallyEligible) return <span className="wallet-ledger__not-applicable">—</span>;
  if (proofState?.state === "loading" || !proofState) return <span className="wallet-ledger__muted" role="status">Checking…</span>;
  if (proofState.state === "error") return <span className="wallet-ledger__muted" title="Document availability could not be checked">Check failed</span>;
  if (!eligible) return (
    <span className="wallet-ledger__muted" title="A downloadable document is not available for this transaction. If the payment or refund was completed, contact the finance team.">
      {row.recordType === "REFUND" ? "Refund PDF unavailable" : row.recordType === "DEFERRED_CHARGE" ? "Confirmation unavailable" : "Receipt unavailable"}
    </span>
  );
  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 text-primary"
        disabled={downloading}
        onClick={download}
        aria-label={`Download ${row.recordType === "REFUND" ? "refund confirmation" : row.recordType === "DEFERRED_CHARGE" ? "deferral confirmation" : "payment receipt"} for transaction ${row.id}`}
      >
        <Download className="size-3.5" aria-hidden="true" />
        {downloading ? "Downloading…" : row.recordType === "REFUND" ? "Refund PDF" : row.recordType === "DEFERRED_CHARGE" ? "Confirmation" : "Receipt"}
      </Button>
      {error && <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p>}
    </div>
  );
}

export const walletLedgerColumns = [
  { key: "occurredAt", label: "Date (Cairo)" },
  { key: "recordType", label: "Transaction" },
  { key: "amount", label: "Amount" },
  { key: "status", label: "Status" },
  { key: "reference", label: "Reference / term" },
  { key: "balanceAfter", label: "Balance after" },
  { key: "document", label: "Document" },
];

/** Student-specific columns over the same shared table used by Administrators. */
export default function FinancialLedger({ records = [] }) {
  const { user } = useAuth();
  const identity = revalidatingIdentity(user);
  const location = useLocation();
  const documentRows = useMemo(() => records.filter((record) => record.status === "SUCCEEDED" &&
    ["PAYMENT_ATTEMPT", "REFUND", "DEFERRED_CHARGE"].includes(record.recordType)), [records]);
  // Saved availability results (account-scoped memory cache) show immediately when
  // returning to a page; they are display hints only — the download is rechecked server-side.
  const savedProofs = (rows) => Object.fromEntries(rows.map((row) => {
    const saved = peekRevalidatingResource(revalidatingKey(identity, "wallet:document-proof", row.id));
    return [row.id, saved ? { state: "ready", proof: saved.value } : { state: "loading" }];
  }));
  const [proofs, setProofs] = useState(() => savedProofs(documentRows));

  useEffect(() => {
    const controller = new AbortController();
    const requests = [];
    setProofs(savedProofs(documentRows));
    documentRows.forEach((row) => {
      const key = revalidatingKey(identity, "wallet:document-proof", row.id);
      const load = (signal) => row.recordType === "DEFERRED_CHARGE"
        ? getExtraHoursConfirmation(row.extraHoursRequestId, { signal })
        : getExtraHoursRecordDocument(row.extraHoursRequestId, row.id, { signal });
      const request = key === null
        ? { promise: load(controller.signal), release: () => {} }
        : fetchRevalidatingResource(key, load);
      requests.push(request);
      request.promise.then((proof) => {
        if (!controller.signal.aborted) setProofs((current) => ({ ...current,
          [row.id]: { state: "ready", proof } }));
      }).catch((error) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        // Keep a saved result when only the recheck failed.
        setProofs((current) => current[row.id]?.state === "ready" ? current : ({ ...current,
          [row.id]: { state: "error" } }));
      });
    });
    return () => {
      controller.abort();
      requests.forEach((request) => request.release());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- savedProofs only reads the cache
  }, [documentRows, identity]);

  const columns = [
    {
      ...walletLedgerColumns[0],
      render: (record) => <span className="wallet-ledger__date">{date(record.occurredAt)}</span>,
    },
    {
      ...walletLedgerColumns[1],
      render: (record) => (
        <div className="wallet-ledger__transaction">
          <span className="wallet-ledger__transaction-name">{descriptions[record.recordType] ?? record.recordType}</span>
          {courseSummary(record.courses) && <span className="wallet-ledger__muted">{courseSummary(record.courses)}</span>}
          <span className="wallet-ledger__muted">{record.recordType === "REFUND" && walletMovement(record)
            ? "Credited to Wallet"
            : methods[record.settlementOption] ?? record.settlementOption ?? "Method unavailable"}</span>
          {record.recordType === "REFUND" && record.reversedPayment && (
            <span className="wallet-ledger__muted">
              Reverses payment from {date(record.reversedPayment.occurredAt)}
            </span>
          )}
        </div>
      ),
    },
    {
      ...walletLedgerColumns[2],
      render: (record) => {
        const direction = amountDirection(record);
        const context = amountContext(record);
        return (
          <div className={`wallet-ledger__amount wallet-ledger__amount--${direction}`}>
            <span className="wallet-ledger__amount-number">{direction === "credit" ? "+" : direction === "debit" ? "−" : ""}{money(record.amount)}</span>
            {context && <span className="wallet-ledger__muted">{context}</span>}
          </div>
        );
      },
    },
    {
      ...walletLedgerColumns[3],
      render: (record) => <span className="wallet-ledger__status">{walletStatusLabel(record)}</span>,
    },
    {
      ...walletLedgerColumns[4],
      render: (record) => (
        <div className="wallet-ledger__reference">
          <Link className="wallet-ledger__request-link" to={`/student/extra-hours?request=${encodeURIComponent(record.extraHoursRequestId)}&tab=history`}
            state={{ returnTo: `${location.pathname}${location.search}` }}>
            View request history
          </Link>
          {record.academicTerm && <span className="wallet-ledger__muted">{record.academicTerm.season} {record.academicTerm.academicYear}</span>}
          {(record.transactionReference ?? record.deferredChargeReference ?? record.installmentReference) && (
            <span className="wallet-ledger__muted">Ref: {record.transactionReference ?? record.deferredChargeReference ?? record.installmentReference}</span>
          )}
          {record.reversedPayment?.transactionReference && (
            <span className="wallet-ledger__muted">Original payment: {record.reversedPayment.transactionReference}</span>
          )}
          {record.installmentDueDate && <span className="wallet-ledger__muted">Due {date(record.installmentDueDate)}</span>}
        </div>
      ),
    },
    {
      ...walletLedgerColumns[5],
      render: (record) => <span className="wallet-ledger__balance-after">{walletMovement(record) ? money(record.balanceAfter) : "—"}</span>,
    },
    {
      ...walletLedgerColumns[6],
      render: (record) => <DocumentCell row={record} proofState={proofs[record.id]} />,
    },
  ];

  return (
    <TableWithoutCheckboxes
      className="wallet-financial-history-table"
      columns={columns}
      rows={records}
      getRowId={(record) => record.id}
      scrollLabel="Wallet financial history, scroll horizontally to see all columns"
      emptyMessage="No financial records match the current search and filters."
    />
  );
}
