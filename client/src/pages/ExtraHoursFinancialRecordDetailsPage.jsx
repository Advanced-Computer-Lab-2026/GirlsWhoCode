import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import "../features/financial-records/admin-financial-records.css";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import DetailActionLinks from "../components/shared/DetailActionLinks.jsx";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "../components/ui/alert-dialog.jsx";
import {
  getExtraHoursFinancialRecordDetails,
  reverseExtraHoursFinancialRecord,
} from "../api/extraHours.js";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});
const moneyFormatter = new Intl.NumberFormat("en-EG", {
  style: "currency",
  currency: "EGP",
});

function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? dateFormatter.format(date) : null;
}

function formatMoney(value) {
  return Number.isFinite(value) ? moneyFormatter.format(value) : null;
}

function formatLabel(value) {
  return value?.toLowerCase().replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

export default function ExtraHoursFinancialRecordDetailsPage() {
  const { recordId } = useParams();
  const { pathname, search } = useLocation();
  const portal = pathname.startsWith("/admin/") ? "admin" : "coordinator";
  const backTo = { pathname: `/${portal}/extra-hours-financial-records`, search };

  return <FinancialRecordDetails key={recordId} recordId={recordId} backTo={backTo} isAdministrator={portal === "admin"} />;
}

function FinancialRecordDetails({ recordId, backTo, isAdministrator }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [reason, setReason] = useState("");
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    getExtraHoursFinancialRecordDetails(recordId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setRecord(result);
        setNeedsVerification(false);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.message || "Unable to load the record.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [recordId, reload]);

  function refreshRecord() {
    setError("");
    setLoading(true);
    setReload((attempt) => attempt + 1);
  }

  const isRefund = record?.reversalAction === "REFUND";
  const actionLabel = isRefund ? "Refund to wallet" : "Cancel deferred charge";
  const canReverse = record?.reversalAction && !needsVerification && !loading && !error;
  const trimmedReason = reason.trim();
  const recordAmount = formatMoney(record?.amount);

  async function confirmReversal(event) {
    event.preventDefault();
    if (!canReverse || reversing || trimmedReason.length < 3 || trimmedReason.length > 500) return;

    setReversing(true);
    setFeedback("");
    try {
      const result = await reverseExtraHoursFinancialRecord(recordId, trimmedReason);
      setReason("");
      setFeedback(result.action === "REFUND"
        ? `Refund completed. ${formatMoney(result.amount) ?? ""} credited to the student's wallet.`
        : "Deferred charge cancelled. The unpaid amount was removed from the installment.");
      refreshRecord();
    } catch (requestError) {
      setNeedsVerification(true);
      setFeedback(requestError.message
        ? `${requestError.message} Check the record before trying again.`
        : "The result could not be confirmed. Check the record before trying again.");
    } finally {
      setReversing(false);
      setConfirmationOpen(false);
    }
  }

  const studentRows = record ? [
    ["Student ID", record.student?.studentNumber],
    ["Student email", record.student?.email],
  ] : [];
  const paymentRows = record ? [
    ["Request status", formatLabel(record.requestStatus)],
    ["Financial status", isAdministrator
      ? <Badge variant="outline" data-financial-status={record.status}>{formatLabel(record.status)}</Badge>
      : formatLabel(record.status)],
    ["Settlement", formatLabel(record.settlementOption)],
    ["Record type", formatLabel(record.recordType)],
    ["Date and time (Cairo)", formatDate(record.occurredAt)],
    ["Balance after", formatMoney(record.balanceAfter)],
  ] : [];
  const referenceRows = record ? [
    ["Financial record ID", record.id],
    ["Extra-hours request number", record.requestNumber],
    ["Settlement code", record.settlementCode],
    ["Transaction reference", record.transactionReference],
    ["Deferred charge reference", record.deferredChargeReference],
    ["Installment reference", record.installmentReference],
    ["Installment due date (Cairo)", formatDate(record.installmentDueDate)],
  ].filter(([, value]) => value != null && value !== "") : [];

  const historyActions = [
    { id: record?.isReversed ? record.reversalRecordId : null, label: "View reversal record" },
    { id: record?.reversesRecordId, label: "View original record" },
  ].filter(({ id }) => id).map(({ id, label }) => ({
    label,
    primary: true,
    to: { ...backTo, pathname: `${backTo.pathname}/${encodeURIComponent(id)}` },
  }));

  return (
    <main className={`advisor-directory-page guc-redesigned-directory guc-attention-page eh-financial-detail${isAdministrator ? " admin-financial-record-detail" : ""}`}>
      <nav className="student-breadcrumbs" aria-label="Breadcrumb">
        <Link to={backTo}>Extra-Hours Financial Records</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Record Details</span>
      </nav>
      <AdvisorPageHeader eyebrow={isAdministrator ? "ADMINISTRATOR PORTAL" : ""} title="Financial Record Details" description="Extra-hours settlement" />

      {feedback && <p className="eh-financial-detail-panel" role="status">{feedback}</p>}
      {loading && (
        <FinancialDetailsSkeleton />
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {(error || needsVerification) && !loading && (
        <div>
          <Button type="button" variant="outline" onClick={refreshRecord}>Check record</Button>
        </div>
      )}

      {!loading && !error && record && (
        <div className="eh-financial-detail-layout">
          <div className="eh-financial-detail-stack">
            <section className="eh-financial-detail-panel" aria-labelledby="financial-student-heading">
              <h2 id="financial-student-heading">{record.student?.name ?? "Student details unavailable"}</h2>
              <FinancialFields rows={studentRows} />
            </section>

            {(record.isReversed || record.reversesRecordId) && (
              <section className="eh-financial-detail-panel eh-financial-detail-reversal space-y-2" aria-label="Reversal history">
                <h2>Reversal history</h2>
                {record.isReversed && (
                  <FinancialFields rows={[
                    ["Reversal type", formatLabel(record.reversalType)],
                    ["Reversed at (Cairo)", formatDate(record.reversedAt)],
                  ]} />
                )}
                {record.reversalReason && <p>Reason: {record.reversalReason}</p>}
                <DetailActionLinks actions={historyActions} />
              </section>
            )}

            {!record.isReversed && !record.reversesRecordId && (
              <section className="eh-financial-detail-panel eh-financial-detail-reversal space-y-2" aria-label="Reversal">
                <h2>Reversal</h2>
                {!canReverse && (
                  <p>{needsVerification
                    ? "Check the record to verify the last reversal attempt."
                    : record.reversalBlockedReason ?? "This record has no available reversal action."}</p>
                )}
                {canReverse && (
                  <AlertDialog open={confirmationOpen} onOpenChange={(open) => {
                    if (!reversing) setConfirmationOpen(open);
                  }}>
                    <AlertDialogTrigger render={<Button variant="destructive" />}>
                      {actionLabel}
                    </AlertDialogTrigger>
                    <AlertDialogContent className={isAdministrator ? "admin-confirm-dialog" : undefined}>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Confirm {actionLabel.toLowerCase()}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {recordAmount && `Amount: ${recordAmount}. `}
                          {isRefund
                            ? "The amount will be credited to the student's wallet."
                            : "The outstanding charge will be removed from the installment without crediting the wallet."}
                          {" Related extra hours and unapplied schedule additions will be revoked."}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <form onSubmit={confirmReversal} className="space-y-4">
                        <label className="grid gap-2">
                          <span>Reversal reason <span className="text-muted-foreground">(3–500 characters)</span></span>
                          <textarea className="rounded-md border bg-background p-2" required minLength={3} maxLength={500}
                            rows={3} value={reason} onChange={(event) => setReason(event.target.value)} disabled={reversing} />
                        </label>
                        <AlertDialogFooter>
                          <AlertDialogCancel disabled={reversing}>Keep record</AlertDialogCancel>
                          <Button type="submit" variant="destructive" data-confirm-submit={isAdministrator ? "danger" : undefined} disabled={reversing || trimmedReason.length < 3}>
                            {reversing ? "Submitting…" : actionLabel}
                          </Button>
                        </AlertDialogFooter>
                      </form>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </section>
            )}
          </div>

          <div className="eh-financial-detail-stack">
            <section className="eh-financial-detail-panel" aria-labelledby="financial-summary-heading">
              <div className="eh-financial-detail-summary">
                <h2 id="financial-summary-heading">Payment details</h2>
                <div className="eh-financial-detail-amount">
                  <span>Amount</span>
                  <strong>{recordAmount ?? "Unavailable"}</strong>
                </div>
              </div>
              <FinancialFields rows={paymentRows} className="eh-financial-detail-payment" />
            </section>

            {referenceRows.length > 0 && (
              <section className="eh-financial-detail-panel" aria-labelledby="financial-references-heading">
                <h2 id="financial-references-heading">References</h2>
                <FinancialFields rows={referenceRows} className="eh-financial-detail-references" />
              </section>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function FinancialFields({ rows, className = "" }) {
  return (
    <dl className={`eh-financial-detail-grid ${className}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="student-details-field">
          <dt>{label}</dt>
          <dd>{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function FinancialDetailsSkeleton() {
  const line = (width) => <span className="acl-skeleton-line acl-matched-cell" style={{ width }} />;
  const fields = (labels) => labels.map((label) => [label, line('16ch')]);
  return (
    <div className="eh-financial-detail-layout acl-matched-detail-skeleton" role="status" aria-busy="true" aria-label="Loading financial record">
      <span className="sr-only">Loading financial record…</span>
      <div className="eh-financial-detail-stack" aria-hidden="true">
        <section className="eh-financial-detail-panel">
          <h2>{line('18ch')}</h2>
          <FinancialFields rows={fields(['Student ID', 'Student email'])} />
        </section>
        <section className="eh-financial-detail-panel eh-financial-detail-reversal space-y-2">
          <h2>Reversal</h2>{line('90%')}{line('65%')}
        </section>
      </div>
      <div className="eh-financial-detail-stack" aria-hidden="true">
        <section className="eh-financial-detail-panel">
          <div className="eh-financial-detail-summary">
            <h2>Payment details</h2>
            <div className="eh-financial-detail-amount"><span>Amount</span><strong>{line('12ch')}</strong></div>
          </div>
          <FinancialFields rows={fields(['Request status', 'Financial status', 'Settlement', 'Record type', 'Date and time (Cairo)', 'Balance after'])} className="eh-financial-detail-payment" />
        </section>
        <section className="eh-financial-detail-panel">
          <h2>References</h2>
          <FinancialFields rows={fields(['Financial record ID', 'Extra-hours request number', 'Settlement code'])} className="eh-financial-detail-references" />
        </section>
      </div>
    </div>
  );
}
