// Pure helper for student-only financial history presentation; never mutates records.
export function refundOutcomesForPage(payments, linkedRefunds) {
  const byId = new Map(payments.map((p) => [String(p._id), p]));
  const totals = new Map();
  for (const refund of linkedRefunds) {
    if (refund.recordType && refund.recordType !== "REFUND") continue;
    if (refund.status && refund.status !== "SUCCEEDED") continue;
    const id = String(refund.reversesRecordId);
    const payment = byId.get(id);
    if (!payment || String(payment.extraHoursRequestId) !== String(refund.extraHoursRequestId)) continue;
    const amount = Number(refund.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    totals.set(id, (totals.get(id) ?? 0) + amount);
  }
  return new Map(payments.map((payment) => {
    const id = String(payment._id);
    const refunded = totals.get(id) ?? 0;
    const original = Number(payment.amount);
    if (!Number.isFinite(original) || original <= 0 || refunded <= 0) return [id, null];
    return [id, {
      kind: refunded >= original - 0.005 ? "REFUNDED" : "PARTIALLY_REFUNDED",
      refundedAmount: Math.min(refunded, original),
    }];
  }));
}
