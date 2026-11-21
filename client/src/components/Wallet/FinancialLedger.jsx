import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Link } from "react-router-dom";
import TableWithoutCheckboxes from "../advising/TableWithoutCheckboxes.jsx";
import { Button } from "../ui/button.jsx";
import {
  getExtraHoursConfirmation,
  downloadExtraHoursConfirmation,
} from "../../api/extraHoursConfirmations.js";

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
const statuses = {
  SUCCEEDED: "Completed",
  PENDING: "Pending",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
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
    ["PAYMENT_ATTEMPT", "DEFERRED_CHARGE"].includes(row.recordType);
  // Confirmation is request-scoped: never offer a document from another
  // payment attempt on the same request as proof for this ledger row.
  const eligible = proof?.status === "AVAILABLE" && proof.downloadAvailable === true &&
    String(proof.document?.reference ?? "") === String(row.id) &&
    ((proof.documentType === "PAID_RECEIPT" && row.recordType === "PAYMENT_ATTEMPT" && row.status === "SUCCEEDED") ||
      (proof.documentType !== "PAID_RECEIPT" && row.recordType === "DEFERRED_CHARGE" && row.status === "SUCCEEDED"));

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError("");
    try {
      // The server rechecks ownership and document eligibility at download time.
      const blob = await downloadExtraHoursConfirmation(row.extraHoursRequestId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `extra-hours-confirmation-${row.extraHoursRequestId}.${blob.type.startsWith("application/pdf") ? "pdf" : "txt"}`;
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

  if (!potentiallyEligible) return <span className="wallet-ledger__not-applicable" title="No document applies to this record">Not applicable</span>;
  if (proofState?.state === "loading" || !proofState) return <span className="wallet-ledger__muted" role="status">Checking…</span>;
  if (proofState.state === "error") return <span className="wallet-ledger__muted" title="Document availability could not be checked">Check failed</span>;
  if (!eligible) return (
    <span className="wallet-ledger__muted" title={proof?.blockingReasons?.map((reason) => reason.message).join("; ") || "No verified document for this transaction"}>
      No verified document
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
        aria-label={`Download ${proof.documentType === "PAID_RECEIPT" ? "paid receipt" : "deferral confirmation"} for request ${row.extraHoursRequestId}`}
      >
        <Download className="size-3.5" aria-hidden="true" />
        {downloading ? "Downloading…" : proof.documentType === "PAID_RECEIPT" ? "Receipt" : "Confirmation"}
      </Button>
      {error && <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Student-specific columns over the same shared table used by Administrators. */
export default function FinancialLedger({ records = [] }) {
  const [proofs, setProofs] = useState({});
  const eligibleRequestIds = useMemo(() => [...new Set(records
    .filter((record) => record.status === "SUCCEEDED" &&
      ["PAYMENT_ATTEMPT", "DEFERRED_CHARGE"].includes(record.recordType))
    .map((record) => record.extraHoursRequestId))], [records]);

  useEffect(() => {
    const controller = new AbortController();
    setProofs(Object.fromEntries(eligibleRequestIds.map((id) => [id, { state: "loading" }])));
    eligibleRequestIds.forEach((requestId) => {
      getExtraHoursConfirmation(requestId, { signal: controller.signal })
        .then((proof) => {
          if (!controller.signal.aborted) {
            setProofs((current) => ({ ...current, [requestId]: { state: "ready", proof } }));
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setProofs((current) => ({ ...current, [requestId]: { state: "error" } }));
          }
        });
    });
    return () => controller.abort();
  }, [eligibleRequestIds]);

  const columns = [
    {
      key: "occurredAt", label: "Date (Cairo)",
      render: (record) => <span className="wallet-ledger__date">{date(record.occurredAt)}</span>,
    },
    {
      key: "recordType", label: "Transaction",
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
      key: "amount", label: "Amount",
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
      key: "status", label: "Status",
      render: (record) => <span className="wallet-ledger__status">{statuses[record.status] ?? record.status ?? "—"}</span>,
    },
    {
      key: "reference", label: "Reference / term",
      render: (record) => (
        <div className="wallet-ledger__reference">
          <Link className="wallet-ledger__request-link" to={`/student/extra-hours/${encodeURIComponent(record.extraHoursRequestId)}/history`}>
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
      key: "balanceAfter", label: "Balance after",
      render: (record) => <span className="wallet-ledger__balance-after">{walletMovement(record) ? money(record.balanceAfter) : "—"}</span>,
    },
    {
      key: "document", label: "Document",
      render: (record) => <DocumentCell row={record} proofState={proofs[record.extraHoursRequestId]} />,
    },
  ];

  return (
    <TableWithoutCheckboxes
      className="wallet-ledger-results"
      columns={columns}
      rows={records}
      getRowId={(record) => record.id}
      scrollLabel="Wallet financial history, scroll horizontally to see all columns"
      emptyMessage="No financial records match the current search and filters."
    />
  );
}
