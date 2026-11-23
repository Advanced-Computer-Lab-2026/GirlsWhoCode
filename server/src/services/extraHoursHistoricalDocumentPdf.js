import { extraHoursStudentDocumentPdf } from './extraHoursStudentDocumentPdf.js';

// Immutable historical paid/refund evidence is verified by the read service.
export async function extraHoursHistoricalDocumentPdf(confirmation) {
  if (confirmation?.status !== 'AVAILABLE' || confirmation.downloadAvailable !== true
      || !['HISTORICAL_PAID_RECEIPT', 'REFUND_CONFIRMATION'].includes(confirmation.documentType)) {
    throw new Error('A verified financial event is required.');
  }
  const d = confirmation.document;
  const isRefund = confirmation.documentType === 'REFUND_CONFIRMATION';
  return extraHoursStudentDocumentPdf({ kind: isRefund ? 'refund' : 'paid', amount: d.amount,
    currency: d.currency, paymentMethod: d.paymentMethod,
    occurredAt: isRefund ? d.refundDate : d.settlementDate,
    refunded: !isRefund && d.refunded, refundDate: !isRefund ? d.refundDate : null });
}
