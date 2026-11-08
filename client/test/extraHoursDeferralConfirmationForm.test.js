import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
const root = fileURLToPath(new URL('../', import.meta.url));
let vite, Form;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{ name: 'confirmation-hooks', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:confirm-hooks') return `\0${id}`; },
      load(id) { if (id === '\0virtual:confirm-hooks') return ['useState', 'useRef', 'useEffect'].map(n => `export const ${n}=(...args)=>globalThis.__confirmTest.${n}(...args);`).join('\n'); },
      transform(code, id) {
        if (id.endsWith('/DeferralConfirmationForm.jsx')) return code.replace("from 'react'", "from 'virtual:confirm-hooks'");
        if (id.endsWith('/api/extraHoursDeferrals.js')) return `export const confirmDeferral=(...args)=>globalThis.__confirmTest.confirm(...args);`;
      },
    }] });
  ({ default: Form } = await vite.ssrLoadModule('/src/features/extra-hours-payment/DeferralConfirmationForm.jsx'));
});
test.after(async () => { await vite?.close(); delete globalThis.__confirmTest; });
function fixture({ enabled = true, confirm = async () => ({ settlementStatus: 'DEFERRED_TO_NEXT_INSTALLMENT',
  amountPiasters: 60025, currency: 'EGP', installmentReference: 'TEST-INSTALLMENT', deferredChargeReference: 'TEST-CHARGE' }) } = {}) {
  let cursor = 0, calls = 0;
  const states = [], refs = [], cleanups = [];
  globalThis.__confirmTest = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], next => { states[i] = next; }]; },
    useRef(initial) { const i = cursor++; return refs[i] ??= { current: initial }; },
    useEffect(fn) { cursor++; if (!cleanups.length) cleanups.push(fn()); },
    confirm(...args) { calls++; return confirm(...args); },
  };
  const tree = () => { cursor = 0; return Form({ requestId: '1'.repeat(24), executionEnabled: enabled }); };
  const find = (node, type) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === type) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const match = find(child, type); if (match) return match; }
  };
  return { calls: () => calls, html: () => renderToStaticMarkup(tree()),
    check() { find(tree(), 'input').props.onChange({ target: { checked: true } }); },
    submit() { return find(tree(), 'form').props.onSubmit({ preventDefault() {} }); },
    unmount() { cleanups.forEach(fn => fn?.()); } };
}
test('explicitly disabled production configuration cannot submit even after acknowledgement', async () => {
  const app = fixture({ enabled: false }); app.check(); await app.submit();
  assert.equal(app.calls(), 0); assert.match(app.html(), /disabled=""/); app.unmount();
});
test('validated test configuration requires acknowledgement and displays server confirmation', async () => {
  const app = fixture(); await app.submit(); assert.equal(app.calls(), 0);
  app.check(); await app.submit(); assert.equal(app.calls(), 1);
  assert.match(app.html(), /TEST-INSTALLMENT/); assert.match(app.html(), /TEST-CHARGE/); app.unmount();
});
test('double submit is guarded while request is pending', async () => {
  let resolve;
  const app = fixture({ confirm: () => new Promise(done => { resolve = done; }) });
  app.check(); const pending = app.submit(); await app.submit(); assert.equal(app.calls(), 1);
  assert.match(app.html(), /Recording deferral/); resolve({}); await pending;
  assert.match(app.html(), /could not be confirmed/); app.unmount();
});
test('conflict response prompts refresh and cannot fabricate successful deferral', async () => {
  const app = fixture({ confirm: async () => { throw { response: { status: 409 } }; } });
  app.check(); await app.submit(); assert.match(app.html(), /already settled/);
  assert.doesNotMatch(app.html(), /Charge reference:/); app.unmount();
});
