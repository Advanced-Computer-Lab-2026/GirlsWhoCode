import { extraHoursStudentDocumentPdf } from './extraHoursStudentDocumentPdf.js';

// A deferred confirmation must never be represented as a paid receipt.
export async function extraHoursDeferredConfirmationPdf(confirmation) {
  if (confirmation?.status !== 'AVAILABLE' || confirmation.documentType !== 'DEFERRED_CONFIRMATION'
      || confirmation.downloadAvailable !== true) throw new Error('A verified deferred charge is required.');
  const d = confirmation.document;
  return extraHoursStudentDocumentPdf({ kind: 'deferred', amount: d.amountDue, currency: d.currency,
    occurredAt: d.confirmationDate, dueAt: d.installmentDueDate });
}
