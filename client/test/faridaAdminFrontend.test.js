import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
async function withVite(t, auth) {
  const vite = await createServer({ root, configFile: `${root}vite.config.js`,
    plugins: auth ? [{ name: 'test-admin-identity', enforce: 'pre', transform(_code, id) {
      if (id.endsWith('/context/useAuth.js')) return `export function useAuth() { return ${JSON.stringify(auth)}; }`;
    } }] : [],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
  t.after(() => vite.close());
  return vite;
}
const render = (Component, props = {}) => renderToStaticMarkup(h(Component, props));
const course = { _id: 'course-id', courseCode: 'CSEN401', name: 'Computer Programming', creditHours: 6,
  courseType: 'CORE', curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 4 }],
  offeringSeasons: ['WINTER'], prerequisites: [{ _id: 'prerequisite-id', courseCode: 'CSEN101', name: 'Introduction' }] };

test('16/17: term form groups all required dates and preserves existing values', async (t) => {
  const vite = await withVite(t);
  const { AcademicTermForm } = await vite.ssrLoadModule('/src/components/AcademicTerms/AcademicTermForm.jsx');
  const fields = ['registrationStartDate', 'registrationEndDate', 'termStartDate', 'termEndDate',
    'teachingStartDate', 'teachingEndDate', 'advisingDeadline', 'wholeScheduleSwapDeadline'];
  for (const title of ['Create Academic Term', 'Edit Academic Term']) {
    const html = render(AcademicTermForm, { title, submitLabel: 'Save Term', onSubmit() {},
      initialValues: { academicYear: '2026/2027', season: 'SPRING', ...Object.fromEntries(fields.map(f => [f, '2027-02-01'])) } });
    for (const field of fields) {
      assert.ok(html.includes(`name="${field}"`));
      assert.ok(html.includes(`for="${title}-${field}"`));
    }
    assert.equal((html.match(/type="date"/g) ?? []).length, 8);
    assert.equal((html.match(/value="2027-02-01"/g) ?? []).length, 8);
    for (const group of ['Term identity', 'Registration dates', 'Term and teaching dates', 'Student deadlines']) {
      assert.ok(html.includes(group));
    }
    assert.match(html, /value="2026\/2027"/);
    assert.match(html, /value="SPRING" selected/);
  }
});

test('16/17: term list announces loading, empty and permission errors, and offers edit controls', async (t) => {
  const vite = await withVite(t);
  const { AcademicTermList } = await vite.ssrLoadModule('/src/components/AcademicTerms/AcademicTermList.jsx');
  const props = { terms: [], onSelectTerm() {} };
  assert.match(render(AcademicTermList, { ...props, loading: true }), /role="status".*Loading academic terms/s);
  assert.match(render(AcademicTermList, props), /role="status".*No academic terms/s);
  assert.match(render(AcademicTermList, { ...props, error: 'Access forbidden' }), /role="alert".*Access forbidden/s);
  assert.match(render(AcademicTermList, { ...props, terms: [{ _id: 'term', academicYear: '2026/2027', season: 'WINTER' }] }), /View \/ Edit/);
});

test('18/20: create and edit forms retain catalogue fields, placement and prerequisite values', async (t) => {
  const vite = await withVite(t);
  const { CourseForm } = await vite.ssrLoadModule('/src/components/Courses/CourseForm.jsx');
  for (const title of ['Add Course', 'Edit CSEN401']) {
    const html = render(CourseForm, { title, submitLabel: 'Save Course', onSubmit() {},
      initialValues: { ...course, creditHours: '6', prerequisites: 'CSEN101' } });
    for (const field of ['courseCode', 'name', 'creditHours', 'courseType', 'prerequisites']) assert.ok(html.includes(`name="${field}"`));
    assert.match(html, /value="CSEN401"/);
    assert.match(html, /value="MET"/);
    assert.match(html, /value="CSEN101"/);
    assert.match(html, /type="checkbox" checked/);
    assert.match(html, /Add Placement/);
    assert.match(html, /sm:grid-cols-2/);
  }
});

test('19: catalogue provides keyboard course selection and preserves pagination and state feedback', async (t) => {
  const vite = await withVite(t);
  const { CourseTable } = await vite.ssrLoadModule('/src/components/Courses/CourseTable.jsx');
  const props = { courses: [course], page: 1, totalPages: 2, onSelectCourse() {}, onPreviousPage() {}, onNextPage() {} };
  const html = render(CourseTable, props);
  assert.match(html, /<button[^>]*aria-label="View CSEN401 details"/);
  assert.match(html, /Computer Programming/);
  assert.match(html, /scope="col"/);
  assert.match(html, /Page 1 of 2/);
  assert.match(html, /<button[^>]*disabled[^>]*>.*Previous/s);
  assert.match(render(CourseTable, { ...props, loading: true }), /role="status"/);
  assert.match(render(CourseTable, { ...props, courses: [] }), /No courses found/);
  assert.match(render(CourseTable, { ...props, error: 'Unable to load courses' }), /role="alert"/);
});

