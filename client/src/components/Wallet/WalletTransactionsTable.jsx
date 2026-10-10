import {
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
} from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../ui/table.jsx';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../ui/card.jsx';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';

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

export function WalletTransactionsTable({
  transactions = [],
  pagination = {},
  page,
  loading,
  onPageChange,
}) {
  const hasTransactions = transactions.length > 0;

  return (
    <Card className="border-border bg-card">
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="text-lg">Transaction History</CardTitle>
            <CardDescription>
              Detailed record of financial debits, payments, and refund credits.
            </CardDescription>
          </div>
          {pagination.totalTransactions !== undefined && (
            <Badge variant="outline" className="w-fit text-xs font-mono">
              {pagination.totalTransactions} Total Records
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {!hasTransactions ? (
          <div className="flex flex-col items-center justify-center p-12 text-center space-y-3">
            <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground shadow-xs">
              <Receipt className="size-5" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-foreground">No Transactions Found</p>
              <p className="text-sm text-muted-foreground">
                Your wallet transaction history will appear here once extra-hour payments or refunds occur.
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-[180px]">Date & Time</TableHead>
                  <TableHead className="w-[160px]">Transaction Type</TableHead>
                  <TableHead>Related Request / Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance After</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {transactions.map((tx) => {
                  const isRefund = tx.type === 'REFUND_CREDIT';

                  return (
                    <TableRow key={tx.id} className="hover:bg-muted/30">
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <Calendar className="size-3.5 text-muted-foreground shrink-0" />
                          <span>{formatDate(tx.occurredAt)}</span>
                        </div>
                      </TableCell>

                      <TableCell>
                        {isRefund ? (
                          <Badge variant="secondary" className="gap-1 text-xs">
                            <ArrowDownLeft className="size-3 text-muted-foreground" />
                            Refund Credit
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-xs border-destructive/30 text-destructive bg-destructive/10">
                            <ArrowUpRight className="size-3" />
                            Payment Debit
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="text-xs">
                        <div className="space-y-0.5">
                          {tx.extraHoursRequestId && (
                            <div className="flex items-center gap-1 text-foreground font-mono">
                              <span className="text-muted-foreground font-sans">Request:</span>
                              <span>{tx.extraHoursRequestId}</span>
                            </div>
                          )}
                          {tx.paymentReference && (
                            <div className="flex items-center gap-1 text-muted-foreground font-mono">
                              <CreditCard className="size-3 shrink-0" />
                              <span>Ref: {tx.paymentReference}</span>
                            </div>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right font-mono font-semibold text-sm">
                        <span className={isRefund ? 'text-foreground' : 'text-destructive'}>
                          {isRefund ? '+' : '−'}
                          {formatMoney(tx.amount)}
                        </span>
                      </TableCell>

                      <TableCell className="text-right font-mono text-sm text-foreground">
                        {formatMoney(tx.balanceAfter)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {hasTransactions && pagination.totalPages > 1 && (
        <CardFooter className="flex items-center justify-between border-t border-border p-4 bg-muted/20">
          <p className="text-xs text-muted-foreground">
            Showing Page <span className="font-semibold text-foreground">{pagination.page}</span> of{' '}
            <span className="font-semibold text-foreground">{Math.max(pagination.totalPages, 1)}</span>
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="gap-1 text-xs"
            >
              <ChevronLeft className="size-3.5" />
              Previous
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || page >= pagination.totalPages}
              onClick={() => onPageChange(page + 1)}
              className="gap-1 text-xs"
            >
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  );
}
