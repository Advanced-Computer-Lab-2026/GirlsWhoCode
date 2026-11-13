import {
  RequestBadge,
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
  Link,
} from "react-router-dom";

import {
  exportExtraHoursFinancialRecords,
  getAllExtraHoursFinancialRecords,
} from "../api/extraHours.js";

export default function ExtraHoursFinancialRecordsPage() {
  const [records, setRecords] =
    useState([]);

  const [pagination, setPagination] =
    useState(null);

  const [page, setPage] =
    useState(1);

  const [searchInput, setSearchInput] =
    useState("");

  const [search, setSearch] =
    useState("");

  const [fromDateInput, setFromDateInput] =
    useState("");

  const [toDateInput, setToDateInput] =
    useState("");

  const [settlementInput, setSettlementInput] =
    useState("");

  const [statusInput, setStatusInput] =
    useState("");

  const [fromDate, setFromDate] =
    useState("");

  const [toDate, setToDate] =
    useState("");

  const [settlementOption, setSettlementOption] =
    useState("");

  const [status, setStatus] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [exporting, setExporting] =
    useState(false);

  const [exportError, setExportError] =
    useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRecords() {
      try {
        setLoading(true);
        setError("");

        const result =
          await getAllExtraHoursFinancialRecords({
            page,
            pageSize: 20,
            search,
            fromDate,
            toDate,
            settlementOption,
            status,
          });

        if (cancelled) {
          return;
        }

        setRecords(
          result.records ?? [],
        );

        setPagination(
          result.pagination ?? null,
        );
      } catch (err) {
        if (cancelled) {
          return;
        }

        setError(
          err.message ??
            "Failed to load extra-hours financial records.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadRecords();

    return () => {
      cancelled = true;
    };
  }, [
    page,
    search,
    fromDate,
    toDate,
    settlementOption,
    status,
  ]);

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

  const applyFilters = (event) => {
    event.preventDefault();

    setPage(1);

    setSearch(
      searchInput.trim(),
    );

    setFromDate(
      fromDateInput,
    );

    setToDate(
      toDateInput,
    );

    setSettlementOption(
      settlementInput,
    );

    setStatus(
      statusInput,
    );
  };

  const clearFilters = () => {
    setSearchInput("");
    setFromDateInput("");
    setToDateInput("");
    setSettlementInput("");
    setStatusInput("");

    setSearch("");
    setFromDate("");
    setToDate("");
    setSettlementOption("");
    setStatus("");

    setPage(1);
  };

  async function handleExport() {
    try {
      setExporting(true);
      setExportError("");

      await exportExtraHoursFinancialRecords({
        search,
        fromDate,
        toDate,
        settlementOption,
        status,
      });
    } catch (err) {
      setExportError(
        err.message ??
          "Failed to export extra-hours financial records.",
      );
    } finally {
      setExporting(false);
    }
  }

  const hasActiveFilters =
    search ||
    fromDate ||
    toDate ||
    settlementOption ||
    status ||
    searchInput ||
    fromDateInput ||
    toDateInput ||
    settlementInput ||
    statusInput;

  return (
    <main className="extra-hours eh-financial space-y-4">
      <div
        style={{
          maxWidth: "1400px",
          margin: "0 auto",
        }}
      >
        <RequestHeader
          title="Extra-Hours Financial Records"
          subtitle="View extra-hours payment, deferred-charge, refund, and cancellation records for all students."
        />

        <form
          onSubmit={applyFilters}
          style={{
            marginTop: "1.5rem",
            marginBottom: "1.5rem",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
              gap: "0.75rem",
            }}
          >
            <label className="eh-filter-field">
              <span>
                Search student, request or reference
              </span>

              <input
                type="text"
                aria-label="Search student, request or reference"
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(
                    event.target.value,
                  )
                }
                placeholder="Search student / request / reference"
                style={inputStyle}
              />
            </label>

            <label className="eh-filter-field">
              <span>From date</span>

              <input
                type="date"
                aria-label="From date"
                value={fromDateInput}
                onChange={(event) =>
                  setFromDateInput(
                    event.target.value,
                  )
                }
                style={inputStyle}
              />
            </label>

            <label className="eh-filter-field">
              <span>To date</span>

              <input
                type="date"
                aria-label="To date"
                value={toDateInput}
                onChange={(event) =>
                  setToDateInput(
                    event.target.value,
                  )
                }
                style={inputStyle}
              />
            </label>

            <label className="eh-filter-field">
              <span>
                Settlement option
              </span>

              <select
                aria-label="Settlement option"
                value={settlementInput}
                onChange={(event) =>
                  setSettlementInput(
                    event.target.value,
                  )
                }
                style={inputStyle}
              >
                <option value="">
                  All settlement options
                </option>

                <option value="WALLET">
                  Wallet
                </option>

                <option value="PAYMENT_GATEWAY">
                  Payment Gateway
                </option>

                <option value="DEFERRED_CHARGE">
                  Deferred Charge
                </option>
              </select>
            </label>

            <label className="eh-filter-field">
              <span>
                Financial status
              </span>

              <select
                aria-label="Financial status"
                value={statusInput}
                onChange={(event) =>
                  setStatusInput(
                    event.target.value,
                  )
                }
                style={inputStyle}
              >
                <option value="">
                  All statuses
                </option>

                <option value="PENDING">
                  Pending
                </option>

                <option value="SUCCEEDED">
                  Succeeded
                </option>

                <option value="FAILED">
                  Failed
                </option>

                <option value="CANCELLED">
                  Cancelled
                </option>
              </select>
            </label>
          </div>

          <div
            style={{
              display: "flex",
              gap: "0.75rem",
              marginTop: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <button
              className={buttonVariants({
                variant: "outline",
              })}
              type="submit"
            >
              Apply Filters
            </button>

            {hasActiveFilters && (
              <button
                className={buttonVariants({
                  variant: "outline",
                })}
                type="button"
                onClick={clearFilters}
              >
                Clear
              </button>
            )}

            <button
              className={buttonVariants({
                variant: "outline",
              })}
              type="button"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting
                ? "Exporting..."
                : "Export CSV"}
            </button>
          </div>
        </form>

        {exportError && (
          <div
            style={{
              padding: "1rem",
              marginBottom: "1rem",
              border:
                "1px solid var(--destructive)",
              borderRadius: "8px",
            }}
          >
            {exportError}
          </div>
        )}

        {loading && (
          <p>
            Loading financial records...
          </p>
        )}

        {!loading && error && (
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
        )}

        {!loading &&
          !error &&
          records.length === 0 && (
            <p>
              No extra-hours financial records found.
            </p>
          )}

        {!loading &&
          !error &&
          records.length > 0 && (
            <div
              className="eh-financial-table"
              style={{
                overflowX: "auto",
                marginTop: "1.5rem",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse:
                    "collapse",
                }}
              >
                <thead>
                  <tr>
                    <th style={headerStyle}>
                      Date
                    </th>

                    <th style={headerStyle}>
                      Student
                    </th>

                    <th style={headerStyle}>
                      Student Number
                    </th>

                    <th style={headerStyle}>
                      Request ID
                    </th>

                    <th style={headerStyle}>
                      Type
                    </th>

                    <th style={headerStyle}>
                      Status
                    </th>

                    <th style={headerStyle}>
                      Settlement
                    </th>

                    <th style={headerStyle}>
                      Amount
                    </th>

                    <th style={headerStyle}>
                      Transaction Reference
                    </th>

                    <th style={headerStyle}>
                      Deferred Charge Reference
                    </th>

                    <th style={headerStyle}>
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {records.map(
                    (record) => (
                      <tr key={record.id}>
                        <td style={cellStyle}>
                          {formatDate(
                            record.occurredAt,
                          )}
                        </td>

                        <td style={cellStyle}>
                          <div>
                            {record.student
                              ?.name ??
                              "—"}
                          </div>

                          <small>
                            {record.student
                              ?.email ??
                              "—"}
                          </small>
                        </td>

                        <td style={cellStyle}>
                          {record.student
                            ?.studentNumber ??
                            "—"}
                        </td>

                        <td style={cellStyle}>
                          {record.extraHoursRequestId ??
                            "—"}
                        </td>

                        <td style={cellStyle}>
                          {record.recordType}
                        </td>

                        <td style={cellStyle}>
                          <RequestBadge
                            value={
                              record.status?.toLowerCase()
                            }
                          />
                        </td>

                        <td style={cellStyle}>
                          {record.settlementOption ??
                            "—"}
                        </td>

                        <td style={cellStyle}>
                          {formatMoney(
                            record.amount,
                          )}
                        </td>

                        <td style={cellStyle}>
                          {record.transactionReference ??
                            "—"}
                        </td>

                        <td style={cellStyle}>
                          {record.deferredChargeReference ??
                            "—"}
                        </td>

                        <td style={cellStyle}>
                          <Link
                            className={buttonVariants({
                              variant:
                                "outline",
                              size: "sm",
                            })}
                            to={
                              window.location.pathname.startsWith(
                                "/admin",
                              )
                                ? `/admin/extra-hours-financial-records/${record.id}`
                                : `/coordinator/extra-hours-financial-records/${record.id}`
                            }
                          >
                            View Details
                          </Link>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>

              {pagination &&
                pagination.totalPages >
                  1 && (
                  <div
                    style={{
                      display:
                        "flex",
                      gap: "1rem",
                      alignItems:
                        "center",
                      marginTop:
                        "1.5rem",
                    }}
                  >
                    <button
                      className={buttonVariants({
                        variant:
                          "outline",
                      })}
                      type="button"
                      disabled={
                        page <= 1
                      }
                      onClick={() =>
                        setPage(
                          (current) =>
                            Math.max(
                              1,
                              current -
                                1,
                            ),
                        )
                      }
                    >
                      Previous
                    </button>

                    <span>
                      Page{" "}
                      {pagination.page}{" "}
                      of{" "}
                      {
                        pagination.totalPages
                      }
                    </span>

                    <button
                      className={buttonVariants({
                        variant:
                          "outline",
                      })}
                      type="button"
                      disabled={
                        page >=
                        pagination.totalPages
                      }
                      onClick={() =>
                        setPage(
                          (current) =>
                            current +
                            1,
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

const inputStyle = {
  width: "100%",
  padding: "0.75rem",
  border:
    "1px solid var(--border)",
  borderRadius: "8px",
  boxSizing: "border-box",
  background: "var(--card)",
  color: "var(--foreground)",
};

const headerStyle = {
  textAlign: "left",
  padding: "0.75rem",
  borderBottom:
    "1px solid var(--border)",
};

const cellStyle = {
  padding: "0.75rem",
  borderBottom:
    "1px solid var(--border)",
  verticalAlign: "top",
  color: "var(--foreground)",
};