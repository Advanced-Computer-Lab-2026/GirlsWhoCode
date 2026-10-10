import { useEffect, useState, lazy, Suspense } from 'react';
import { WalletCards, AlertCircle, RotateCcw } from 'lucide-react';
import { getMyWallet } from '../api/wallets.js';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent } from '../components/ui/card.jsx';
import { Badge } from '../components/ui/badge.jsx';
import PageLoadingFallback from '../components/shared/PageLoadingFallback.jsx';

const WalletTransactionsTable = lazy(() =>
  import('../components/Wallet/WalletTransactionsTable.jsx').then((module) => ({
    default: module.WalletTransactionsTable,
  }))
);

const formatMoney = (amount) =>
  new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
  }).format(amount ?? 0);

export function StudentWalletPage() {
  const [page, setPage] = useState(1);
  const [wallet, setWallet] = useState(null);
  const [loadedPage, setLoadedPage] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const loading = loadedPage !== page;

  useEffect(() => {
    const controller = new AbortController();

    getMyWallet({
      page,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setWallet(response.data);
          setError('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err.name !== 'CanceledError') {
          setWallet(null);
          setError(
            err.response?.data?.error?.message ||
              'Unable to load your wallet information.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedPage(page);
        }
      });

    return () => controller.abort();
  }, [page, reloadKey]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary shadow-xs">
            <WalletCards className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              My Wallet
            </h1>
            <p className="text-sm text-muted-foreground">
              Monitor your advising financial balance and course overload transaction ledger.
            </p>
          </div>
        </div>
      </div>

      {loading && !wallet && <PageLoadingFallback />}

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-5 text-sm text-destructive"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="size-5 shrink-0 text-destructive mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to load wallet data</p>
              <p>{error}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((k) => k + 1)}
            className="gap-2 shrink-0"
          >
            <RotateCcw className="size-4" />
            Try again
          </Button>
        </div>
      )}

      {wallet && (
        <>
          <Card className="border-border bg-card">
            <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Available Account Balance
                  </span>
                  <Badge variant="secondary" className="text-[10px] font-mono">
                    EGP
                  </Badge>
                </div>
                <div className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                  {formatMoney(wallet.balance)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground max-w-xs">
                Funds in this wallet apply toward approved extra credit hour fees and course registrations.
              </div>
            </CardContent>
          </Card>

          <Suspense fallback={<PageLoadingFallback />}>
            <WalletTransactionsTable
              transactions={wallet.transactions}
              pagination={wallet.pagination}
              page={page}
              loading={loading}
              onPageChange={setPage}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}