test('19/20/21: details expose readable curriculum, prerequisites, return, edit and destructive delete', async (t) => {
  const vite = await withVite(t);
  const { CourseDetails } = await vite.ssrLoadModule('/src/components/Courses/CourseDetails.jsx');
  const html = render(CourseDetails, { course, onBack() {}, onEdit() {}, onDelete() {} });
  for (const label of ['Back to Catalogue', 'Edit', 'Delete', 'MET', 'CSEN101 - Introduction', 'WINTER']) assert.ok(html.includes(label));
  assert.ok(!html.includes('course-id'));
  assert.match(html, /bg-destructive/);
  const { DeleteCourseDialog } = await vite.ssrLoadModule('/src/components/Courses/DeleteCourseDialog.jsx');
  assert.equal(render(DeleteCourseDialog, { course: null }), '');
  // The Base UI dialog is portal-mounted in browsers; preserve the actual controlled confirmation chain.
  const source = await readFile(new URL('../src/components/Courses/DeleteCourseDialog.jsx', import.meta.url), 'utf8');
  assert.match(source, /open=\{open\}/);
  assert.match(source, /onClick=\{onConfirm\}/);
  assert.match(source, /disabled=\{deleting\}/);
  assert.match(source, /This action cannot be undone/);
});

test('128: CSV upload explains exact columns, all-or-nothing validation and upsert behavior', async (t) => {
  const vite = await withVite(t);
  const { CourseCsvImport } = await vite.ssrLoadModule('/src/components/Courses/CourseCsvImport.jsx');
  const html = render(CourseCsvImport, { onImport() {} });
  for (const field of ['courseCode', 'name', 'creditHours', 'courseType', 'faculty', 'major', 'recommendedSemester', 'offeringSeason', 'prerequisites']) assert.ok(html.includes(field));
  assert.match(html, /accept=".csv,text\/csv"/);
  assert.match(html, /aria-describedby="csv-columns"/);
  assert.match(html, /no rows are\s*imported/);
  assert.match(html, /update\s*existing course codes/);
  assert.match(html, /Import Courses/);
});

for (const role of ['ADMINISTRATOR', 'COORDINATOR', 'ADVISOR', 'NORMAL_STUDENT', null]) {
  test(`Farida's page routes remain Administrator-only: ${role ?? 'unauthenticated'}`, async (t) => {
    const vite = await withVite(t, { user: role ? { role } : null, loading: false, isAuthenticated: !!role });
    const { default: Guard } = await vite.ssrLoadModule('/src/components/AdminRoute.jsx');
    for (const path of ['/admin/courses', '/admin/academic-terms']) {
      const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] },
        h(Routes, null, h(Route, { element: h(Guard) }, h(Route, { path, element: h('p', null, 'Administrator management') })))));
      assert.equal(html.includes('Administrator management'), role === 'ADMINISTRATOR');
    }
  });
}

test('Farida pages render in shared navigation and retain page-level lazy routes', async (t) => {
  const vite = await withVite(t);
  for (const [page, heading] of [['AdminCoursesPage', 'Course Catalogue'], ['AdminAcademicTermsPage', 'Academic Terms']]) {
    const module = await vite.ssrLoadModule(`/src/pages/${page}.jsx`);
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(module[page])));
    assert.match(html, new RegExp(`<h1[^>]*>${heading}</h1>`));
    for (const path of ['/admin/courses', '/admin/academic-terms', '/profile']) {
      assert.ok(!html.includes(`href="${path}"`));
    }
    const actions = page === 'AdminCoursesPage'
      ? ['Available courses', 'Import CSV', 'Add Course']
      : ['Available terms', 'Add Academic Term'];
    for (const label of actions) {
      assert.ok(html.includes(label));
    }
  }
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const page of ['AdminCoursesPage', 'AdminAcademicTermsPage']) assert.ok(app.includes(`const ${page} = lazy(`));
  assert.match(app, /<Suspense fallback=\{<PageLoadingFallback \/>\}>/);
});

test('Administrator sidebar and header retain academic terms, courses and profile navigation', async (t) => {
  const vite = await withVite(t, { user: { role: 'ADMINISTRATOR' }, loading: false, isAuthenticated: true });
  const { default: Layout } = await vite.ssrLoadModule('/src/layouts/AppLayout.jsx');
  const html = renderToStaticMarkup(h(MemoryRouter, null, h(Layout)));
  for (const path of ['/admin/academic-terms', '/admin/courses']) {
    assert.ok(html.includes(`href="${path}"`));
  }
  assert.match(html, /aria-label="Profile"/);
  const header = await readFile(new URL('../src/components/layout/TopBar.jsx', import.meta.url), 'utf8');
  assert.ok(header.includes("navigate('/profile')"));
});
