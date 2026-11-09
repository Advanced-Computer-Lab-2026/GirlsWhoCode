import { RequestHeader } from '../features/extra-hours/ExtraHoursUI.jsx';
import '../features/extra-hours/extra-hours.css';
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { getExtraHoursFinancialRecordDetails } from "../api/extraHours.js";

export default function ExtraHoursFinancialRecordDetailsPage() {
  const { recordId } = useParams();

  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRecord() {
      try {
        setLoading(true);
        setError("");

        const result =
          await getExtraHoursFinancialRecordDetails(
            recordId,
          );

        if (cancelled) {
          return;
        }

        setRecord(result);
      } catch (err) {
        if (cancelled) {
          return;
        }

        setError(
          err.message ??
            "Failed to load financial record details.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      cancelled = true;
    };
  }, [recordId]);

  const formatDate = (value) => {
    if (!value) {
      return "—";
    }

    return new Date(value).toLocaleString();
  };

  const formatMoney = (value) => {
    if (value == null) {
      return "—";
    }

    return `${Number(value).toLocaleString()} EGP`;
  };

  if (loading) {
    return (
      <main className="extra-hours eh-financial space-y-4">
        <p>Loading financial record details...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="extra-hours eh-financial space-y-4">
        <div
          style={{
            padding: "1rem",
            border: "1px solid var(--destructive)",
            borderRadius: "8px",
          }}
        >
          {error}
        </div>
      </main>
    );
  }

  if (!record) {
    return (
      <main className="extra-hours eh-financial space-y-4">
        <p>Financial record not found.</p>
      </main>
    );
  }

  return (
    <main className="extra-hours eh-financial space-y-4">
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
        }}
      >
        <RequestHeader title="Financial Record Details" subtitle="View the complete details of this extra-hours financial record." />

        <div
          style={{
            marginTop: "1.5rem",
            border: "1px solid var(--border)",
            borderRadius: "10px",
            overflow: "hidden",
          }}
        >
          <DetailRow
            label="Record ID"
            value={record.id}
          />

          <DetailRow
            label="Student Name"
            value={record.student?.name}
          />

          <DetailRow
            label="Student Email"
            value={record.student?.email}
          />

          <DetailRow
            label="Student Number"
            value={record.student?.studentNumber}
          />

          <DetailRow
            label="Extra-Hours Request ID"
            value={record.extraHoursRequestId}
          />

          <DetailRow
            label="Record Type"
            value={record.recordType}
          />

          <DetailRow
            label="Status"
            value={record.status}
          />

          <DetailRow
            label="Settlement Option"
            value={record.settlementOption}
          />

          <DetailRow
            label="Amount"
            value={formatMoney(record.amount)}
          />

          <DetailRow
            label="Transaction Reference"
            value={record.transactionReference}
          />

          <DetailRow
            label="Deferred Charge Reference"
            value={record.deferredChargeReference}
          />

          <DetailRow
            label="Installment Reference"
            value={record.installmentReference}
          />

          <DetailRow
            label="Installment Due Date"
            value={formatDate(
              record.installmentDueDate,
            )}
          />

          <DetailRow
            label="Balance After"
            value={
              record.balanceAfter == null
                ? "—"
                : formatMoney(record.balanceAfter)
            }
          />

          <DetailRow
            label="Reverses Record ID"
            value={record.reversesRecordId}
          />

          <DetailRow
            label="Occurred At"
            value={formatDate(record.occurredAt)}
          />
        </div>
      </div>
    </main>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="eh-detail-row">
      <strong>{label}</strong>

      <span>
        {value === null ||
        value === undefined ||
        value === ""
          ? "—"
          : value}
      </span>
    </div>
  );
}