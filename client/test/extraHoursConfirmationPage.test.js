import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
let vite, Review;
test.before(async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', envDir: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{
      name: 'req94-page-boundaries', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:req94-hooks') return `\0${id}`; },
      load(id) { if (id === '\0virtual:req94-hooks') return ['useState', 'useRef', 'useEffect'].map(name => `export const ${name}=(...a)=>globalThis.__req94Page.${name}(...a);`).join('\n'); },
      transform(code, id) {
        if (id.endsWith('/ExtraHoursConfirmationPage.jsx')) return code.replace("from 'react'", "from 'virtual:req94-hooks'");
        if (id.endsWith('/api/extraHoursConfirmations.js')) return `export const getExtraHoursConfirmation=(...a)=>globalThis.__req94Page.get(...a);export const downloadExtraHoursConfirmation=(...a)=>globalThis.__req94Page.download(...a);`;
      },
    }] });
  ({ ConfirmationReview: Review } = await vite.ssrLoadModule('/src/pages/ExtraHoursConfirmationPage.jsx'));
});
test.after(async () => { await vite.close(); delete globalThis.__req94Page; });
function setup({ get = async () => ({ status: 'AVAILABLE', downloadAvailable: true }), download = async () => new Blob(['confirmation']) } = {}) {
  const states = [], refs = [], effects = [], calls = [];
  let cursor = 0;
  globalThis.__req94Page = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
    useRef(initial) { const i = cursor++; return refs[i] ??= { current: initial }; },
    useEffect(fn, deps) { const i = cursor++, old = effects[i]; if (!old || deps.some((value, index) => value !== old.deps[index])) { old?.cleanup?.(); effects[i] = { fn, deps, pending: true }; } },
    get(...args) { calls.push(['get', ...args]); return get(...args); },
    download(...args) { calls.push(['download', ...args]); return download(...args); },
  };
  const tree = () => { cursor = 0; return Review({ requestId: '1'.repeat(24) }); };
  const panel = () => tree().props.children.find(node => node?.props?.onDownload);
  return { calls, panel, tree,
    async flush() { tree(); effects.forEach(effect => { if (effect.pending) { effect.pending = false; effect.cleanup = effect.fn(); } }); await new Promise(resolve => setTimeout(resolve, 0)); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}

test('94 page announces loading, preserves failed reads and retries the authoritative load', async () => {
  const app = setup({ get: async () => { throw new Error('offline'); } });
  assert.equal(app.panel().props.loading, true); await app.flush(); assert.equal(app.panel().props.error, true);
  app.tree().props.children.find(node => node?.type === 'button').props.onClick();
  assert.equal(app.panel().props.loading, true); await app.flush(); assert.equal(app.calls.length, 2); app.unmount();
});

test('94 download prevents duplicates, reports failure and refreshes without claiming success', async () => {
  let reject;
  const app = setup({ download: () => new Promise((_resolve, failure) => { reject = failure; }) }); await app.flush();
  const pending = app.panel().props.onDownload(); await app.panel().props.onDownload();
  assert.equal(app.calls.filter(call => call[0] === 'download').length, 1);
  assert.equal(app.panel().props.downloading, true); reject(new Error('reversed')); await pending;
  assert.match(app.panel().props.downloadError, /Refresh/); assert.equal(app.panel().props.loading, true); app.unmount();
});

test('94 unmount cancels an in-flight download and ignores its late failure', async () => {
  let reject;
  const app = setup({ download: () => new Promise((_resolve, failure) => { reject = failure; }) }); await app.flush();
  const pending = app.panel().props.onDownload(), call = app.calls.find(call => call[0] === 'download');
  app.unmount(); assert.equal(call[2].signal.aborted, true); reject(new Error('cancelled')); await pending;
  assert.equal(app.panel().props.downloadError, '');
});

for (const type of ['text/plain', 'application/pdf']) test(`94 ${type} download uses the authenticated blob, correct extension and releases the object URL`, async t => {
  const blob = new Blob(['Verified settlement confirmation'], { type });
  const app = setup({ download: async () => blob }); await app.flush();
  const originalDocument = globalThis.document;
  const calls = [];
  let revoke;
  const anchor = { remove() { calls.push('remove'); }, click() { calls.push('click'); } };
  globalThis.document = { createElement(tag) { assert.equal(tag, 'a'); return anchor; }, body: { appendChild(value) { assert.equal(value, anchor); calls.push('append'); } } };
  t.after(() => { if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument; app.unmount(); });
  t.mock.method(URL, 'createObjectURL', value => { assert.equal(value, blob); return 'blob:req94-confirmation'; });
  t.mock.method(URL, 'revokeObjectURL', value => { assert.equal(value, 'blob:req94-confirmation'); calls.push('revoke'); });
  t.mock.method(globalThis, 'setTimeout', fn => { revoke = fn; return 0; });
  await app.panel().props.onDownload();
  assert.equal(anchor.href, 'blob:req94-confirmation');
  assert.ok(anchor.download.endsWith(type === 'application/pdf' ? '.pdf' : '.txt'));
  assert.deepEqual(calls, ['append', 'click', 'remove']);
  revoke(); assert.deepEqual(calls, ['append', 'click', 'remove', 'revoke']);
  assert.equal(app.panel().props.downloading, false);
  assert.equal(app.calls.filter(call => call[0] === 'download').length, 1);
});
