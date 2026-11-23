import { extraHoursStudentDocumentPdf } from './extraHoursStudentDocumentPdf.js';

// Only independently verified current settlements may produce a paid receipt.
export async function extraHoursPaidReceiptPdf(confirmation) {
  if (confirmation?.status !== 'AVAILABLE' || confirmation.documentType !== 'PAID_RECEIPT'
      || confirmation.downloadAvailable !== true) throw new Error('A verified paid receipt is required.');
  const d = confirmation.document;
  return extraHoursStudentDocumentPdf({ kind: 'paid', amount: d.amount, currency: d.currency,
    paymentMethod: d.paymentMethod, occurredAt: d.settlementDate });
}
