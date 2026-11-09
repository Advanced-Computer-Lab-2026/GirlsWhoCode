// Deterministic UTF-8 text download. Values come only from the evidence service.
export function extraHoursConfirmationDocument(confirmation) {
  const { document: data, documentType, requestId } = confirmation;
  const paid = documentType === 'PAID_RECEIPT';
  const lines = [paid ? 'Extra-hours paid receipt' : 'Extra-hours deferred-payment confirmation',
    paid ? 'Status: PAID' : 'Status: DEFERRED / UNPAID — amount remains outstanding. This is not a paid receipt.',
    `Request: ${requestId}`, `Document reference: ${data.reference}`,
    `${paid ? 'Amount paid' : 'Amount due'}: ${(paid ? data.amount : data.amountDue).toFixed(2)} ${data.currency}`];
  if (paid) lines.push(`Payment method: ${data.paymentMethod}`, `Transaction reference: ${data.transactionReference}`, `Payment date (UTC): ${data.settlementDate}`);
  else lines.push(`Related installment: ${data.installmentReference}`, `Installment due (UTC): ${data.installmentDueDate}`,
    `Deferred charge reference: ${data.deferredChargeReference}`, `Confirmation date (UTC): ${data.confirmationDate}`);
  return { filename: `extra-hours-${paid ? 'receipt' : 'deferral'}-${requestId}.txt`, text: lines.join('\n') + '\n' };
}
