import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = (await readFile(new URL('../src/api/extraHoursConfirmations.js', import.meta.url), 'utf8'))
  .replace("import http from './http.js';", 'const http = globalThis.__req94DownloadHttp;');
for (const type of ['application/pdf']) test(`download API accepts authenticated ${type} blobs`, async t => {
  const blob = new Blob(['verified document'], { type: type.split(';')[0] });
  globalThis.__req94DownloadHttp = { get: async (url, options) => { assert.equal(url, '/extra-hours-payments/owned-request/confirmation/download'); assert.equal(options.responseType, 'blob'); return {headers:{'content-type':type},data:blob}; } };
  t.after(() => { delete globalThis.__req94DownloadHttp; });
  const api = await import(`data:text/javascript;base64,${Buffer.from(source + `\n// ${type}`).toString('base64')}`);
  assert.equal(await api.downloadExtraHoursConfirmation('owned-request'), blob);
});
for (const [name, response] of [['HTML login page',{headers:{'content-type':'text/html'},data:new Blob(['login'])}],['empty PDF',{headers:{'content-type':'application/pdf'},data:new Blob([])}],['non-blob response',{headers:{'content-type':'application/pdf'},data:'invalid'}],['text document',{headers:{'content-type':'text/plain'},data:new Blob(['not a PDF'])}]]) test(`download API rejects ${name}`, async t => {
  globalThis.__req94DownloadHttp={get:async()=>response};t.after(()=>{delete globalThis.__req94DownloadHttp;});
  const api=await import(`data:text/javascript;base64,${Buffer.from(source+`\n// ${name}`).toString('base64')}`);
  await assert.rejects(api.downloadExtraHoursConfirmation('owned-request'));
});
