// Inspect the text operands of our uncompressed PDFKit receipt (not production parsing).
export function receiptPdfText(bytes) {
  const source = Buffer.isBuffer(bytes) ? bytes.toString('latin1') : bytes;
  return [...source.matchAll(/<([a-f\d]+)>/gi)].map(match => Buffer.from(match[1], 'hex').toString('latin1')).join('');
}
