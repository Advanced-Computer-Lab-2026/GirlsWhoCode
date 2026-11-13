import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
test('Extra Hours surfaces inherit global colors instead of defining a private palette', async () => {
  const css = await readFile(`${root}src/index.css`, 'utf8');
  const surfaceStyles = css.match(/\/\* Extra-hours surfaces \*\/([\s\S]*?)\/\* Extra-hours request list \*\//);
  assert.ok(surfaceStyles, 'Extra Hours surfaces are defined in index.css');
  assert.doesNotMatch(surfaceStyles[1], /--(?:primary|background|foreground|border|ring|muted|destructive)\s*:/);
  assert.doesNotMatch(surfaceStyles[1], /#[a-f\d]{3,8}\b/i);
});

test('financial pages share request headers, accessible filters, semantic statuses and pagination', async t => {
  const runtime = { states: [], cursor: 0 };
  globalThis.__extraHoursThemeTest = runtime;
  const previousWindow = globalThis.window;
  globalThis.window = { location: { pathname: '/coordinator/extra-hours-financial-records' } };
  t.after(() => { if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; });
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{ name: 'financial-ui-boundaries', enforce: 'pre',
      resolveId(id) { if (id === 'virtual:financial-ui-hooks') return `\0${id}`; },
      load(id) { if (id === '\0virtual:financial-ui-hooks') return `
        export const useEffect = () => {};
        export const useState = () => [globalThis.__extraHoursThemeTest.states[globalThis.__extraHoursThemeTest.cursor++], () => {}];`; },
      transform(code, id) {
        if (/\/ExtraHoursFinancial(?:Records|History|RecordDetails)Page\.jsx$/.test(id)) {
          return code.replace(/from (['"])react\1/, "from 'virtual:financial-ui-hooks'");
        }
      },
    }] });
  t.after(async () => { await vite.close(); delete globalThis.__extraHoursThemeTest; });
  const record = { id: 'record', status: 'SUCCEEDED', amount: 800, settlementOption: 'WALLET', student: { name: 'Fictional student' } };
  const pagination = { page: 1, totalPages: 2 };
  for (const [page, states] of [
    ['Records', [[record], pagination, 1, '', '', '', '', '', '', '', '', '', '', false, '']],
    ['History', [[record], pagination, 1, false, '']],
    ['RecordDetails', [record, false, '']],
  ]) {
    runtime.states = states; runtime.cursor = 0;
    const { default: Page } = await vite.ssrLoadModule(`/src/pages/ExtraHoursFinancial${page}Page.jsx`);
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(Page)));
    assert.match(html, /class="eh-header"/);
    assert.match(html, /800/);
    if (page !== 'RecordDetails') {
      assert.match(html, /eh-badge--success/);
      assert.match(html, /Previous/);
      assert.match(html, /Next/);
    } else assert.match(html, /eh-detail-row/);
    if (page === 'Records') {
      assert.match(html, /aria-label="From date"/);
      assert.match(html, /aria-label="Settlement option"/);
    }
  }
});
