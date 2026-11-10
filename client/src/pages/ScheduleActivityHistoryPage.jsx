
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { Button } from "@/components/ui/button";

import {
  getScheduleActivityHistory,
  getStudentScheduleActivityHistory,
} from "../api/scheduleActivityHistory.js";

import { exportScheduleActivityHistory } from "../features/schedule-activity-history/exportScheduleActivityHistory.js";
import ScheduleActivityHistoryTable from "../components/ScheduleActivityHistoryTable.jsx";

export default function ScheduleActivityHistoryPage({
  studentId: studentIdProp,
  embedded = false,
}) {
  const params = useParams();
  const studentId = studentIdProp ?? params.studentId;
  const isStudentHistory = Boolean(studentId);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reloadKey, setReloadKey] = useState(0);

  const requestKey = JSON.stringify([studentId, action, dateFrom, dateTo, search, page, pageSize, reloadKey]);
  const [loadedRequestKey, setLoadedRequestKey] = useState(null);
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      setStatus("loading");
      setError("");

      if (dateFrom && dateTo && dateFrom > dateTo) {
        setEntries([]);
        setMeta(null);
        setError("From date must not be after To date.");
        setStatus("error");
        return;
      }
      const filters = { page, pageSize, action, dateFrom, dateTo, search };

      try {
        const result = isStudentHistory
          ? await getStudentScheduleActivityHistory(
              studentId,
              filters,
              { signal: controller.signal },
            )
          : await getScheduleActivityHistory(
              filters,
              { signal: controller.signal },
            );

        if (controller.signal.aborted) return;

        setLoadedRequestKey(requestKey);
        setEntries(result.data ?? []);
        setMeta(result.meta ?? null);
        setStatus("success");
      } catch (requestError) {
        if (controller.signal.aborted) return;

        setEntries([]);
        setMeta(null);
        setError(
          requestError.response?.data?.error?.message ??
            requestError.message ??
            "Unable to load schedule history.",
        );
        setStatus("error");
      }
    }

    loadHistory();

    return () => controller.abort();
  }, [studentId, isStudentHistory, action, dateFrom, dateTo, search, page, pageSize, reloadKey, requestKey]);

  const inputClass =
    "rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-xl font-semibold">
              Schedule Activity History
            </h2>
          ) : (
            <h1 className="text-3xl font-semibold tracking-tight">
              Schedule Activity History
            </h1>
          )}

          <p className="mt-1 text-sm text-muted-foreground">
            {isStudentHistory
              ? "Processing and reopening history for this advising student."
              : "Processing and reopening history for all advising students."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={status !== "success" || loadedRequestKey !== requestKey || entries.length === 0}
            onClick={() => exportScheduleActivityHistory(entries)}
          >
            Export current page
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Refresh
          </Button>
        </div>
      </div>

      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault(); setSearch(searchInput.trim()); setPage(1);
      }}>
        <label className="flex min-w-64 flex-1 flex-col gap-2 text-sm font-medium">
          Search by student ID, staff name or GUC email
          <input type="search" maxLength={200} className={inputClass}
            value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
        <Button type="submit">Search</Button>
        <Button type="button" variant="outline" onClick={() => {
          setSearchInput(""); setSearch(""); setDateFrom(""); setDateTo(""); setAction(""); setPage(1);
        }}>Clear filters</Button>
      </form>

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-card p-4">
        <label className="flex flex-col gap-2 text-sm font-medium">
          From date (Cairo)
          <input type="date" className={inputClass} value={dateFrom}
            max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium">
          To date (Cairo, inclusive)
          <input type="date" className={inputClass} value={dateTo}
            min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
        </label>
        <div className="space-y-2">
          <label
            htmlFor={`history-action-${embedded ? "embedded" : "page"}`}
            className="block text-sm font-medium"
          >
            Action
          </label>

          <select
            id={`history-action-${embedded ? "embedded" : "page"}`}
            className={inputClass}
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All actions</option>
            <option value="PROCESSED">Processed</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`history-size-${embedded ? "embedded" : "page"}`}
            className="block text-sm font-medium"
          >
            Rows per page
          </label>

          <select
            id={`history-size-${embedded ? "embedded" : "page"}`}
            className={inputClass}
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border p-4">
          <p className="text-sm text-muted-foreground">
            {status === "success"
              ? `${meta?.total ?? 0} history entries`
              : "Schedule activity records"}
          </p>
        </div>

        {status === "loading" && (
          <p role="status" className="p-8 text-center text-muted-foreground">
            Loading history...
          </p>
        )}

        {status === "error" && (
          <div role="alert" className="p-6">
            <p className="text-sm text-destructive">{error}</p>

            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Try Again
            </Button>
          </div>
        )}

        {status === "success" && (
          <>
            <ScheduleActivityHistoryTable entries={entries} />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <p className="text-sm text-muted-foreground">
                Page {meta?.page ?? page} of{" "}
                {Math.max(meta?.totalPages ?? 0, 1)}
              </p>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() =>
                    setPage((current) => Math.max(1, current - 1))
                  }
                >
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= (meta?.totalPages ?? 0)}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
