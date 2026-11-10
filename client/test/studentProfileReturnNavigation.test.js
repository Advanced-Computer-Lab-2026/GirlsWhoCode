import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const studentA = '111111111111111111111111';
const studentB = '222222222222222222222222';

// Exercise the real pages' URL, effect and callback logic without a browser or database.
// Only the page hooks and API boundaries are substituted in the test Vite server.
async function setup(t, { pathname = '/admin/students', search = '', role = 'ADMINISTRATOR', studentId } = {}) {
  const state = [];
  const slots = [];
  let cursor = 0;
  const pending = [];
  const calls = [];
  const runtime = {
    location: { pathname, search }, params: { studentId }, state, calls,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useCallback(fn, dependencies) {
      const index = cursor++;
      if (!slots[index] || dependencies.some((d, i) => d !== slots[index].dependencies[i])) slots[index] = { dependencies, fn };
      return slots[index].fn;
    },
    useEffect(fn, dependencies) {
      const index = cursor++;
      if (!slots[index] || dependencies.some((d, i) => d !== slots[index].dependencies[i])) {
        slots[index]?.cleanup?.();
        slots[index] = { dependencies };
        pending.push(() => { slots[index].cleanup = fn(); });
      }
    },
    setSearchParams(params) { runtime.location.search = params.size ? `?${params}` : ''; },
    getStudent(id, options) {
      let resolve, reject;
      const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
      calls.push({ id, signal: options?.signal, resolve, reject });
      return promise;
    },
  };
  globalThis.__studentNavigationTest = runtime;
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'isolated-student-navigation', enforce: 'pre',
      resolveId(id) { if (id.startsWith('virtual:student-navigation-')) return `\0${id}`; },
      load(id) {
        if (id === '\0virtual:student-navigation-hooks') return `
          const runtime = () => globalThis.__studentNavigationTest;
          export const useState = (...args) => runtime().useState(...args);
          export const useEffect = (...args) => runtime().useEffect(...args);
          export const useCallback = (...args) => runtime().useCallback(...args);`;
        if (id === '\0virtual:student-navigation-router') return `
          export { Link } from 'react-router-dom';
          const runtime = () => globalThis.__studentNavigationTest;
          export const useLocation = () => runtime().location;
          export const useParams = () => runtime().params;
          export const useSearchParams = () => [new URLSearchParams(runtime().location.search), runtime().setSearchParams];`;
      },
      transform(code, id) {
        if (/\/pages\/Student(Schedule|Management)Page\.jsx$/.test(id)) {
          // Match module specifiers regardless of the page's quote or spacing style.
          return code.replace(/\bfrom\s+(['"])react\1/g, "from 'virtual:student-navigation-hooks'")
            .replace(/\bfrom\s+(['"])react-router-dom\1/g, "from 'virtual:student-navigation-router'");
        }
        if (id.endsWith('/api/students.js')) return 'export const getStudent = (...args) => globalThis.__studentNavigationTest.getStudent(...args);';
        if (id.endsWith('/features/student-management/useStudentDirectory.js')) return `export const useStudentDirectory = () => ({
          criteria: {}, students: [], meta: { page: 1, total: 0, totalPages: 0 }, status: 'success', options: {},
          optionsStatus: 'success', updateCriterion() {}, resetFilters() {} });`;
        if (id.endsWith('/features/student-scheduling/useAcademicTerms.js')) return "export const useAcademicTerms = () => ({ status: 'success', terms: [], error: '' });";
      },
    }] });
  t.after(async () => {
    for (const slot of slots) slot?.cleanup?.();
    delete globalThis.__studentNavigationTest;
    await vite.close();
  });
  const { default: Management } = await vite.ssrLoadModule('/src/pages/StudentManagementPage.jsx');
  const { default: Schedule } = await vite.ssrLoadModule('/src/pages/StudentSchedulePage.jsx');
  return {
    runtime,
    render(Page = Management) { cursor = 0; return Page(); },
    async effects() { for (const effect of pending.splice(0)) effect(); await Promise.resolve(); },
    markup(tree) { return renderToStaticMarkup(h(MemoryRouter, null, tree)); },
    scheduleMarkup() {
      state[0] = { status: 'success', profile: { role }, error: '' };
      cursor = 0;
      return renderToStaticMarkup(h(MemoryRouter, null, Schedule()));
    },
  };
}

test('profile return and a fresh deep-link load restore the exact Administrator student from the URL', async (t) => {
    const app = await setup(t, { search: `?studentId=${studentA}` });
    app.render(); await app.effects();
    assert.equal(app.runtime.calls.length, 1);
    const request = app.runtime.calls[0];
    assert.equal(request.id, studentA);
    assert.equal(request.signal.aborted, false);
    assert.match(app.markup(app.render()), /Loading student details/);
    request.resolve({ data: { id: studentA, fullName: 'Selected student', studentNumber: 'TEST' } });
    await Promise.resolve(); await Promise.resolve();
    const tree = app.render();
    const details = tree.props.children;
    assert.equal(details.props.student.id, studentA);
    assert.equal(details.props.schedulePath, `/admin/students/${studentA}/schedule`);
    // Back from the profile removes only the student selector, retaining other query parameters.
    app.runtime.location.search += '&search=Gina';
    app.render().props.children.props.onBack();
    assert.equal(app.runtime.location.search, '?search=Gina');
    assert.match(app.markup(app.render()), /Search, filter, and review GUC/);
});

test('Students list without a profile parameter does not request a student', async (t) => {
  const app = await setup(t);
  const html = app.markup(app.render()); await app.effects();
  assert.match(html, /Search, filter, and review GUC/);
  assert.equal(app.runtime.calls.length, 0);
});

test('profile request cancellation prevents stale success from replacing the new student', async (t) => {
  const app = await setup(t, { search: `?studentId=${studentA}` });
  app.render(); await app.effects();
  const first = app.runtime.calls[0];
  app.runtime.location.search = `?studentId=${studentB}`;
  app.render(); await app.effects();
  assert.equal(first.signal.aborted, true);
  app.runtime.calls[1].resolve({ data: { id: studentB } });
  await Promise.resolve(); await Promise.resolve();
  first.resolve({ data: { id: studentA } });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(app.render().props.children.props.student.id, studentB);
});

test('failed deep link displays the existing error; cancelled errors stay hidden', async (t) => {
  const app = await setup(t, { search: `?studentId=${studentA}` });
  app.render(); await app.effects();
  app.runtime.calls[0].reject(new Error('Student is unavailable'));
  await Promise.resolve(); await Promise.resolve();
  assert.match(app.markup(app.render()), /Student is unavailable/);
  app.runtime.location.search = `?studentId=${studentB}`;
  app.render(); await app.effects();
  const pending = app.runtime.calls[1];
  app.runtime.location.search = '';
  app.render(); await app.effects();
  assert.equal(pending.signal.aborted, true);
  pending.reject(new Error('Obsolete request failure'));
  await Promise.resolve(); await Promise.resolve();
  assert.ok(!app.markup(app.render()).includes('Obsolete request failure'));
});

test('Coordinator Students view does not apply the Administrator profile parameter', async (t) => {
  const app = await setup(t, { pathname: '/coordinator/students', search: `?studentId=${studentA}`, role: 'COORDINATOR' });
  app.render(); await app.effects();
  assert.equal(app.runtime.calls.length, 0);
});

for (const [role, pathname, studentId, visible] of [
  ['ADMINISTRATOR', `/admin/students/${studentA}/schedule`, studentA, true],
  ['ADMINISTRATOR', `/advisor/students/${studentA}/schedule`, studentA, false],
  ['COORDINATOR', `/coordinator/students/${studentA}/schedule`, studentA, false],
  ['ADVISOR', `/advisor/students/${studentA}/schedule`, studentA, false],
  ['STUDENT', '/student/schedule', undefined, false],
]) {
  test(`schedule return link context: ${role} at ${pathname}`, async (t) => {
    const app = await setup(t, { role, pathname, studentId });
    const html = app.scheduleMarkup();
    assert.equal(html.includes('Back to Student Profile'), visible);
    if (visible) {
      assert.ok(html.includes(`href="/admin/students?studentId=${studentA}"`));
      assert.match(html, /<header class="space-y-2 print:hidden">/);
      assert.match(html, /lucide-arrow-left/);
    }
  });
}
