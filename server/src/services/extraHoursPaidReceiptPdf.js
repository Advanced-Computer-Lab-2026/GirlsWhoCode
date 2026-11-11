import PDFDocument from 'pdfkit';
import { extraHoursConfirmationDocument } from './extraHoursConfirmationDocument.js';

// Input is the allowlisted, independently verified snapshot returned by Req94.
// Buffer before sending headers so rendering errors cannot return a partial receipt.
export async function extraHoursPaidReceiptPdf(confirmation) {
  if (confirmation?.status !== 'AVAILABLE' || confirmation.documentType !== 'PAID_RECEIPT'
      || confirmation.downloadAvailable !== true) throw new Error('A verified paid receipt is required.');
  const at = new Date(confirmation.document.settlementDate);
  if (!Number.isFinite(at.getTime())) throw new Error('A verified settlement date is required.');
  const source = extraHoursConfirmationDocument(confirmation);
  const pdf = new PDFDocument({ size: 'A4', margin: 48, compress: false,
    info: { Title: 'Extra-hours paid receipt', Author: 'GirlsWhoCode', CreationDate: at, ModDate: at } });
  const bytes = new Promise((resolve, reject) => {
    const chunks = [];
    pdf.on('data', chunk => chunks.push(chunk));
    pdf.on('error', reject);
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
  });
  pdf.font('Helvetica-Bold').fontSize(20).text('Extra-hours paid receipt');
  pdf.moveDown();
  pdf.font('Helvetica').fontSize(11);
  for (const line of source.text.trimEnd().split('\n').slice(1)) {
    pdf.text(line, { lineGap: 7 });
  }
  pdf.end();
  return { filename: source.filename.replace(/\.txt$/, '.pdf'), buffer: await bytes };
}
