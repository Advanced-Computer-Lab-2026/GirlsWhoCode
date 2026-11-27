import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const termId = 'b'.repeat(24);
const templateId = 'c'.repeat(24);
const student = {
  id: '1'.repeat(24), studentNumber: '64-12345', fullName: 'Nour Hassan',
  gucEmail: 'nour@guc.edu.eg', studentType: 'NORMAL', major: 'CS',
  currentSemester: 5, termAssignment: { type: null }, academicStanding: 'GOOD_STANDING',
};
const template = {
  _id: templateId, academicTermId: termId, publicationStatus: 'PUBLISHED',
  major: 'CS', semester: 5, studyGroupNumber: 2,
  courseAssignments: [{ courseOfferingId: 'offering', assignedSlotIds: ['slot'] }],
};
const term = { _id: termId, academicYear: '2026/2027', season: 'Winter' };
const resources = {
  options: { data: { majors: [{ value: 'CS', label: 'CS' }], semesters: [{ value: '5', label: '5' }] } },
  availability: { matching: 1, assign: 1, reassign: 0, blocked: 0 },
  templates: [template,
    { ...template, _id: 'd'.repeat(24), studyGroupNumber: 3, publicationStatus: 'DRAFT' },
    { ...template, _id: 'e'.repeat(24), studyGroupNumber: 4, major: 'DMET' },
    { ...template, _id: 'f'.repeat(24), studyGroupNumber: 5, semester: 7 },
    { ...template, _id: 'a'.repeat(24), studyGroupNumber: 6, academicTermId: '0'.repeat(24) }],
  students: { data: [student], meta: { page: 1, total: 1 } },
  offerings: { _id: 'offering', courseId: { courseCode: 'CSEN 501', name: 'Database I', creditHours: 6 },
    slots: [{ _id: 'slot', type: 'LECTURE', groupNumber: 2, day: 1,
      startTime: '09:00', endTime: '10:30', maximumCapacity: 20, assignedStudentCount: 20 }] },
};

let vite, Page;
test.before(async () => {
  vite = await createServer({
    root, configFile: `${root}vite.config.js`, logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{
      name: 'assignment-rendering-fixtures',
      enforce: 'pre',
      transform(_code, id) {
        if (id.endsWith('/context/useAuth.js')) return 'export const useAuth = () => ({user:{gucEmail:"coordinator@guc.edu.eg",role:"COORDINATOR"}});';
        if (id.endsWith('/useAcademicTerms.js')) return `export const useAcademicTerms = () => ({status:'success',terms:${JSON.stringify([term])},retry(){}});`;
        if (id.endsWith('/useDirectoryResource.js')) return `
          const fixtures = ${JSON.stringify(resources)};
          export function useDirectoryResource(load, key) {
            if (key === null) return { status: 'idle' };
            const value = {
              loadAssignmentOptions: fixtures.options,
              loadAssignmentAvailability: fixtures.availability,
              loadAssignmentTemplates: fixtures.templates,
              loadAssignmentStudents: fixtures.students,
              loadTermOfferings: new Map([['offering', fixtures.offerings]]),
            }[load.name];
            if (!value) throw new Error('Unexpected assignment resource: ' + load.name);
            return { status: 'success', value };
          }
        `;
      },
    }],
  });
  ({ default: Page } = await vite.ssrLoadModule('/src/pages/StudentGroupAssignmentPage.jsx'));
});
test.after(async () => { await vite?.close(); });

function render(query = {}) {
  const params = new URLSearchParams({ termId, major: 'CS', semester: '5', groupId: templateId, ...query });
  return renderToStaticMarkup(h(MemoryRouter, {
    initialEntries: [`/coordinator/student-group-assignment?${params}`],
  }, h(Page)));
}

test('shared step toast retains the existing Staff countdown defaults', async () => {
  const { StepTransitionToast } = await vite.ssrLoadModule('/src/components/shared/StepTransitionToast.jsx');
  const props = { title: 'All mandatory courses added', nextStep: 'Bachelor Project' };
  const countdown = renderToStaticMarkup(h(StepTransitionToast, props));
  assert.match(countdown.replaceAll('<!-- -->', ''), /Continuing to Bachelor Project in 3 seconds/);
  assert.match(countdown, /Stay here/);
  assert.match(countdown, /Continue now/);
  assert.match(countdown, /width:100%/);

  const loading = renderToStaticMarkup(h(StepTransitionToast, { ...props, phase: 'loading' }));
  assert.match(loading, /Stay here/);
  assert.doesNotMatch(loading, /Continue now|step-transition-progress/);
});

