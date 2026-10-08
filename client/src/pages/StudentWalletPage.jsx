import { useEffect, useState } from 'react';

import { getMyWallet } from '../api/wallets.js';
import { Button } from '../components/ui/button.jsx';

const formatMoney = (amount) =>
  new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
  }).format(amount);

const formatDate = (value) =>
  new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Cairo',
  }).format(new Date(value));

export function StudentWalletPage() {
  const [page, setPage] = useState(1);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setError('');

    getMyWallet({
      page,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setWallet(response.data);
        }
      })
      .catch((err) => {
        if (
          !controller.signal.aborted &&
          err.name !== 'CanceledError'
        ) {
          setError(
            err.response?.data?.error?.message ||
              'Unable to load wallet.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [page]);

  return (
    <main className="min-h-screen bg-background px-6 py-12 text-foreground">
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-3xl font-semibold">
          My Wallet
        </h1>

        <p className="text-muted-foreground">
          View your wallet balance and transaction history.
        </p>

        {loading && (
          <p role="status">Loading wallet...</p>
        )}

        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        {!loading && !error && wallet && (
          <>
            <section className="rounded-lg border border-border p-6">
              <p className="text-sm text-muted-foreground">
                Available balance
              </p>

              <p className="mt-2 text-3xl font-semibold">
                {formatMoney(wallet.balance)}
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold">
                Transaction History
              </h2>

              {wallet.transactions.length === 0 ? (
                <p className="text-muted-foreground">
                  No wallet transactions yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="border-b bg-muted/40">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Type</th>
                        <th className="p-3">
                          Related Request / Payment
                        </th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">
                          Resulting Balance
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {wallet.transactions.map((transaction) => (
                        <tr
                          key={transaction.id}
                          className="border-b last:border-0"
                        >
                          <td className="p-3">
                            {formatDate(transaction.occurredAt)}
                          </td>

                          <td className="p-3">
                            {transaction.type === 'REFUND_CREDIT'
                              ? 'Refund credit'
                              : 'Payment debit'}
                          </td>

                          <td className="p-3 break-all">
                            <span className="block">
                              Request: {transaction.extraHoursRequestId}
                            </span>

                            {transaction.paymentReference && (
                              <span className="block text-muted-foreground">
                                Payment: {transaction.paymentReference}
                              </span>
                            )}
                          </td>

                          <td
                            className={`p-3 font-medium ${
                              transaction.type === 'REFUND_CREDIT'
                                ? 'text-green-700'
                                : 'text-destructive'
                            }`}
                          >
                            {transaction.type === 'REFUND_CREDIT'
                              ? '+'
                              : '−'}
                            {formatMoney(transaction.amount)}
                          </td>

                          <td className="p-3">
                            {formatMoney(transaction.balanceAfter)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  disabled={loading || page <= 1}
                  onClick={() => setPage((previous) => previous - 1)}
                >
                  Previous
                </Button>

                <span>
                  Page {wallet.pagination.page} of{' '}
                  {Math.max(wallet.pagination.totalPages, 1)}
                </span>

                <Button
                  variant="outline"
                  disabled={
                    loading ||
                    page >= wallet.pagination.totalPages
                  }
                  onClick={() => setPage((previous) => previous + 1)}
                >
                  Next
                </Button>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}