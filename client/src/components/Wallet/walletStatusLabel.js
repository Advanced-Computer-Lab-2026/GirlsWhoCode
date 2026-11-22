// Visual outcome only. Keep the original financial-record status immutable.
export function walletStatusLabel(record) {
  if (record?.status !== "SUCCEEDED") {
    return ({ PENDING: "Pending", FAILED: "Failed", CANCELLED: "Cancelled" })[record?.status]
      ?? record?.status ?? "—";
  }
  if (record.recordType === "REFUND") return "Refund completed";
  if (record.recordType === "PAYMENT_ATTEMPT") {
    if (record.refundOutcome?.kind === "REFUNDED") return "Refunded";
    if (record.refundOutcome?.kind === "PARTIALLY_REFUNDED") return "Partially refunded";
  }
  return "Completed";
}
