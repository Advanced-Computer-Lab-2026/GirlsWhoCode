import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

async function createNavigationServer(t, plugins = []) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const cacheDir = await mkdtemp(join(tmpdir(), 'gwc-course-offerings-vite-'));
  let vite;
  t.after(async () => {
    try { await vite?.close(); }
    finally { await rm(cacheDir, { recursive: true, force: true, maxRetries: 3 }); }
  });
  vite = await createServer({
    root, cacheDir, configFile: `${root}vite.config.js`, plugins, logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  return vite;
}

const target = '/admin/course-offerings/view';
for (const role of ['ADMINISTRATOR', 'ADVISOR', 'COORDINATOR', 'NORMAL_STUDENT', 'ADVISING_STUDENT', null]) {
  test(`Course Offerings navigation and route access for ${role ?? 'unauthenticated'}`, async (t) => {
    const auth = { user: role ? { role } : null, loading: false, isAuthenticated: !!role };
    const vite = await createNavigationServer(t, [{
      name: 'isolated-auth-state', enforce: 'pre', transform(_code, id) {
        if (id.endsWith('/context/useAuth.js')) return `export function useAuth() { return { ...${JSON.stringify(auth)}, logout() {} }; }`;
      },
    }]);
    const { default: Layout } = await vite.ssrLoadModule('/src/layouts/AppLayout.jsx');
    const { default: Guard } = await vite.ssrLoadModule('/src/components/AdminRoute.jsx');
    const render = (child) => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [target] }, child));
    const nav = render(h(Layout));
    assert.equal(nav.includes(`href="${target}"`), role === 'ADMINISTRATOR');
    if (role === 'ADMINISTRATOR') {
      assert.match(nav, /Course Offerings/);
      assert.match(nav, /href="\/admin\/courses"/);
      assert.match(nav, /href="\/admin\/academic-terms"/);
    }
    const screen = render(h(Routes, null, h(Route, { element: h(Layout) },
      h(Route, { element: h(Guard) }, h(Route, { path: target, element: h('p', null, 'Protected offering management') })))));
    assert.equal(screen.includes('Protected offering management'), role === 'ADMINISTRATOR');
    if (role && role !== 'ADMINISTRATOR') assert.match(screen, /Access Denied/);
  });
}
test('registered management screen provides the existing create navigation control', async (t) => {
  const vite = await createNavigationServer(t);
  const { CourseOfferingsPage } = await vite.ssrLoadModule('/src/pages/CourseOfferingsPage.jsx');
  const html = renderToStaticMarkup(h(MemoryRouter, null, h(CourseOfferingsPage)));
  assert.match(html, /Course Offerings/);
  assert.match(html, /href="\/admin\/course-offerings"/);
  assert.match(html, /data-slot="button"[^>]*|data-slot="button"/);
  assert.match(html, /Add Offering/);
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /path="\/admin\/course-offerings\/view"\s+element=\{<CourseOfferingsPage \/>\}/);
});

test('Course Offering routes retain the shared page-level lazy loading strategy', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const page of ['CourseOfferingsPage', 'CreateCourseOfferingPage']) {
    assert.ok(app.includes(`const ${page} = lazy(`) || app.includes(`const ${page} = lazyRoute(`));
    assert.ok(app.includes(`import('./pages/${page}.jsx')`));
  }
  assert.match(app, /<Suspense fallback=\{<PageLoadingFallback \/>\}>/);
});
