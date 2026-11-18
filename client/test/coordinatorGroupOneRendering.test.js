import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, StudentDetails, StudentDetailsSkeleton, WorkspaceNav, PendingBackLink;
test.before(async () => {
  vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ({ StudentDetails, StudentDetailsSkeleton } = await vite.ssrLoadModule('/src/features/student-management/StudentDetails.jsx'));
  ({ default: PendingBackLink } = await vite.ssrLoadModule('/src/features/student-management/PendingWorkBackLink.jsx'));
  ({ default: WorkspaceNav } = await vite.ssrLoadModule('/src/features/student-management/CoordinatorWorkspaceNav.jsx'));
});
test.after(async () => { await vite?.close(); });
const markup = element => renderToStaticMarkup(h(MemoryRouter, null, element));
const student = { id: 'student', fullName: 'Nour <El-Sayed>', studentNumber: '64-12345', studentType: 'NORMAL', gucEmail: 'nour@student.guc.edu.eg', workflowStatus: 'schedule_assigned', faculty: 'MET', major: 'CS', currentSemester: 5, gpa: 0, completedHours: 0 };
const actions = [{ label: 'View Schedule', to: '/coordinator/students/student/schedule', primary: true }, { label: 'Academic Records', to: '/coordinator/students/student/academic-records' }];

test('Coordinator profile presents a semantic identity header, academic fields and one primary action', () => {
  const html = markup(h(StudentDetails, { student, actions, sections: [{ title: 'Academic overview', fields: [{ label: 'GPA', value: 0 }, { label: 'Calculated allowance', value: '21 hours', note: 'No increase permitted' }] }] }));
  assert.match(html, /<h1>Nour &lt;El-Sayed&gt;<\/h1>/);
  assert.match(html, /<dt>Student ID<\/dt><dd>64-12345<\/dd>/);
  assert.match(html, /<dt>GPA<\/dt><dd>0<\/dd>/);
  assert.match(html, /21 hours/); assert.match(html, /No increase permitted/);
  assert.match(html, /aria-label="Student academic actions"/);
  assert.equal((html.match(/class="student-details-primary"/g) || []).length, 1);
  assert.doesNotMatch(html, /class="student-details-layout"|class="student-details-avatar"|data-slot="card"/);
});

test('existing shared profile consumers retain their layout and account controls stay gated', () => {
  const html = markup(h(StudentDetails, { student, actions: [] }));
  assert.match(html, /class="student-details-layout"/);
  assert.match(html, /Student details/); assert.match(html, /Academic standing/);
  assert.doesNotMatch(html, /Account Management|coordinator-identity-header/);
});

test('Coordinator loading state is an accessible compact academic document', () => {
  const html = markup(h(StudentDetailsSkeleton, { compact: true }));
  assert.match(html, /role="status" aria-busy="true"/);
  assert.match(html, /Loading student details/);
  assert.doesNotMatch(html, /student-details-layout|data-slot="card"/);
});

test('workspace entry exposes request counts with the correct accessible meaning, including zero', () => {
  for (const count of [0, 35]) {
    const html = markup(h(WorkspaceNav, { current: 'directory', pendingCount: count, directoryTo: '/coordinator/students?major=CS&page=2' }));
    assert.match(html, new RegExp(`${count} outstanding requests across all students`));
    assert.match(html, /Monitor requests, blockers &amp; next steps/);
    assert.match(html, /directoryReturnTo=/);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
  }
  assert.doesNotMatch(markup(h(WorkspaceNav, { current: 'directory' })), /coordinator-workspace-count/);
});

test('workspace return links reject external and mismatched destinations', () => {
  for (const directoryTo of ['https://evil.example', '/coordinator/pending-work']) {
    const html = markup(h(WorkspaceNav, { current: 'pending', directoryTo }));
    assert.match(html, /href="\/coordinator\/students"/);
    assert.doesNotMatch(html, /evil\.example|directoryReturnTo=/);
  }
});

test('request Back action appears only with a valid explicit Pending Work origin', () => {
  const origin = '/coordinator/pending-work?view=summary&requestType=exit_exam&page=2';
  const render = query => renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/coordinator/exit-exams' + query] }, h(PendingBackLink, { fallback: h('a', { href: '/coordinator/students' }, 'Back to Students') })));
  const contextual = render('?' + new URLSearchParams({ pendingWorkReturnTo: origin }));
  assert.match(contextual, /Back to Pending Work/); assert.doesNotMatch(contextual, /Back to Students/);
  assert.match(contextual, /view=summary&amp;requestType=exit_exam&amp;page=2/);
  for (const query of ['', '?' + new URLSearchParams({ pendingWorkReturnTo: 'https://evil.example' })]) {
    assert.match(render(query), /Back to Students/); assert.doesNotMatch(render(query), /Back to Pending Work/);
  }
});