test('assignment workspace renders a main landmark, coordinator header and workflow sections', () => {
  const html = render();
  assert.match(html, /<main class="ga-page" data-winter-protect-controls="">/);
  assert.doesNotMatch(html, /COORDINATOR · SCHEDULE OPERATIONS/);
  assert.match(html, /<h1[^>]*>Student Group Assignment<\/h1>/);
  assert.match(html, /<section class="scheduling-stepper" aria-label="Group assignment workflow">/);
  assert.equal((html.match(/class="scheduling-stepper__connector(?: is-completed)?"/g) ?? []).length, 3);
  const stepper = html.match(/<section class="scheduling-stepper"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(stepper, /<(?:a|button|nav)\b|role="button"|tabindex=/);
  assert.equal((stepper.match(/<div class="scheduling-stepper__button(?: is-active)?"/g) ?? []).length, 4);
  assert.equal((stepper.match(/aria-current="step"/g) ?? []).length, 1);

  assert.match(html, /<\/section><fieldset[^>]*class="ga-editor"/);
  assert.match(html, /aria-current="step"[^>]*>.*?Academic Details/);
  assert.match(html, /<fieldset[^>]*class="ga-editor"/);
  for (const label of ['Assignment mode', 'Academic Details', 'Find and select students', 'Selected students and published group']) {
    assert.ok(html.includes(`aria-label="${label}"`), label);
  }
});

test('assignment styles consume the workspace surface and semantic theme tokens', async () => {
  const css = await readFile(new URL('../src/pages/student-group-assignment.css', import.meta.url), 'utf8');
  assert.match(css, /--ga-paper: var\(--winter-storybook-form-paper, var\(--card\)\)/);
  assert.match(css, /\.ga-results\) \{[^}]*background: var\(--ga-paper\)/);
  for (const [status, tone] of [['success', 'success'], ['failed', 'danger'], ['uncertain', 'warning']]) {
    assert.ok(css.includes(`.ga-result-status--${status} { color: var(--ga-${tone}); }`));
  }
});

test('filters have associated labels and search restores the URL criterion', () => {
  const html = render({ search: 'nour@guc.edu.eg' });
  assert.match(html, /<button(?=[^>]*id="ga-term")(?=[^>]*aria-label="Academic term")(?=[^>]*role="combobox")[^>]*>/);
  assert.match(html, /Winter 2026\/2027/);
  for (const id of ['ga-major', 'ga-semester', 'ga-group']) {
    assert.ok(html.includes(`<label for="${id}"`), id);
    assert.match(html, new RegExp(`<button(?=[^>]*id="${id}")(?=[^>]*role="combobox")[^>]*>`));
  }
  assert.match(html, /type="search"[^>]*aria-label="Search students"[^>]*value="nour@guc.edu.eg"/);
  assert.match(html, /Search by student ID, full name, or GUC email/);
});

test('Normal Student rows show an individual checkbox, identity, academic fields and honest term status', () => {
  const html = render();
  assert.match(html, new RegExp(`<input(?=[^>]*type="checkbox")(?=[^>]*aria-label="Select student ${student.id}")[^>]*>`));
  assert.match(html, /aria-label="Select all students on this page"/);
  for (const value of ['64-12345', 'Nour Hassan', 'nour@guc.edu.eg', 'Good Standing', 'No schedule', 'Eligible']) {
    assert.ok(html.includes(value), value);
  }
  assert.match(html, /data-column="major"[^>]*>CS<\/td>/);
  assert.match(html, /data-column="currentSemester"[^>]*>5<\/td>/);
});

test('published group combobox displays only a compatible selected group', () => {
  assert.match(render(), /Group 2 · CS · Semester 5 · Published/);
  assert.match(render({ groupId: 'd'.repeat(24) }), /Choose a published group/);
});

test('curriculum preview shows course, credits, slot timing and full occupancy', () => {
  const html = render();
  for (const value of ['Curriculum &amp; Slots Preview · Group 2', 'CSEN 501', 'Database I · 6 credits',
    'LECTURE (G2) · Monday 09:00–10:30', '20/20 occupied']) {
    assert.ok(html.replaceAll('<!-- -->', '').includes(value), value);
  }
  assert.match(html, /class="ga-occupancy ga-occupancy--full">20\/20 occupied/);
});

test('assign and reassign have distinct review actions disabled until students are selected', () => {
  for (const [mode, action, explanation] of [
    ['assign', 'Review Assignment', 'do not already have a standard schedule'],
    ['reassign', 'Review Reassignment', 'replaces an existing standard schedule'],
  ]) {
    const html = render({ mode });
    assert.match(html, new RegExp(`<button[^>]*disabled[^>]*>${action}</button>`));
    assert.ok(html.includes(explanation));
    assert.doesNotMatch(html, /Confirm Assignment|Confirm Reassignment/);
  }
});

test('recovered receipt shows each outcome and successful schedule group, state and version', t => {
  const students = [student, ...['2', '3', '4'].map(id => ({ ...student, id: id.repeat(24), fullName: `Student ${id}` }))];
  const snapshot = { operationId: 'receipt', termId, templateId, mode: 'assign', termLabel: 'Winter', major: 'CS', semester: '5', groupNumber: 2, students };
  const results = ['success', 'failed', 'uncertain', 'not_attempted'].map((status, index) => ({
    student: students[index], status, message: `Outcome ${index}`, ...(index === 0 && { version: 4, groupNumber: 2 }),
  }));
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => key === 'guc-standard-assignment:coordinator@guc.edu.eg' ? JSON.stringify({ snapshot, results }) : null,
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  const html = render().replaceAll('<!-- -->', '');
  assert.match(html, /aria-label="Individual student outcomes"/);
  for (const value of ['Successful assignment', 'Confirmed failure', 'Outcome needs verification', 'Not attempted', 'Group 2 · Processed schedule · Version 4']) {
    assert.ok(html.includes(value), value);
  }
  assert.doesNotMatch(html, /Review Assignment/);
});
