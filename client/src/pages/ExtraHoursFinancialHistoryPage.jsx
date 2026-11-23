import { RequestHeader, RequestBadge } from '../features/extra-hours/ExtraHoursUI.jsx';
import { TableSkeleton } from '../components/shared/ApprovedSkeletons.jsx';
import { buttonVariants } from '../components/ui/button-variants.js';
import { useEffect, useState } from "react";

import { getMyExtraHoursFinancialHistory } from "../api/extraHours.js";

export default function ExtraHoursFinancialHistoryPage() {
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      try {
        setLoading(true);
        setError("");

        const result =
          await getMyExtraHoursFinancialHistory({
            page,
            pageSize: 10,
          });

        if (cancelled) {
          return;
        }

        setRecords(result.records ?? []);
        setPagination(result.pagination ?? null);
      } catch (err) {
        if (cancelled) {
          return;
        }

        setError(
          err.message ??
            "Failed to load extra-hours financial history.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [page]);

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

  return (
    <main className="extra-hours eh-financial space-y-4">
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
        }}
      >
        <RequestHeader title="Extra-Hours Financial History" subtitle="View your extra-hours payments, deferred charges, refunds, and cancellations." />

        {loading && <TableSkeleton loadingLabel="Loading financial history" columns={["Date", "Request", "Amount", "Settlement status"]} rows={4} showPagination={false} />}

        {!loading && error && (
          <div
            style={{
              padding: "1rem",
              border: "1px solid var(--destructive)",
              borderRadius: "8px",
            }}
          >
            {error}
          </div>
        )}

        {!loading &&
          !error &&
          records.length === 0 && (
            <p>No extra-hours financial records found.</p>
          )}

        {!loading &&
          !error &&
          records.length > 0 && (
            <div className="eh-financial-table"
              style={{
                overflowX: "auto",
                marginTop: "1.5rem",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                }}
              >
                <thead>
                  <tr>
                    <th style={headerStyle}>Date</th>
                    <th style={headerStyle}>Type</th>
                    <th style={headerStyle}>Status</th>
                    <th style={headerStyle}>
                      Settlement
                    </th>
                    <th style={headerStyle}>Amount</th>
                    <th style={headerStyle}>
                      Transaction Reference
                    </th>
                    <th style={headerStyle}>
                      Deferred Charge Reference
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td style={cellStyle}>
                        {formatDate(record.occurredAt)}
                      </td>

                      <td style={cellStyle}>
                        {record.recordType}
                      </td>

                      <td style={cellStyle}>
                        <RequestBadge value={record.status?.toLowerCase()} />
                      </td>

                      <td style={cellStyle}>
                        {record.settlementOption ?? "—"}
                      </td>

                      <td style={cellStyle}>
                        {formatMoney(record.amount)}
                      </td>

                      <td style={cellStyle}>
                        {record.transactionReference ??
                          "—"}
                      </td>

                      <td style={cellStyle}>
                        {record.deferredChargeReference ??
                          "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {pagination &&
                pagination.totalPages > 1 && (
                  <div
                    style={{
                      display: "flex",
                      gap: "1rem",
                      alignItems: "center",
                      marginTop: "1.5rem",
                    }}
                  >
                    <button className={buttonVariants({ variant: 'outline' })}
                      type="button"
                      disabled={page <= 1}
                      onClick={() =>
                        setPage((current) =>
                          Math.max(1, current - 1),
                        )
                      }
                    >
                      Previous
                    </button>

                    <span>
                      Page {pagination.page} of{" "}
                      {pagination.totalPages}
                    </span>

                    <button className={buttonVariants({ variant: 'outline' })}
                      type="button"
                      disabled={
                        page >= pagination.totalPages
                      }
                      onClick={() =>
                        setPage((current) =>
                          current + 1,
                        )
                      }
                    >
                      Next
                    </button>
                  </div>
                )}
            </div>
          )}
      </div>
    </main>
  );
}

const headerStyle = {
  textAlign: "left",
  padding: "0.75rem",
  borderBottom: "1px solid var(--border)",
};

const cellStyle = {
  padding: "0.75rem",
  borderBottom: "1px solid var(--border)",
  verticalAlign: "top",
  color: "var(--foreground)",
};