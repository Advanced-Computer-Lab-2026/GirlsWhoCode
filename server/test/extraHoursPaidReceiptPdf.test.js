import test from 'node:test';
import assert from 'node:assert/strict';
import { extraHoursPaidReceiptPdf } from '../src/services/extraHoursPaidReceiptPdf.js';
import { receiptPdfText } from './helpers/receiptPdfText.js';
const fixture = () => ({status:'AVAILABLE',downloadAvailable:true,documentType:'PAID_RECEIPT',requestId:'1'.repeat(24),document:{reference:'ledger-reference',amount:800,currency:'EGP',paymentMethod:'PAYMENT_GATEWAY',transactionReference:'pi_VERIFIED123',settlementDate:'2026-11-11T12:00:00.000Z'}});
test('paid receipt is a complete student-facing PDF without internal payment references',async()=>{
 const confirmation=fixture(),before=structuredClone(confirmation);const result=await extraHoursPaidReceiptPdf(confirmation);
 assert.match(result.filename,/\.pdf$/);const source=result.buffer.toString('latin1');assert.match(source,/^%PDF-1\./);assert.match(source,/%%EOF\s*$/);assert.match(source,/\/Type \/Page\b/);assert.match(source,/xref/);
 const text=receiptPdfText(result.buffer);for(const value of ['PAYMENT COMPLETED','800.00 EGP','Online payment','11 November 2026'])assert.ok(text.includes(value),value);
 for (const sensitive of ['pi_VERIFIED123', 'ledger-reference', confirmation.requestId]) assert.ok(!text.includes(sensitive), sensitive);
 assert.doesNotMatch(text,/UNPAID|Related installment/);assert.deepEqual(confirmation,before);
 assert.deepEqual((await extraHoursPaidReceiptPdf(confirmation)).buffer,result.buffer,'Repeated downloads retain the same verified document');
});
for(const change of [{status:'BLOCKED'},{status:'UNAVAILABLE'},{downloadAvailable:false},{documentType:'DEFERRED_CONFIRMATION'}])test(`PDF renderer refuses ${JSON.stringify(change)}`,async()=>{await assert.rejects(extraHoursPaidReceiptPdf({...fixture(),...change}));});
test('invalid settlement date cannot produce a paid PDF',async()=>{const f=fixture();f.document.settlementDate='invalid';await assert.rejects(extraHoursPaidReceiptPdf(f));});
