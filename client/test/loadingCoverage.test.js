import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, History, Details, Drawer, CourseDetails, Academic, PageFallback;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ({ ExtraHoursHistorySkeleton: History, ExtraHoursReadSkeleton: Details } = await vite.ssrLoadModule('/src/features/extra-hours/ExtraHoursReadSkeletons.jsx'));
  ({ StudentExtraHoursSidePanel: Drawer } = await vite.ssrLoadModule('/src/features/extra-hours/StudentExtraHoursSidePanel.jsx'));
  ({ default: CourseDetails } = await vite.ssrLoadModule('/src/features/registered-courses/RegisteredCourseDetails.jsx'));
  ({ AcademicReadSkeleton: Academic } = await vite.ssrLoadModule('/src/features/academic-records/AcademicReadSkeleton.jsx'));
  ({ default: PageFallback } = await vite.ssrLoadModule('/src/components/shared/PageLoadingFallback.jsx'));
});
test.after(async () => { await vite?.close(); });
const render = (Component, props = {}) => renderToStaticMarkup(h(MemoryRouter, null, h(Component, props)));
function assertSkeleton(html) {
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /acl-skeleton-line/);
}
test('history skeleton matches the drawer facts and ordered event list', () => {
  const html = render(History, { drawer: true });
  assertSkeleton(html);
  assert.match(html, /eh-drawer-history-facts/);
  assert.match(html, /Settlement method/);
  assert.equal((html.match(/<li\b/g) ?? []).length, 3);
  assert.doesNotMatch(html, /<button\b/);
});
test('direct History drawer navigation shows history rather than overview skeleton', () => {
  const html = render(Drawer, { requestId: '1'.repeat(24), initialTab: 'history', onClose() {} });
  assertSkeleton(html);
  assert.match(html, /eh-drawer-history-facts/);
  assert.doesNotMatch(html, /eh-drawer-charge-section/);
});
test('student and staff request details have distinct placeholder layouts', () => {
  const student = render(Details, { student: true });
  const staff = render(Details);
  assertSkeleton(student); assertSkeleton(staff);
  assert.match(student, /eh-student-overview-grid/);
  assert.match(staff, /ceh-course-facts/);
  assert.doesNotMatch(student + staff, /<button\b/);
});
test('registered course loading reserves slot details without action controls', () => {
  const html = render(CourseDetails, { loading: true, showSlotTabs: true });
  assertSkeleton(html);
  assert.doesNotMatch(html, /<button\b/);
});
test('academic history and transcript placeholders match their different column sets', () => {
  const history = render(Academic);
  const transcript = render(Academic, { transcript: true });
  assertSkeleton(history); assertSkeleton(transcript);
  assert.match(history, /Prerequisites/);
  assert.match(transcript, /Grade/);
  assert.doesNotMatch(transcript, /Prerequisites/);
});
test('generic route fallback uses skeletons instead of a spinner', () => {
  const html = render(PageFallback);
  assertSkeleton(html);
  assert.doesNotMatch(html, /animate-spin/);
});
