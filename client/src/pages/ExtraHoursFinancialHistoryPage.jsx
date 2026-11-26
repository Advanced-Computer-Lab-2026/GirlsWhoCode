import { RequestHeader, RequestBadge } from '../features/extra-hours/ExtraHoursUI.jsx';
import MatchedTableSkeleton from '../components/shared/MatchedTableSkeleton.jsx';
import TableWithoutCheckboxes from '../components/advising/TableWithoutCheckboxes.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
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

  const columns = [
    { key: "occurredAt", label: "Date", render: record => formatDate(record.occurredAt) },
    { key: "recordType", label: "Type", render: record => record.recordType },
    { key: "status", label: "Status", render: record => <RequestBadge value={record.status?.toLowerCase()} /> },
    { key: "settlementOption", label: "Settlement", render: record => record.settlementOption ?? "—" },
    { key: "amount", label: "Amount", render: record => formatMoney(record.amount) },
    { key: "transactionReference", label: "Transaction Reference", render: record => record.transactionReference ?? "—" },
    { key: "deferredChargeReference", label: "Deferred Charge Reference", render: record => record.deferredChargeReference ?? "—" },
  ];

  return (
    <main className="extra-hours eh-financial space-y-4">
      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
        }}
      >
        <RequestHeader title="Extra-Hours Financial History" subtitle="View your extra-hours payments, deferred charges, refunds, and cancellations." />

        {loading && <MatchedTableSkeleton loadingLabel="Loading financial history" columns={columns} rows={6} scrollClassName="acl-directory-table-scroll" />}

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

        {!loading && !error && (
          <section className="guc-directory-results acl-directory-sheet" aria-label="Extra Hours financial history">
            <div className="acl-directory-table-scroll">
              <TableWithoutCheckboxes columns={columns} rows={records}
                emptyMessage="No extra-hours financial records found."
                scrollLabel="Financial history — scroll horizontally to see all columns" />
            </div>
            {pagination?.total > 0 && <AdvisorDirectoryPagination
              page={pagination.page} pageSize={pagination.pageSize ?? 10}
              total={pagination.total} itemLabel="records"
              ariaLabel="Financial history pages" onPageChange={setPage} />}
          </section>
        )}
      </div>
    </main>
  );
}
