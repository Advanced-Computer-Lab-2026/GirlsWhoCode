import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

test('Administrator and Coordinator history retain role classes and share seven-column loading layout', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, envDir: false,
    logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  t.after(() => vite.close());
  const { default: Page } = await vite.ssrLoadModule('/src/pages/ScheduleActivityHistoryPage.jsx');
  for (const [path, scoped] of [
    ['/admin/schedule-activity-history', true],
    ['/admin/schedule-activity-history/', true],
    ['/coordinator/schedule-activity-history', false],
    ['/admin/students/test-student/schedule-activity-history', true],
    ['/admin/students/test-student/schedule-activity-history/', true],
    ['/coordinator/students/test-student/schedule-activity-history', false],
  ]) {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] },
      h(Routes, null, h(Route, { path: '/admin/schedule-activity-history', element: h(Page) }),
        h(Route, { path: '/coordinator/schedule-activity-history', element: h(Page) }),
        h(Route, { path: '/admin/students/:studentId/schedule-activity-history', element: h(Page) }),
        h(Route, { path: '/coordinator/students/:studentId/schedule-activity-history', element: h(Page) }))));
    assert.equal(/schedule-history admin-schedule-history/.test(html), scoped, path);
    assert.match(html, /Schedule Activity History/);
    assert.match(html, /Export current page/);
    assert.match(html, /Search by student ID, staff name or GUC email/);
    assert.match(html, /Loading schedule activity history/);
    assert.equal(/schedule-history coordinator-schedule-history/.test(html), !scoped, path);
    assert.equal((html.match(/scope="col"/g) ?? []).length, 7);
    assert.equal((html.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr\b/g) ?? []).length, 10);
    assert.doesNotMatch(html, /admin-schedule-history-table-region/);
    if (path.includes('/students/')) {
      assert.match(html, /aria-label="Breadcrumb"/);
      assert.match(html, /Student Details/);
      assert.match(html, /Processing and reopening history for this advising student/);
    }
  }
  const { default: Table } = await vite.ssrLoadModule('/src/components/ScheduleActivityHistoryTable.jsx');
  const html = renderToStaticMarkup(h(Table, { entries: [{ id: 'history', studentNumber: 'TEST42',
    studentId: 'record', action: 'REOPENED', scheduleVersion: 3, staffName: 'Test Staff',
    staffEmail: 'staff@example.test', staffRole: 'ADMINISTRATOR', occurredAt: '2026-01-02T10:00:00Z',
    reopeningReason: 'Review requested' }] }));
  assert.equal((html.match(/scope="col"/g) ?? []).length, 7);
  for (const value of ['TEST42', 'Reopened', 'Test Staff', 'staff@example.test', 'Review requested', 'Date and time (Cairo)']) {
    assert.ok(html.includes(value), value);
  }
});
