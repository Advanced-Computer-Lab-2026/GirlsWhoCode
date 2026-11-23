import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';

const source = (await readFile(new URL('../src/api/extraHoursConfirmations.js', import.meta.url), 'utf8'))
  .replace("import http from './http.js';", 'const http = globalThis.__historicalReceiptHttp;');

test('receipt downloads target one precise financial record', async t => {
  const blob = new Blob(['%PDF-1.7 test'], { type: 'application/pdf' });
  globalThis.__historicalReceiptHttp = { get: async (url, options) => {
    assert.equal(url, '/extra-hours-payments/owned-request/confirmation/records/owned-record/download');
    assert.equal(options.responseType, 'blob');
    return { headers: { 'content-type': 'application/pdf' }, data: blob };
  } };
  t.after(() => { delete globalThis.__historicalReceiptHttp; });
  const api = await import(`data:text/javascript;base64,${Buffer.from(source + '\n// historical valid').toString('base64')}`);
  assert.equal(await api.downloadExtraHoursRecordDocument('owned-request', 'owned-record'), blob);
});
test('historical download refuses HTML or non-PDF server response', async t => {
  globalThis.__historicalReceiptHttp = { get: async () => ({ headers: { 'content-type': 'text/html' }, data: new Blob(['login']) }) };
  t.after(() => { delete globalThis.__historicalReceiptHttp; });
  const api = await import(`data:text/javascript;base64,${Buffer.from(source + '\n// historical invalid').toString('base64')}`);
  await assert.rejects(api.downloadExtraHoursRecordDocument('owned-request', 'owned-record'));
});
