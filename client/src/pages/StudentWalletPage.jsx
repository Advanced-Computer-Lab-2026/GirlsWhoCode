import "../components/Wallet/wallet-refinement.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, RotateCcw, WalletCards } from "lucide-react";
import { getMyWallet } from "../api/wallets.js";
import { getMyExtraHoursFinancialHistory } from "../api/extraHours.js";
import DirectorySearch from "../components/advising/DirectorySearch.jsx";
import DirectoryFilters from "../components/advising/DirectoryFilters.jsx";
import DirectorySort from "../components/advising/DirectorySort.jsx";
import AdvisorDirectoryPagination from "../components/advising/AdvisorDirectoryPagination.jsx";
import TableFinancialLedger, { walletLedgerColumns } from "../components/Wallet/FinancialLedger.jsx";
import MatchedTableSkeleton from "../components/shared/MatchedTableSkeleton.jsx";
import useViewportPageSize, { getEstimatedViewportPageSize } from "../features/shared/useViewportPageSize.js";
import { Button } from "../components/ui/button.jsx";

const SEARCH_DELAY_MS = 250;
const WALLET_ROW_HEIGHT = 90;
// Transaction and reference cells carry three text lines when loaded; four placeholder
// lines in the smaller skeleton line box give the same (typical) row height.
const walletSkeletonColumns = walletLedgerColumns.map((column) => (
  column.key === "recordType" || column.key === "reference" ? { ...column, skeletonLines: 4 } : column
));

const filterFields = [
  ["recordType", "Transaction type", "All transaction types"],
  ["settlementOption", "Settlement method", "All settlement methods"],
  ["status", "Status", "All statuses"],
  ["dateFrom", "From date (Cairo)"],
  ["dateTo", "To date (Cairo)"],
];

const filterOptions = {
  recordType: [
    { value: "PAYMENT_ATTEMPT", label: "Payment" },
    { value: "DEFERRED_CHARGE", label: "Deferred charge" },
    { value: "REFUND", label: "Refund" },
    { value: "DEFERRED_CHARGE_CANCELLATION", label: "Deferred charge cancellation" },
  ],
  settlementOption: [
    { value: "WALLET", label: "Wallet" },
    { value: "PAYMENT_GATEWAY", label: "Online payment" },
    { value: "NEXT_UNIVERSITY_INSTALLMENT", label: "Next university installment" },
  ],
  status: [
    { value: "SUCCEEDED", label: "Completed" },
    { value: "PENDING", label: "Pending" },
    { value: "FAILED", label: "Failed" },
    { value: "CANCELLED", label: "Cancelled" },
  ],
};

const sortOptions = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "amount-desc", label: "Amount: high to low" },
  { value: "amount-asc", label: "Amount: low to high" },
];

