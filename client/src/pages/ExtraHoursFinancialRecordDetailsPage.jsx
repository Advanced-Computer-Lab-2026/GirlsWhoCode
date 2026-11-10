import {
  RequestHeader,
} from "../features/extra-hours/ExtraHoursUI.jsx";

import {
  buttonVariants,
} from "../components/ui/button-variants.js";

import "../features/extra-hours/extra-hours.css";

import {
  useEffect,
  useState,
} from "react";

import {
  useParams,
} from "react-router-dom";

import {
  getExtraHoursFinancialRecordDetails,
  reverseExtraHoursFinancialRecord,
} from "../api/extraHours.js";

export default function ExtraHoursFinancialRecordDetailsPage() {
  const { recordId } = useParams();

  const [record, setRecord] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [reason, setReason] =
    useState("");

  const [reversing, setReversing] =
    useState(false);

  const [reversalError, setReversalError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  async function loadRecord() {
    try {
      setLoading(true);
      setError("");

      const result =
        await getExtraHoursFinancialRecordDetails(
          recordId,
        );

      setRecord(result);
    } catch (err) {
      setError(
        err.message ??
          "Failed to load financial record details.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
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

    load();

    return () => {
      cancelled = true;
    };
  }, [recordId]);

  const formatDate = (value) => {
    if (!value) {
      return "—";
    }

    return new Date(
      value,
    ).toLocaleString();
  };

  const formatMoney = (value) => {
    if (value == null) {
      return "—";
    }

    return `${Number(
      value,
    ).toLocaleString()} EGP`;
  };

  const reversible =
    record?.status === "SUCCEEDED" &&
    !record?.isReversed &&
    (
      record?.recordType ===
        "PAYMENT_ATTEMPT" ||
      record?.recordType ===
        "DEFERRED_CHARGE"
    );

  async function handleReverse(event) {
    event.preventDefault();

    const trimmedReason =
      reason.trim();

    if (trimmedReason.length < 3) {
      setReversalError(
        "Please enter a reversal reason of at least 3 characters.",
      );

      return;
    }

    try {
      setReversing(true);
      setReversalError("");
      setSuccess("");

      const result =
        await reverseExtraHoursFinancialRecord(
          recordId,
          trimmedReason,
        );

      if (
        result.action === "REFUND"
      ) {
        setSuccess(
          `Refund completed successfully. ${formatMoney(
            result.amount,
          )} was credited to the student's wallet.`,
        );
      } else {
        setSuccess(
          "Deferred charge cancelled successfully.",
        );
      }

      setReason("");

      await loadRecord();
    } catch (err) {
      setReversalError(
        err.message ??
          "Failed to reverse financial action.",
      );
    } finally {
      setReversing(false);
    }
  }

  if (loading) {
    return (
      <main className="extra-hours eh-financial space-y-4">
        <p>
          Loading financial record details...
        </p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="extra-hours eh-financial space-y-4">
        <div
          style={{
            padding: "1rem",
            border:
              "1px solid var(--destructive)",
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
        <p>
          Financial record not found.
        </p>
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
        <RequestHeader
          title="Financial Record Details"
          subtitle="View the complete details of this extra-hours financial record."
        />

        <div
          style={{
            marginTop: "1.5rem",
            border:
              "1px solid var(--border)",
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
            value={
              record.student?.name
            }
          />

          <DetailRow
            label="Student Email"
            value={
              record.student?.email
            }
          />

          <DetailRow
            label="Student Number"
            value={
              record.student
                ?.studentNumber
            }
          />

          <DetailRow
            label="Extra-Hours Request ID"
            value={
              record.extraHoursRequestId
            }
          />

          <DetailRow
            label="Record Type"
            value={
              record.recordType
            }
          />

          <DetailRow
            label="Status"
            value={
              record.status
            }
          />

          <DetailRow
            label="Settlement Option"
            value={
              record.settlementOption
            }
          />

          <DetailRow
            label="Amount"
            value={formatMoney(
              record.amount,
            )}
          />

          <DetailRow
            label="Transaction Reference"
            value={
              record.transactionReference
            }
          />

          <DetailRow
            label="Deferred Charge Reference"
            value={
              record.deferredChargeReference
            }
          />

          <DetailRow
            label="Installment Reference"
            value={
              record.installmentReference
            }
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
              record.balanceAfter ==
              null
                ? "—"
                : formatMoney(
                    record.balanceAfter,
                  )
            }
          />

          <DetailRow
            label="Reverses Record ID"
            value={
              record.reversesRecordId
            }
          />

          <DetailRow
            label="Already Reversed"
            value={
              record.isReversed
                ? "Yes"
                : "No"
            }
          />

          <DetailRow
            label="Reversal Record ID"
            value={
              record.reversalRecordId
            }
          />

          <DetailRow
            label="Reversal Type"
            value={
              record.reversalType
            }
          />

          <DetailRow
            label="Reversed At"
            value={formatDate(
              record.reversedAt,
            )}
          />

          <DetailRow
            label="Occurred At"
            value={formatDate(
              record.occurredAt,
            )}
          />
        </div>

        {reversible && (
          <form
            onSubmit={handleReverse}
            style={{
              marginTop: "1.5rem",
              padding: "1.25rem",
              border:
                "1px solid var(--border)",
              borderRadius: "10px",
            }}
          >
            <h3
              style={{
                marginTop: 0,
                marginBottom:
                  "0.5rem",
              }}
            >
              Reverse Financial Action
            </h3>

            <p
              style={{
                marginTop: 0,
                color:
                  "var(--muted-foreground)",
              }}
            >
              {record.recordType ===
              "PAYMENT_ATTEMPT"
                ? "Refund this payment to the student's wallet."
                : "Cancel this outstanding deferred charge."}
            </p>

            <label
              style={{
                display: "grid",
                gap: "0.5rem",
              }}
            >
              <span>
                Reversal reason
              </span>

              <textarea
                value={reason}
                onChange={(event) =>
                  setReason(
                    event.target.value,
                  )
                }
                maxLength={500}
                rows={4}
                placeholder="Enter the reason for reversing this financial action"
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  border:
                    "1px solid var(--border)",
                  borderRadius:
                    "8px",
                  boxSizing:
                    "border-box",
                  background:
                    "var(--card)",
                  color:
                    "var(--foreground)",
                  resize:
                    "vertical",
                }}
              />
            </label>

            {reversalError && (
              <div
                style={{
                  marginTop:
                    "0.75rem",
                  padding:
                    "0.75rem",
                  border:
                    "1px solid var(--destructive)",
                  borderRadius:
                    "8px",
                }}
              >
                {reversalError}
              </div>
            )}

            <button
              type="submit"
              disabled={
                reversing ||
                reason.trim()
                  .length < 3
              }
              className={buttonVariants({
                variant:
                  "destructive",
              })}
              style={{
                marginTop: "1rem",
              }}
            >
              {reversing
                ? "Processing..."
                : record.recordType ===
                    "PAYMENT_ATTEMPT"
                  ? "Refund Payment"
                  : "Cancel Deferred Charge"}
            </button>
          </form>
        )}

        {record.isReversed && (
          <div
            style={{
              marginTop: "1.5rem",
              padding: "1rem",
              border:
                "1px solid var(--border)",
              borderRadius: "8px",
            }}
          >
            This financial action has already been reversed.
          </div>
        )}

        {success && (
          <div
            style={{
              marginTop: "1.5rem",
              padding: "1rem",
              border:
                "1px solid var(--border)",
              borderRadius: "8px",
            }}
          >
            {success}
          </div>
        )}
      </div>
    </main>
  );
}

function DetailRow({
  label,
  value,
}) {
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