import PDFDocument from 'pdfkit';

export async function extraHoursHistoricalDocumentPdf(confirmation) {
  if (confirmation?.status !== 'AVAILABLE' || confirmation.downloadAvailable !== true
      || !['HISTORICAL_PAID_RECEIPT', 'REFUND_CONFIRMATION'].includes(confirmation.documentType)) {
    throw new Error('A verified financial event is required.');
  }
  const d = confirmation.document;
  const isRefund = confirmation.documentType === 'REFUND_CONFIRMATION';
  const at = new Date(isRefund ? d.refundDate : d.settlementDate);
  if (!Number.isFinite(at.getTime())) throw new Error('Verified document date required.');
  const title = isRefund ? 'Extra-hours refund confirmation' : 'Extra-hours payment receipt';
  const lines = [
    `Status: ${isRefund ? 'REFUND COMPLETED' : d.refunded ? 'PAID - SUBSEQUENTLY REFUNDED' : 'PAID'}`,
    `Request: ${confirmation.requestId}`, `Document reference: ${confirmation.recordId}`,
    `${isRefund ? 'Amount refunded' : 'Amount paid'}: ${d.amount.toFixed(2)} ${d.currency}`,
    `Payment method: ${d.paymentMethod}`, `Original transaction reference: ${d.transactionReference}`,
    `Original payment date (UTC): ${d.settlementDate}`,
  ];
  if (d.refunded) lines.push(`Refund reference: ${d.refundReference || d.refundRecordId || 'Recorded refund'}`,
    `Refund date (UTC): ${d.refundDate}`);
  if (isRefund) lines.push('Refund credited to the student wallet.');
  const pdf = new PDFDocument({ size: 'A4', margin: 48, compress: false,
    info: { Title: title, Author: 'GirlsWhoCode', CreationDate: at, ModDate: at } });
  const buffer = new Promise((resolve, reject) => {
    const chunks = []; pdf.on('data', chunk => chunks.push(chunk)); pdf.on('error', reject);
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
  });
  pdf.font('Helvetica-Bold').fontSize(20).text(title).moveDown();
  pdf.font('Helvetica').fontSize(11);
  for (const line of lines) pdf.text(line, { lineGap: 7 });
  pdf.end();
  return { filename: `extra-hours-${isRefund ? 'refund' : 'payment'}-${confirmation.recordId}.pdf`, buffer: await buffer };
}