const formatMoney = (value) =>
  Number(value).toLocaleString("en-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function StudentWalletPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const recordType = params.get("recordType") ?? "";
  const status = params.get("status") ?? "";
  const settlementOption = params.get("settlementOption") ?? "";
  const fromDate = params.get("fromDate") ?? "";
  const toDate = params.get("toDate") ?? "";
  const sortSelection = `${params.get("sortBy") ?? "date"}-${params.get("sortOrder") ?? "desc"}`;
  const requestedPage = Number(params.get("page"));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000 ? requestedPage : 1;

  const [wallet, setWallet] = useState(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState("");
  const [walletReload, setWalletReload] = useState(0);
  const resultsRef = useRef(null);
  const [pageSize, setPageSize] = useState(() => getEstimatedViewportPageSize(WALLET_ROW_HEIGHT));
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [ledgerError, setLedgerError] = useState("");
  const [ledgerReload, setLedgerReload] = useState(0);
  const [loadedKey, setLoadedKey] = useState(null);

  const criteria = useMemo(() => ({ recordType, status, settlementOption, dateFrom: fromDate, dateTo: toDate }),
    [recordType, status, settlementOption, fromDate, toDate]);

  const queryKey = JSON.stringify([page, pageSize, search.trim(), recordType, status, settlementOption,
    fromDate, toDate, sortSelection, ledgerReload]);
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    const controller = new AbortController();
    setWalletLoading(true);
    setWalletError("");
    getMyWallet({ page: 1, limit: 1, signal: controller.signal })
      .then((response) => { if (!controller.signal.aborted) setWallet(response.data); })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setWallet(null);
          setWalletError(error.response?.data?.error?.message ?? "Unable to load your Wallet balance.");
        }
      })
      .finally(() => { if (!controller.signal.aborted) setWalletLoading(false); });
    return () => controller.abort();
  }, [walletReload]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLedgerError("");
      try {
        const [sortBy, sortOrder] = sortSelection.split("-");
        const response = await getMyExtraHoursFinancialHistory({
          page, pageSize, search: search.trim(), recordType,
          settlementOption, status, fromDate, toDate, sortBy, sortOrder,
        }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRecords(response.records ?? []);
        setPagination(response.pagination ?? null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setRecords([]);
        setPagination(null);
        setLedgerError(error.response?.data?.error?.message ?? error.message ?? "Unable to load financial history.");
      } finally {
        if (!controller.signal.aborted) setLoadedKey(queryKey);
      }
    }, SEARCH_DELAY_MS);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [queryKey, page, pageSize, search, recordType, settlementOption, status, fromDate, toDate, sortSelection]);

  function updateCriteria(action) {
    const next = new URLSearchParams(params);
    const updates = {
      searchEdited: { search: action.value },
      filtersApplied: {
        recordType: action.filters?.recordType, settlementOption: action.filters?.settlementOption,
        status: action.filters?.status, fromDate: action.filters?.dateFrom, toDate: action.filters?.dateTo,
      },
      criteriaCleared: { recordType: "", settlementOption: "", status: "", fromDate: "", toDate: "" },
    }[action.type];
    if (!updates) return;
    next.delete("page");
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  function changeSort(value) {
    const next = new URLSearchParams(params);
    const [sortBy, sortOrder] = value.split("-");
    next.set("sortBy", sortBy);
    next.set("sortOrder", sortOrder);
    next.delete("page");
    setParams(next, { replace: true });
  }

  const changePage = useCallback((nextPage) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set("page", String(nextPage));
      return next;
    }, { replace: true });
  }, [setParams]);

  // Estimate pagination before fetching to avoid repeated loading.
  // Recalculate only when the viewport changes.
  useViewportPageSize({ resultsRef, enabled: page === 1 && !loading && !ledgerError && records.length > 0,
    pageSize, setPageSize, setPage: changePage, estimatedRowHeight: WALLET_ROW_HEIGHT });

  return (
    <main className="advisor-directory-page guc-redesigned-directory wallet-page">
      <header className="wallet-header text-foreground">
        <div className="wallet-header__heading flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
            <WalletCards className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Wallet &amp; Payments</h1>
            <p className="text-sm text-muted-foreground">
              Your available balance and Extra Hours financial records.
            </p>
          </div>
        </div>
        <section className="wallet-balance" aria-label="Wallet balance">
          <p className="wallet-balance__label">Available balance</p>
          {walletLoading ? (
            // Same line box as the loaded amount, so the header keeps its height.
            <p role="status" className="wallet-balance__amount">
              <span className="sr-only">Loading balance…</span>
              <span className="acl-skeleton-line acl-matched-cell" style={{ width: '4.5em' }} aria-hidden="true" />
            </p>
          ) : walletError ? (
            <div role="alert" className="mt-2 flex flex-wrap items-center justify-end gap-3 text-destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <span>{walletError}</span>
              <Button size="sm" variant="outline" onClick={() => setWalletReload((value) => value + 1)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Retry
              </Button>
            </div>
          ) : (
            wallet?.balance == null || !Number.isFinite(Number(wallet.balance)) ? (
              <p role="status" className="text-sm text-muted-foreground">Balance unavailable</p>
            ) : (
              <p className="wallet-balance__amount">
                {formatMoney(wallet.balance)} <span className="wallet-balance__currency">EGP</span>
              </p>
            )
          )}
        </section>
      </header>

      
        

        <section className="guc-directory-controls guc-directory-filter-panel" aria-label="Search and filter Wallet records">
          <div className="guc-directory-toolbar flex-wrap">
          <DirectorySearch
            id="wallet-history"
            state={{ searchInput: search }}
            dispatch={updateCriteria}
            maxLength={100}
            placeholder="Search transaction or request reference"
            ariaLabel="Search your financial records"
          />
          <DirectoryFilters
            id="wallet-history"
            state={{ criteria }}
            dispatch={updateCriteria}
            fields={filterFields}
            options={filterOptions}
            restrictDateRange={false}
          />
          <DirectorySort value={sortSelection} onChange={changeSort} options={sortOptions} />
        </div>
        </section>

        <section className="wallet-history--refined" aria-label="Financial history">


        {loading && <MatchedTableSkeleton columns={walletSkeletonColumns} rows={pageSize}
          loadingLabel="Loading Wallet financial history" tableClassName="wallet-financial-history-table"
          scrollClassName="acl-directory-table-scroll" />}
        {!loading && ledgerError && (
          <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 p-4">
            <span className="text-destructive">{ledgerError}</span>
            <Button size="sm" variant="outline" onClick={() => setLedgerReload((value) => value + 1)}>Try again</Button>
          </div>
        )}
        {!loading && !ledgerError && (
          <section ref={resultsRef} className="guc-directory-results acl-directory-sheet" aria-label="Wallet financial records">
            <div className="acl-directory-table-scroll">
              <TableFinancialLedger records={records} />
            </div>
            {pagination?.total > 0 && (
              <AdvisorDirectoryPagination
                page={pagination.page}
                pageSize={pagination.pageSize}
                total={pagination.total}
                itemLabel="records"
                ariaLabel="Wallet financial history pages"
                onPageChange={changePage}
              />
            )}
          </section>
        )}
      </section>
    </main>
  );
}
