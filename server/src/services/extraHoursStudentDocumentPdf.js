import PDFDocument from 'pdfkit';

const methodLabel = value => value === 'WALLET' ? 'University wallet' : 'Online payment';
const money = (amount, currency) => `${amount.toFixed(2)} ${currency}`;
const date = value => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Africa/Cairo', hourCycle: 'h23',
}).format(new Date(value));

// Student documents deliberately exclude MongoDB IDs, gateway references and ledger keys.
// The source object must already have been verified by the relevant read service.
export async function extraHoursStudentDocumentPdf({ kind, amount, currency, occurredAt,
  paymentMethod, refunded = false, refundDate = null, dueAt = null }) {
  if (!['paid', 'deferred', 'refund'].includes(kind) || !Number.isFinite(amount) || amount <= 0
      || currency !== 'EGP' || !Number.isFinite(new Date(occurredAt).getTime())
      || (kind !== 'deferred' && !['WALLET', 'PAYMENT_GATEWAY'].includes(paymentMethod))
      || (kind === 'deferred' && !Number.isFinite(new Date(dueAt).getTime()))
      || (refunded && !Number.isFinite(new Date(refundDate).getTime()))) {
    throw new Error('Verified financial document details required.');
  }
  const titles = { paid: 'Payment receipt', deferred: 'Installment confirmation', refund: 'Refund confirmation' };
  const title = titles[kind];
  const status = kind === 'paid' ? 'PAYMENT COMPLETED'
    : kind === 'refund' ? 'REFUND COMPLETED' : 'PAYMENT DEFERRED';
  const pdf = new PDFDocument({ size: 'A4', margin: 54, compress: false,
    info: { Title: `Extra hours | ${title}`, Author: 'University scheduling system',
      CreationDate: new Date(occurredAt), ModDate: new Date(occurredAt) } });
  const output = new Promise((resolve, reject) => {
    const chunks = [];
    pdf.on('data', chunk => chunks.push(chunk)); pdf.on('error', reject);
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
  });
  const x = 54, width = 487;
  pdf.rect(0, 0, 595, 12).fill('#193b56');
  pdf.fillColor('#193b56').font('Helvetica-Bold').fontSize(11).text('UNIVERSITY SCHEDULING', x, 54);
  pdf.fillColor('#627487').font('Helvetica').fontSize(9).text('EXTRA HOURS  /  FINANCIAL DOCUMENT', x, 74);
  pdf.moveTo(x, 105).lineTo(x + width, 105).strokeColor('#dbe4ea').stroke();
  pdf.fillColor('#1d3348').font('Helvetica-Bold').fontSize(24).text(title, x, 132);
  pdf.fillColor('#47677a').font('Helvetica-Bold').fontSize(10).text(status, x, 179);
  pdf.roundedRect(x, 213, width, 106, 9).fill('#f2f6f8');
  pdf.fillColor('#587083').font('Helvetica').fontSize(10).text(kind === 'deferred' ? 'AMOUNT DUE' : kind === 'refund' ? 'AMOUNT REFUNDED' : 'AMOUNT PAID', x + 20, 231);
  pdf.fillColor('#193b56').font('Helvetica-Bold').fontSize(28).text(money(amount, currency), x + 20, 251);
  const fields = kind === 'deferred'
    ? [['Confirmation date', date(occurredAt)], ['Installment due', date(dueAt)], ['Payment status', 'Outstanding - not yet paid']]
    : [['Payment method', methodLabel(paymentMethod)],
      [kind === 'refund' ? 'Refund date' : 'Payment date', date(occurredAt)],
      ...(kind === 'paid' && refunded ? [['Current status', `Refunded on ${date(refundDate)}`]] : [])];
  let y = 360;
  for (const [label, value] of fields) {
    pdf.fillColor('#607284').font('Helvetica').fontSize(10).text(label, x, y);
    pdf.fillColor('#233a4d').font('Helvetica-Bold').fontSize(11).text(value, x + 188, y, { width: width - 188 });
    pdf.moveTo(x, y + 31).lineTo(x + width, y + 31).strokeColor('#e7edef').stroke();
    y += 51;
  }
  if (kind === 'deferred') {
    pdf.fillColor('#7b4c29').font('Helvetica-Bold').fontSize(11)
      .text('This confirms a deferral, not a completed payment.', x, y + 17);
    pdf.fillColor('#526779').font('Helvetica').fontSize(10)
      .text('The amount remains payable with the relevant university installment.', x, y + 39, { width });
  } else if (kind === 'refund') {
    pdf.fillColor('#526779').font('Helvetica').fontSize(10)
      .text('The completed refund was credited to the student wallet.', x, y + 18, { width });
  } else if (refunded) {
    pdf.fillColor('#526779').font('Helvetica').fontSize(10)
      .text('This is a historical payment receipt. The payment was subsequently refunded.', x, y + 18, { width });
  }
  pdf.moveTo(x, 742).lineTo(x + width, 742).strokeColor('#dbe4ea').stroke();
  pdf.fillColor('#748494').font('Helvetica').fontSize(9).text('Generated from verified university financial records.', x, 757);
  pdf.text('Keep this document for your records.', x, 773);
  pdf.end();
  return { filename: `extra-hours-${kind === 'paid' ? 'payment-receipt' : kind === 'refund' ? 'refund-confirmation' : 'installment-confirmation'}.pdf`, buffer: await output };
}
