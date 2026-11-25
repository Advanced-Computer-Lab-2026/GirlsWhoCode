// Isolated real-browser verification. Build first with GWC_LOCAL_API_PORT=59999.
// Start an isolated headless Chrome on port 9223; no packages or database needed.
// Use --directory-scroll-only, --term-selectors-only, or --profile-only for focused checks.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const artifacts = process.env.GWC_SCREENSHOTS || '/private/tmp/gwc-group-one-navigation';
await mkdir(artifacts, { recursive: true });
const advisorId = 'a'.repeat(24);
const profileOnly = process.argv.includes('--profile-only');
const coordinatorProfile = { fullName: 'Salma Nabil', gucEmail: 'salma.nabil@guc.edu.eg', role: 'COORDINATOR' };
let profileFixture = coordinatorProfile;
let profileAuthRole = 'COORDINATOR';
let profileFailure = false;
let profileSignedOut = false;
const savedPictures = new Map();
const fixturePictureChanges = new Map();
const pictureTools = profileOnly ? await import('../../server/src/services/profilePicture.js') : null;
const termSelectorsOnly = process.argv.includes('--term-selectors-only');
const termId = 'b'.repeat(24);
const winterTerm = { _id: termId, academicYear: '2026/2027', season: 'WINTER', termStartDate: '2000-01-01', termEndDate: '2099-12-31' };
const springTerm = { ...winterTerm, _id: '1'.padStart(24, 'b'), season: 'SPRING' };
const termOptions = [winterTerm, springTerm, ...Array.from({ length: 12 }, (_, index) => ({
  ...winterTerm, _id: String(index + 10).padStart(24, 'a'), academicYear: `${2025 - index}/${2026 - index}`,
}))];
const examCourseId = 'e'.repeat(24);
const students = Array.from({ length: 45 }, (_, index) => ({
  id: (index + 1).toString(16).padStart(24, '0'), studentNumber: `64-${12345 + index}`,
  fullName: index === 0 ? 'Nour Abdelrahman Mohamed El-Sayed — Long Student Name' : `Student ${String(index + 1).padStart(2, '0')}`,
  gucEmail: index === 0 ? 'nour.abdelrahman.mohamed.elsayed@student.guc.edu.eg' : `student${index + 1}@student.guc.edu.eg`,
  studentType: index % 2 ? 'NORMAL' : 'ADVISING', major: index % 3 ? 'CS' : 'DMET', currentSemester: index % 2 ? 5 : 7,
  assignedAdvisor: index % 2 ? null : { id: advisorId, fullName: 'Dr. Mona Hassan', gucEmail: 'mona@guc.edu.eg' },
  academicStanding: index % 2 ? 'GOOD_STANDING' : 'PROBATION', accountStatus: 'active',
  workflowStatus: index % 2 ? 'schedule_assigned' : 'draft', blockingStep: index % 2 ? null : 'advisor_draft',
  workflowLastUpdatedAt: '2026-11-15T10:30:00Z', faculty: 'MET', completedHours: 100, gpa: index % 2 ? 2.1 : 3.7,
  enrollmentStatus: 'active',
}));
const workflowSamples = [
  ['ready_for_student_review', 'STUDENT_REVIEW_REQUIRED', 'Student review', 'Student confirmation', 'rgb(228, 240, 255)'],
  ['not_started', 'ADVISOR_DRAFT_REQUIRED', 'Not started', 'Schedule creation', 'rgb(237, 240, 243)'],
  ['draft', 'ADVISOR_REVIEW_REQUIRED', 'Draft', 'Draft review', 'rgb(238, 228, 247)'],
  ['change_request_pending', 'ADVISOR_CHANGE_REVIEW_REQUIRED', 'Changes pending', 'Review changes', 'rgb(255, 235, 213)'],
  ['pending_approval', 'COORDINATOR_APPROVAL_REQUIRED', 'Awaiting approval', 'Coordinator decision', 'rgb(229, 231, 255)'],
  ['awaiting_payment_choice', 'PAYMENT_CHOICE_REQUIRED', 'Payment choice', 'Settlement choice', 'rgb(249, 237, 188)'],
  ['deferred_to_next_installment', null, 'Payment deferred', 'No blocker', 'rgb(238, 229, 218)'],
  ['ready_to_process', 'PROCESSING_REQUIRED', 'Ready to process', 'Schedule finalization', 'rgb(217, 240, 241)'],
  ['processed', null, 'Processed', 'No blocker', 'rgb(219, 242, 223)'],
  ['reopened', 'ADVISOR_DRAFT_REQUIRED', 'Reopened', 'Schedule creation', 'rgb(243, 229, 235)'],
  ['schedule_assigned', null, 'Schedule Assigned', 'No blocker', 'rgb(219, 242, 223)'],
  ['swap_request_open', 'SWAP_MATCH_REQUIRED', 'Swap Request Open', 'Swap matching', 'rgb(217, 240, 241)'],
  ['swap_completed', null, 'Swap Completed', 'No blocker', 'rgb(219, 242, 223)'],
  ['swap_withdrawn', null, 'Swap Withdrawn', 'No blocker', 'rgb(238, 240, 243)'],
  ['swap_expired', null, 'Swap Expired', 'No blocker', 'rgb(238, 229, 218)'],
];
let noOutstanding = false;
function requestsFor(student) {
  const index = students.indexOf(student);
  if (student.studentType === 'NORMAL') return [{ id: 'd'.repeat(24), requestType: 'group_swap', status: noOutstanding || index % 4 === 3 ? 'COMPLETED' : 'OPEN', isPending: !noOutstanding && index % 4 !== 3 }];
  const closed = { id: 'f'.repeat(24), requestType: 'slot_change', status: 'APPROVED', isPending: false };
  if (noOutstanding) return [closed];
  if (index === 4) return [{ id: '9'.repeat(24), requestType: 'exit_exam', status: 'PENDING', isPending: true }, closed];
  if (index % 6 === 4) return [closed];
  if (index % 6 === 2) return [{ id: 'e'.repeat(24), requestType: 'mandatory_course_removal', status: 'PENDING', isPending: true }, closed];
  return [{ id: 'c'.repeat(24), requestType: 'extra_hours', status: 'PENDING', isPending: true }, { id: 'e'.repeat(24), requestType: 'slot_change', status: 'PENDING', isPending: true }, closed];
}
const pendingCount = student => requestsFor(student).filter(request => request.isPending).length;
const options = Object.fromEntries(Object.entries({ studentTypes: ['NORMAL', 'ADVISING'], majors: ['CS', 'DMET'], semesters: [5, 7], academicStandings: ['GOOD_STANDING', 'PROBATION'], workflowStatuses: ['draft', 'schedule_assigned'], blockingSteps: ['advisor_draft'], accountStatuses: ['active'] }).map(([key, values]) => [key, values.map(value => ({ value, label: String(value).replaceAll('_', ' ') }))]));
options.advisors = [{ value: advisorId, label: 'Dr. Mona Hassan' }];
const calls = [], mutations = [], exitDecisions = [];
const decisionRoute = `/advising-students/exit-exam-requests/${'7'.repeat(24)}/decision`;
let verifyExitDecision = false;
const failures = { students: false, profile: false, dashboard: false, options: false, hours: false };
let draftState = 'missing', eligibilityMode = null, allowanceAvailable = true, directoryDelay = 35;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    calls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), method: req.method });
    res.setHeader('Content-Type', 'application/json');
    const send = (data, status = 200, delay = 0) => setTimeout(() => { res.statusCode = status; res.end(JSON.stringify(data)); }, delay);
    const route = url.pathname.slice(4), p = url.searchParams;
    if (verifyExitDecision && req.method === 'PATCH' && route === decisionRoute) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const decision = JSON.parse(body);
      exitDecisions.push(decision);
      return send({ data: {
        _id: '7'.repeat(24), status: decision.decision, responseNote: decision.responseNote,
        respondedAt: '2026-11-16T10:00:00Z', respondedByUserId: { fullName: 'Dr. New Reviewer' },
        studentId: { studentNumber: students[0].studentNumber }, courseId: { courseCode: 'CSEN 501' },
      } });
    }
    if (req.method === 'POST' && route === '/auth/login') {
      profileSignedOut = false;
      return send({ data: { role: profileOnly ? profileAuthRole : 'COORDINATOR' } });
    }
    if (profileOnly && req.method === 'POST' && route === '/auth/logout') {
      profileSignedOut = true;
      return send({ data: {} });
    }
    if (profileOnly && ['PUT', 'DELETE'].includes(req.method) && route === '/profile/me/picture') {
      if (profileSignedOut || req.headers['x-profile-account'] !== profileFixture.gucEmail || req.headers['x-csrf-token'] !== 'mock-exit-decision') {
        return send({ error: { message: 'Forbidden' } }, 403);
      }
      const email = profileFixture.gucEmail;
      const changes = fixturePictureChanges.get(email) ?? [];
      fixturePictureChanges.set(email, changes);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      if (req.method === 'DELETE') {
        savedPictures.delete(email);
        changes.push('remove');
      } else if (req.headers['content-type'] === 'application/json') {
        savedPictures.set(email, JSON.parse(bytes).preset);
        changes.push('preset');
      } else {
        const crop = pictureTools.readPictureCrop(Object.fromEntries(p));
        if (!crop) return send({ error: { message: 'Invalid crop' } }, 400);
        const photo = await pictureTools.normalizeProfilePhoto(bytes, req.headers['content-type'], crop);
        if (!photo) return send({ error: { message: 'Unreadable image' } }, 422);
        savedPictures.set(email, photo);
        changes.push('photo');
      }
      return send({ data: { profilePicture: savedPictures.get(email) ?? null } }, 200, 250);
    }
    if (req.method !== 'GET') { mutations.push(req.url); return send({ error: { message: 'Mutations forbidden in isolated UI verification' } }, 405); }
    if (route === '/auth/csrf-token') return send({ data: { csrfToken: 'mock-exit-decision' } });
    if (profileOnly && route === '/auth/me') {
      if (profileSignedOut) return send({ error: { message: 'Signed out' } }, 401);
      const profilePicture = savedPictures.get(profileFixture.gucEmail) ?? null;
      return send({ data: { user: { ...profileFixture, role: profileAuthRole, profilePicture } } }, 200, 300);
    }
    if (profileOnly && route === '/profile/me') {
      return profileFailure
        ? send({ error: { message: 'Profile unavailable' } }, 503)
        : send({ data: { ...profileFixture, profilePicture: savedPictures.get(profileFixture.gucEmail) ?? null } }, 200, 900);
    }
    if (route === '/auth/me') return send({ data: { user: { fullName: 'Coordinator Test', gucEmail: 'coordinator@guc.edu.eg', role: 'COORDINATOR' } } });
    if (route === '/profile/me') return send({ data: { fullName: 'Coordinator Test', gucEmail: 'coordinator@guc.edu.eg', role: 'COORDINATOR' } });
    if (route === '/notifications/unread-count') return send({ data: { count: 0 } });
    if (route === '/notifications') return send({ data: [], meta: { page: 1, total: 0, totalPages: 0 } });
    if (route === '/students/options') return send(failures.options ? { error: { message: 'Filter service unavailable' } } : { data: options }, failures.options ? 503 : 200);
    if (route === '/coordinator/mandatory-course-removals/filter-options') return send({ data: { advisors: [], statuses: [] } });
    if (route === '/coordinator/mandatory-course-removals' || route === '/slot-change-requests') return send({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });
    if (route === '/advising-students/filter-options') return send({ data: { advisors: options.advisors } });
    if (route === '/course-filter-options') return send({ data: [] });
    if (route === '/advising-students/exit-exam-requests') return send({ data: ['PENDING', 'APPROVED', 'REJECTED'].map((status, index) => ({ _id: String(index + 7).repeat(24), student: students[0], course: { courseCode: 'CSEN 501', name: 'Database I', creditHours: 6 }, requestedByAdvisor: { fullName: 'Dr. Mona Hassan' }, status, reason: 'Isolated UI fixture.', ...(index > 0 && {
      responseNote: 'Historical audit note.', respondedByUser: { fullName: 'Dr. Historical Reviewer' },
      respondedAt: '2026-11-15T11:00:00Z',
    }), submittedAt: '2026-11-15T10:00:00Z' })) });
    if (/^\/extra-hours-requests\/[a-f0-9]{24}$/.test(route)) return send({ data: { id: route.split('/').at(-1), studentName: students[0].fullName, studentNumber: students[0].studentNumber, requestingAdvisor: { name: 'Dr. Mona Hassan' }, termLabel: 'Winter 2026/2027', requestedCourses: [], requestedHours: 3, requestStatus: 'submitted', coordinatorDecision: 'pending', settlementStatus: 'not_started', totalAmountPiasters: 0, history: [] } });
    if (termSelectorsOnly) {
      if (route === '/academic-terms') return send({ data: termOptions }, 200, 300);
      if (route === '/course-offerings' || route === '/standard-schedule-templates') {
        return send({ data: [], meta: { page: 1, totalPages: 1, total: 0 } });
      }
      if (route.endsWith('/academic-history')) {
        const student = students.find(item => item.id === route.split('/')[2]);
        return send({ data: {
          ...student,
          studentType: student.id === students[2].id ? 'UNKNOWN' : student.studentType,
          availableTerms: termOptions.map(term => ({ ...term, id: term._id })),
          selectedTermId: p.get('termId') || termId,
          availableYears: [], courses: [], remainingCourses: [],
        } });
      }
      if (route.endsWith('/schedule')) return send({ data: { schedule: null } });
      if (route.endsWith('/mandatory-course-candidates') || route.endsWith('/preferences')) return send({ data: { courses: [] } });
      if (route.endsWith('/bachelor-project/options')) return send({ data: { terms: termOptions, eligible: false } });
      if (route.endsWith('/graduation-plan')) return send({ data: {
        student: students[0],
        remainingCourses: [{ _id: examCourseId, courseCode: 'CSEN 501', name: 'Database I', creditHours: 6 }],
        upcomingTerms: [winterTerm, springTerm].map((term, index) => ({ ...term, semesterNumber: index + 9 })),
        approvedExitExams: [{ _id: 'f'.repeat(24), courseId: examCourseId, status: 'APPROVED' }],
      } });
    }
    if (route === '/academic-terms') return send({ data: [{ _id: termId, academicYear: '2026/2027', season: 'Winter', termStartDate: '2000-01-01', termEndDate: '2099-12-31' }] });
    if (/\/advising-credit-hours$/.test(route)) return failures.hours ? send({ error: { message: 'Hours unavailable' } }, 503) : draftState === 'missing' ? send({ error: { message: 'No schedule' } }, 404) : send({ data: { scheduleState: 'DRAFT', remainingHours: 6 } });
    if (/^\/(students|advising-students)\/[a-f0-9]{24}$/.test(route)) {
      if (failures.profile) return send({ error: { message: 'Profile temporarily unavailable' } }, 503);
      const student = students.find(item => item.id === route.split('/').at(-1));
      if (!student) return send({ error: { message: 'Student not found' } }, 404);
      return send({ data: route.startsWith('/advising-students') ? { ...student, scheduleStatus: student.workflowStatus, workflowUpdatedAt: student.workflowLastUpdatedAt, advisingReason: 'probation', creditHourAllowance: allowanceAvailable ? { standardHours: 28, allowedHours: 21, probation: true, increaseAllowed: false } : null, bachelorProjectEligibility: { eligible: eligibilityMode, reason: eligibilityMode == null ? 'Curriculum catalogue unavailable.' : eligibilityMode ? 'English requirements are complete.' : 'English requirements remain incomplete.' } } : student });
    }
    if (route === '/students' || route === '/coordinator/pending-work') {
      if (route === '/students' && p.get('search') === 'workflow-fixtures') {
        const data = workflowSamples.map(([workflowStatus, blockingStep], index) => ({
          ...students[index], studentType: index < 10 ? 'ADVISING' : 'NORMAL', workflowStatus, blockingStep,
        }));
        return send({ data, meta: { page: 1, pageSize: 20, total: data.length, totalPages: 1 } }, 200, directoryDelay);
      }
      const failing = route === '/students' ? failures.students : failures.dashboard;
      if (failing) return send({ error: { message: 'Directory temporarily unavailable' } }, 503);
      const search = (p.get('search') || '').toLowerCase();
      let rows = students.filter(item => [item.studentNumber, item.fullName, item.gucEmail].some(value => value.toLowerCase().includes(search)));
      for (const key of ['studentType', 'major', 'currentSemester', 'academicStanding', 'workflowStatus', 'blockingStep', 'accountStatus']) if (p.get(key)) rows = rows.filter(item => String(item[key]) === p.get(key));
      if (p.get('advisorId')) rows = rows.filter(item => item.assignedAdvisor?.id === p.get('advisorId'));
      if (route === '/coordinator/pending-work' && p.get('requestType')) rows = rows.filter(student => requestsFor(student).some(request => request.isPending && (p.get('requestType') === 'any' || request.requestType === p.get('requestType'))));
      if (p.get('sort')?.startsWith('name')) rows.sort((a, b) => a.fullName.localeCompare(b.fullName) * (p.get('sort') === 'name-desc' ? -1 : 1));
      const total = rows.length, page = Number(p.get('page') || 1), pageSize = Number(p.get('pageSize') || 20);
      const matching = rows;
      rows = rows.slice((page - 1) * pageSize, page * pageSize);
      const group = key => [...new Set(matching.map(item => key === 'studentType' ? item.studentType : item.assignedAdvisor?.id ?? 'unassigned'))].map(value => {
        const members = matching.filter(item => (key === 'studentType' ? item.studentType : item.assignedAdvisor?.id ?? 'unassigned') === value);
        return { key: value, studentCount: members.length, pendingRequestCount: members.reduce((sum, student) => sum + pendingCount(student), 0) };
      });
      const requestTypes = ['group_swap', 'extra_hours', 'slot_change', 'mandatory_course_removal', 'exit_exam'];
      const byRequestType = requestTypes.map(key => {
        const counts = matching.map(student => requestsFor(student).filter(request => request.isPending && request.requestType === key).length);
        return { key, studentCount: counts.filter(Boolean).length, pendingRequestCount: counts.reduce((sum, count) => sum + count, 0) };
      }).filter(group => group.pendingRequestCount > 0);
      return send({ data: route === '/students' ? rows : rows.map(item => ({ ...item, requests: requestsFor(item), pendingRequestCount: pendingCount(item) })), meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }, groups: { byStudentType: group('studentType'), byAdvisor: group('advisor'), byRequestType } }, 200, search === 'student' ? 700 : directoryDelay);
    }
    return send({ error: { message: `Unmocked API: ${route}` } }, 404);
  }
  try {
    let file = path.resolve(dist, `.${url.pathname}`);
    if (!file.startsWith(dist)) throw new Error('Invalid path');
    if (!path.extname(file)) file = path.join(dist, 'index.html');
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.otf': 'font/otf', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream';
    res.setHeader('Content-Type', type); res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end('Not found'); }
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = `http://127.0.0.1:${server.address().port}`;
const target = await (await fetch('http://127.0.0.1:9223/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let sequence = 0;
const pending = new Map(), errors = [];
ws.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) { const entry = pending.get(message.id); pending.delete(message.id); message.error ? entry.reject(new Error(JSON.stringify(message.error))) : entry.resolve(message.result); }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text + ': ' + message.params.exceptionDetails.exception?.description);
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => { const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description); return result.result.value; };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (expression, message) => { for (let i = 0; i < 100; i++) { if (await evaluate(`Boolean(${expression})`)) return; await pause(50); } await screenshot('failure-state'); throw new Error(`Timed out: ${message ?? expression}; URL: ${await evaluate('location.href')}; page: ${(await text()).slice(0, 1800)}`); };
const go = async route => { await cdp('Page.navigate', { url: `${base}${route}` }); await wait("document.readyState === 'complete'"); };
const text = () => evaluate('document.body.innerText');
const click = async selector => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); };
const changeInput = async (selector, value) => evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
const screenshot = async name => { const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); await writeFile(path.join(artifacts, `${name}.png`), Buffer.from(shot.data, 'base64')); };
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; console.log(`PASS ${message}`); };
try {
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await go('/login');
  await wait("document.querySelector('#login-email')");
  await changeInput('#login-email', 'coordinator@guc.edu.eg');
  await changeInput('#login-password', 'local-fixture-password');
  await click('button[type=submit]');
  await wait("location.pathname === '/coordinator/pending-work' && document.querySelector('.coordinator-workflow-table')");
  check(await evaluate("Boolean(document.querySelector('nav[aria-label=\"Primary navigation\"] a[title=Home][aria-current=page] svg.lucide-house'))"), 'Coordinator sign-in lands on Pending Work with the house-icon Home item selected');
  if (profileOnly) {
    await verifyAccountProfile();
  } else if (termSelectorsOnly) {
    await verifyTermSelectors();
  } else {
    await verifyDirectoryEntry();
  }
  check(errors.length === 0, `no uncaught browser exceptions (${errors.join('; ')})`);
  console.log(JSON.stringify({ checks, screenshots: artifacts, apiCalls: calls.length, mutations: mutations.length }, null, 2));
} finally {
  await cdp('Page.close').catch(() => {}); ws.close(); await new Promise(resolve => server.close(resolve));
}

async function verifyDirectoryEntry() {
  await click('nav[aria-label="Primary navigation"] a[title="Students"]');
  await wait("location.pathname === '/coordinator/students' && document.querySelector('[data-row-id]')", 'directory loaded');
  check(await evaluate("Boolean(document.querySelector('nav[aria-label=\"Primary navigation\"] a[title=Students][aria-current=page]'))"), 'Students opens the directory directly and is selected');
  check((await text()).includes('Student Directory'), 'directory title and results render');
  check(await evaluate("document.querySelectorAll('[data-row-id]').length === 20"), 'pagination renders twenty navigable student rows');
  check(await evaluate("!document.querySelector('[aria-label=\"Coordinator student workspaces\"], [title=\"Student Affairs\"]')"), 'directory workspace tabs and old Student Affairs menu are absent');
  check(await evaluate(`(() => {
    const viewport = document.querySelector('.coordinator-results .guc-reference-table-scroll');
    const controls = document.querySelector('.coordinator-directory .guc-directory-controls');
    const pagination = document.querySelector('.coordinator-results .guc-advisor-pagination');
    const style = getComputedStyle(viewport);
    return viewport.scrollHeight > viewport.clientHeight && style.overflowY === 'auto'
      && style.scrollbarWidth === 'none' && viewport.tabIndex === 0
      && controls.getBoundingClientRect().bottom <= viewport.getBoundingClientRect().top
      && pagination.getBoundingClientRect().top >= viewport.getBoundingClientRect().bottom
      && pagination.getBoundingClientRect().bottom <= innerHeight + 1;
  })()`), 'directory scrolls within the viewport with controls and pagination outside the table');
  const wheelPoint = await evaluate(`(() => {
    const bounds = document.querySelector('.coordinator-results .guc-reference-table-scroll').getBoundingClientRect();
    return { x: Math.round(bounds.left + bounds.width / 2), y: Math.round(bounds.top + bounds.height / 2) };
  })()`);
  const documentScroll = await evaluate('scrollY');
  await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', ...wheelPoint, deltaX: 0, deltaY: 240 });
  await wait("document.querySelector('.coordinator-results .guc-reference-table-scroll').scrollTop > 0");
  const headerAfterWheel = await evaluate(`(() => {
    const viewport = document.querySelector('.coordinator-results .guc-reference-table-scroll');
    return {
      documentScroll: scrollY,
      cells: [...viewport.querySelectorAll('thead th')].map(cell => {
        const style = getComputedStyle(cell);
        return { label: cell.textContent, position: style.position, opacity: style.opacity,
          color: style.backgroundColor, top: cell.getBoundingClientRect().top - viewport.getBoundingClientRect().top };
      }),
    };
  })()`);
  assert.ok(headerAfterWheel.cells.every(cell => cell.position === 'sticky' && cell.opacity === '1'
    && cell.color !== 'rgba(0, 0, 0, 0)' && Math.abs(cell.top) <= 1)
    && headerAfterWheel.documentScroll === documentScroll,
  JSON.stringify(headerAfterWheel));
  check(true, 'wheel scrolling leaves every opaque column header pinned and the document stationary');
  await evaluate("document.querySelector('.coordinator-results .guc-reference-table-scroll').focus()");
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'End', code: 'End', windowsVirtualKeyCode: 35 });
  await wait(`(() => {
    const viewport = document.querySelector('.coordinator-results .guc-reference-table-scroll');
    const lastRow = viewport.querySelector('tbody tr:last-child').getBoundingClientRect();
    return lastRow.bottom <= viewport.getBoundingClientRect().bottom + 1;
  })()`);
  check(true, 'keyboard End reaches the last row');
  const tablePosition = await evaluate("document.querySelector('.coordinator-results .guc-reference-table-scroll').scrollTop");
  const lastStudent = await evaluate("document.querySelector('.coordinator-results tbody tr:last-child').dataset.rowId");
  await click('.coordinator-results tbody tr:last-child');
  await wait(`location.pathname.endsWith('${lastStudent}') && document.querySelector('.coordinator-profile-workspace .student-workspace-identity')`);
  await click('.student-workspace-identity a[href="/coordinator/students"]');
  await wait(`document.activeElement?.dataset.rowId === '${lastStudent}'`);
  check(await evaluate(`document.querySelector('.coordinator-results .guc-reference-table-scroll').scrollTop === ${tablePosition}`),
    'returning from a profile restores the inner scroll position and row focus');
  await evaluate("document.querySelector('.coordinator-results .guc-reference-table-scroll').scrollTop = 0");
  await screenshot('directory-desktop');
  if (process.argv.includes('--directory-scroll-only')) {
    await verifyDirectoryLayouts();
  } else {
    await verifyCoordinatorJourney();
  }
}

async function verifyDirectoryLayouts() {
  const viewport = '.coordinator-results .guc-reference-table-scroll';
  directoryDelay = 450;
  await go('/coordinator/students?search=workflow-fixtures');
  await wait(`document.querySelector('[aria-label="Loading students"]')`);
  check(await evaluate("getComputedStyle(document.querySelector('.coordinator-results thead th')).backgroundColor === 'rgb(80, 54, 37)'"),
    'loading skeleton uses the same brown table header');
  await wait(`document.querySelectorAll('.coordinator-results [data-row-id]').length === ${workflowSamples.length}`);
  directoryDelay = 35;
  const appearance = await evaluate(`(() => {
    const results = document.querySelector('.coordinator-results');
    const style = (selector, property) => getComputedStyle(results.querySelector(selector))[property];
    return {
      outerRadius: getComputedStyle(results).borderTopLeftRadius,
      clip: getComputedStyle(results).overflow,
      headings: [...results.querySelectorAll('thead th')].map(cell => [
        cell.textContent, getComputedStyle(cell).backgroundColor, getComputedStyle(cell).color,
      ]),
      rows: [style('tbody tr:nth-child(1) td', 'backgroundColor'), style('tbody tr:nth-child(2) td', 'backgroundColor')],
      border: style('tbody td', 'borderBottomColor'),
      active: style('.guc-advisor-pagination-button[aria-current="page"]', 'backgroundColor'),
      inactive: style('.guc-advisor-pagination-button:not([aria-current="page"])', 'backgroundColor'),
      footerBorder: style('.guc-advisor-pagination', 'borderTopColor'),
      disabled: style('.guc-advisor-pagination-button:disabled', 'opacity'),
    };
  })()`);
  assert.deepEqual(appearance.headings.map(([label]) => label),
    ['Student ID', 'Student', 'Student Type', 'Major', 'Assigned Advisor', 'Workflow Status', 'Last Updated']);
  assert.ok(appearance.headings.every(([, background, color]) => background === 'rgb(80, 54, 37)' && color === 'rgb(255, 247, 235)'));
  assert.deepEqual(appearance.rows, ['rgb(255, 252, 247)', 'rgb(245, 238, 228)']);
  assert.equal(appearance.border, 'rgb(229, 217, 202)');
  assert.equal(appearance.outerRadius, '15px');
  assert.equal(appearance.clip, 'hidden');
  assert.equal(appearance.active, 'rgb(80, 54, 37)');
  assert.equal(appearance.inactive, 'rgb(255, 252, 247)');
  assert.equal(appearance.footerBorder, appearance.border);
  assert.ok(Number(appearance.disabled) < 1);
  check(true, 'the clipped seven-column sheet uses the reference header, stripes, borders, and pagination');
  const badges = await evaluate(`Array.from(document.querySelectorAll('.coordinator-results .acl-workflow-badge'), badge => [
    badge.querySelector('.acl-workflow-badge-title').textContent.trim(),
    badge.querySelector('.acl-workflow-badge-subtitle').textContent.trim(),
    getComputedStyle(badge).backgroundColor,
  ])`);
  assert.deepEqual(badges, workflowSamples.map(sample => sample.slice(2)));
  check(true, 'all Normal and Advising workflow states retain their labels, recorded blockers, and semantic colors');
  check(await evaluate(`(() => {
    const channels = rgb => rgb.match(/\\d+/g).slice(0, 3).map(Number);
    const lightness = components => components
      .map(value => value / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
      .reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
    return [...document.querySelectorAll('.coordinator-results .acl-workflow-badge')].every(badge => {
      const background = channels(getComputedStyle(badge).backgroundColor);
      const backLightness = lightness(background);
      return [...badge.children].every(line => {
        const style = getComputedStyle(line);
        const opacity = Number(style.opacity);
        const foreground = channels(style.color).map((value, i) => value * opacity + background[i] * (1 - opacity));
        return (backLightness + .05) / (lightness(foreground) + .05) >= 4.5;
      });
    });
  })()`), 'badge titles and blocker lines meet 4.5:1 contrast');
  await screenshot('directory-workflow-palette');

  await go('/coordinator/students?search=64-12345');
  await wait("document.querySelectorAll('.coordinator-results [data-row-id]').length === 1");
  check(await evaluate(`(() => {
    const table = document.querySelector('${viewport}');
    return table.scrollHeight === table.clientHeight;
  })()`), 'a single filtered result fits without vertical scrolling');
  await go('/coordinator/students?search=not-found');
  await wait("document.body.innerText.includes('No matching students')");
  check(await evaluate(`!document.querySelector('${viewport}')`), 'empty results have no table viewport');
  await go('/coordinator/students?major=CS');
  await wait("location.search === '?major=CS' && document.querySelector('.coordinator-results [data-row-id]')");
  await click('button[aria-label="Next page"]');
  await wait("new URLSearchParams(location.search).get('page') === '2' && document.querySelectorAll('.coordinator-results [data-row-id]').length === 10");
  await click('button[aria-label="Previous page"]');
  await wait("!new URLSearchParams(location.search).has('page') && document.querySelectorAll('.coordinator-results [data-row-id]').length === 20");
  check(true, 'previous and next pagination preserve the server-filtered results');
  await click('button[aria-label="Next page"]');
  await wait("new URLSearchParams(location.search).get('page') === '2' && document.querySelectorAll('.coordinator-results [data-row-id]').length === 10");
  await click('.guc-directory-sort-button');
  await click('.guc-directory-sort-menu button:last-child');
  await wait("new URLSearchParams(location.search).get('sort') === 'name-desc' && document.querySelector('.coordinator-results [data-row-id]')");
  check(await evaluate("new URLSearchParams(location.search).get('major') === 'CS' && !new URLSearchParams(location.search).has('page')"),
    'pagination and sorting keep the active major filter');
  for (const [width, height] of [[1280, 800], [768, 1024], [390, 844], [320, 700]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await go(`/coordinator/students?layout=${width}&pageSize=40`);
    await wait(`location.search === '?layout=${width}&pageSize=40' && document.querySelectorAll('${viewport} tbody tr').length === 40`);
    const layout = await evaluate(`(() => {
      const table = document.querySelector('${viewport}');
      table.scrollTop = 150;
      const headings = [...table.querySelectorAll('thead th')];
      const pagination = document.querySelector('.guc-advisor-pagination');
      return {
        scrollTop: table.scrollTop,
        headingOffsets: headings.map(cell => cell.getBoundingClientRect().top - table.getBoundingClientRect().top),
        paginationBottom: pagination.getBoundingClientRect().bottom,
        viewportHeight: innerHeight,
        tableTop: table.getBoundingClientRect().top,
        tableBottom: table.getBoundingClientRect().bottom,
        maxHeight: getComputedStyle(table).maxHeight,
        minHeight: getComputedStyle(table).minHeight,
        firstRowHeight: table.querySelector('tbody tr').getBoundingClientRect().height,
        resultsBottom: table.closest('.coordinator-results').getBoundingClientRect().bottom,
        scrollY,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
      };
    })()`);
    assert.ok(layout.scrollTop > 0 && layout.headingOffsets.length === 7
      && layout.headingOffsets.every(offset => Math.abs(offset) <= 1)
      && layout.paginationBottom <= layout.viewportHeight + 1
      && layout.documentWidth <= layout.viewportWidth + 1, JSON.stringify(layout));
    check(true, `all seven headers stay pinned and pagination fits at ${width}px`);
    if (width <= 390) {
      check(await evaluate(`(() => {
        const table = document.querySelector('${viewport}');
        const last = table.querySelector('thead th:last-child');
        table.scrollLeft = table.scrollWidth;
        return table.scrollLeft > 0 && last.getBoundingClientRect().right <= table.getBoundingClientRect().right + 1;
      })()`), `Last Updated is horizontally reachable at ${width}px`);
    }
    await screenshot(`directory-scroll-${width}`);
  }
  assert.deepEqual(mutations, []);
}

async function verifyCoordinatorJourney() {
  await evaluate("document.querySelector('tbody tr').focus()");
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await wait("document.querySelector('.coordinator-student-details')");
  check(true, 'keyboard Enter opens the focused student row');
  check(await evaluate("Boolean(document.querySelector('nav[aria-label=\"Primary navigation\"] a[title=Students][aria-current=page]'))"), 'Students stays selected on student details');
  await click('.coordinator-profile .coordinator-journey-nav a'); await wait("document.querySelector('[data-row-id]')");

  for (const search of ['64-12345', 'Nour Abdelrahman', 'nour.abdelrahman.mohamed.elsayed@student.guc.edu.eg']) {
    await changeInput('input[type=search]', search); await pause(350);
    await wait("document.querySelectorAll('[data-row-id]').length === 1");
    check((await text()).includes('Nour Abdelrahman'), `search by ${search.includes('@') ? 'email' : search.startsWith('64') ? 'ID' : 'name'}`);
  }
  await changeInput('input[type=search]', 'student'); await pause(300); await changeInput('input[type=search]', 'Nour'); await pause(1100);
  check(await evaluate("document.querySelectorAll('[data-row-id]').length === 1"), 'slow stale search cannot replace newer results');
  const before = calls.filter(call => call.path === '/api/students').length;
  await changeInput('input[type=search]', 'N'); await pause(30); await changeInput('input[type=search]', 'No'); await pause(30); await changeInput('input[type=search]', 'Nour'); await pause(400);
  check(calls.filter(call => call.path === '/api/students').length - before === 1, 'rapid typing debounces to one request');
  const filterValues = { studentType: 'ADVISING', advisorId, major: 'DMET', currentSemester: '7', academicStanding: 'PROBATION', workflowStatus: 'draft', blockingStep: 'advisor_draft', accountStatus: 'active' };
  for (const [key, value] of Object.entries(filterValues)) {
    await go(`/coordinator/students?${new URLSearchParams({ [key]: value })}`); await wait("document.querySelector('[data-row-id]')");
    check(calls.some(call => call.path === '/api/students' && call.query[key] === value), `URL restores and submits ${key} filter`);
  }
  await go('/coordinator/students?page=2'); await wait("document.querySelector('[data-row-id]')");
  await click('.guc-directory-filters-button');
  for (const [field, label] of [['studentType', 'advising'], ['major', 'dmet']]) {
    await click(`button[id$="-${field}"]`);
    await wait("document.querySelector('[role=listbox]')");
    await evaluate(`[...document.querySelectorAll('[role=option]')].find(el => el.textContent.trim().toLowerCase() === ${JSON.stringify(label)}).click()`);
  }
  await evaluate("[...document.querySelectorAll('.guc-directory-filters-popover button')].find(el=>el.textContent.includes('Apply')).click()");
  await wait("document.querySelector('[data-row-id]')");
  check(await evaluate("new URLSearchParams(location.search).get('major') === 'DMET' && new URLSearchParams(location.search).get('studentType') === 'ADVISING' && !new URLSearchParams(location.search).has('page')"), 'filter popup applies combined criteria atomically and resets pagination');
  await go('/coordinator/students'); await wait("document.querySelector('[data-row-id]')");
  await click('button[aria-label="Next page"]'); await wait("new URLSearchParams(location.search).get('page') === '2' && document.querySelector('[data-row-id]')");
  check(true, 'pagination control updates URL and results');
  await click('.guc-directory-sort-button'); await click('.guc-directory-sort-menu button:last-child');
  await wait("new URLSearchParams(location.search).get('sort') === 'name-desc' && document.querySelector('[data-row-id]')");
  check(await evaluate("!new URLSearchParams(location.search).has('page')"), 'sort control updates URL and resets pagination');
  await go('/coordinator/students?major=CS&page=2'); await wait("document.querySelector('[data-row-id]')");
  await click('nav[aria-label="Primary navigation"] a[title="Home"]');
  await wait("location.pathname === '/coordinator/pending-work' && document.querySelector('.coordinator-workflow-table')");
  check(await evaluate("!document.querySelector('[aria-label=\"Coordinator student workspaces\"]')"), 'Pending Work keeps its dashboard without the workspace tabs');
  await evaluate('history.back()');
  await wait("location.pathname === '/coordinator/students' && document.querySelector('[data-row-id]')");
  check(await evaluate("location.search === '?major=CS&page=2'"), 'browser Back restores directory filters and page');
  await evaluate('history.forward()');
  await wait("location.pathname === '/coordinator/pending-work' && document.querySelector('.coordinator-workflow-table')");
  await cdp('Page.reload');
  await wait("document.querySelector('.coordinator-workflow-table') && document.querySelector('a[title=Home][aria-current=page]')");
  check(true, 'browser Forward and refresh preserve the Pending Work destination and Home highlight');
  const query = new URLSearchParams({ search: 'Student', major: 'CS', sort: 'name-desc', page: '2' });
  await go(`/coordinator/students?${query}`); await wait("document.querySelector('[data-row-id]')");
  check(calls.some(call => call.query.sort === 'name-desc' && call.query.page === '2'), 'sort and page restored from URL');
  const selected = await evaluate("document.querySelector('[data-row-id]').getAttribute('data-row-id')");
  await evaluate('window.scrollTo(0,150)'); await click('[data-row-id]'); await wait("document.querySelector('.coordinator-student-details')");
  check((await evaluate('location.pathname')).endsWith(selected), 'stable type-aware profile navigation');
  await click('.coordinator-profile .coordinator-journey-nav a'); await wait("document.querySelector('[data-row-id]')");
  check((await evaluate('location.search')).includes('page=2') && (await evaluate('location.search')).includes('sort=name-desc'), 'explicit Back preserves search, filter, sort and page');
  check(await evaluate(`document.activeElement.dataset.rowId === ${JSON.stringify(selected)}`), 'return restores originating row focus');
  for (const [index, label] of [[0, 'advising'], [1, 'normal']]) {
    await go(`/coordinator/students/${students[index].id}?returnTo=${encodeURIComponent('/coordinator/students?major=CS&page=2')}`);
    await wait("document.querySelector('.coordinator-student-details')");
    check((await text()).includes(students[index].fullName), `${label} profile deep link loads correct student`);
    if (index === 1) {
      await screenshot('profile-normal-desktop');
      check(await evaluate("document.querySelector('.coordinator-student-details').getBoundingClientRect().height < 650"), 'Normal profile uses full width without an empty sidebar');
    }
    if (index === 0) {
      check((await text()).includes('21 hours') && (await text()).includes('increases are not permitted'), 'server-calculated allowance and probation restrictions displayed');
      check((await text()).includes('Cannot determine') && (await text()).includes('Curriculum catalogue unavailable'), 'unknown eligibility explained honestly');
      await wait("document.body.innerText.includes('No draft hours')");
      check((await text()).includes('21 hours'), 'missing draft does not hide calculated allowance');
      await screenshot('profile-desktop');
      check(await evaluate("document.querySelector('.coordinator-student-details').getBoundingClientRect().height < 850"), 'desktop advising profile uses a compact full-width document');
      check(await evaluate("getComputedStyle(document.querySelector('.student-details-actions')).flexDirection === 'row'"), 'profile academic actions use horizontal navigation');

      for (const eligible of [true, false]) {
        eligibilityMode = eligible;
        await go(`/coordinator/students/${students[index].id}`); await wait("document.querySelector('.coordinator-student-details')");
        check((await text()).includes(eligible ? 'English requirements are complete.' : 'English requirements remain incomplete.'), `server eligibility ${eligible ? 'eligible' : 'ineligible'} presentation`);
      }
      eligibilityMode = null;
      allowanceAvailable = false;
      await go(`/coordinator/students/${students[index].id}`); await wait("document.querySelector('.coordinator-student-details')");
      check(!(await text()).includes('21 hours') && (await text()).includes('Not available'), 'missing allowance is reported without a client policy calculation');
      allowanceAvailable = true;

      draftState = 'draft'; await go(`/coordinator/students/${students[index].id}`); await wait("document.body.innerText.includes('6 hours')");
      check((await text()).includes('21 hours') && (await text()).includes('6 hours'), 'draft remaining hours distinct from allowance');
      failures.hours = true; await go(`/coordinator/students/${students[index].id}`); await wait("document.body.innerText.includes('Retry draft hours')");
      failures.hours = false; await click('.coordinator-draft-hours button'); await wait("document.body.innerText.includes('6 hours')"); check(true, 'draft-hour failure recovers through retry');
      await click('.student-details-actions a'); await wait("location.pathname.endsWith('/schedule') && !document.querySelector('.coordinator-student-details')"); await wait("document.querySelector('.coordinator-journey-nav a')");
      await click('.coordinator-journey-nav a'); await wait("document.querySelector('.coordinator-student-details')");
      check((await evaluate('location.search')).includes('returnTo='), 'academic destination wrapper returns to profile with directory context');
    } else check((await text()).includes('Academic Records') && !(await text()).includes('Calculated credit-hour allowance') && !(await text()).includes('Scheduling Review'), 'Normal Student keeps Academic Records and omits advising-only information and actions');
    await cdp('Page.reload'); await wait("document.querySelector('.coordinator-student-details')"); check(true, `${label} profile refresh works`);
  }
  await go(`/coordinator/students/${students[0].id}?returnTo=${encodeURIComponent('/coordinator/students?major=CS&page=2')}`); await wait("document.querySelector('.coordinator-student-details')");
  await go(`/coordinator/students?studentId=${students[0].id}`); await wait("document.querySelector('.coordinator-student-details')");
  check(await evaluate("new URLSearchParams(location.search).get('returnTo') === '/coordinator/students?major=CS&page=2'"), 'legacy academic return links restore the saved directory context');
  directoryDelay = 1000;
  await go('/coordinator/students'); await wait("document.querySelector('[aria-label=\"Loading students\"]')");
  await screenshot('directory-loading'); check(true, 'directory exposes an accessible loading state');
  await wait("document.querySelector('[data-row-id]')"); directoryDelay = 35;
  failures.profile = true; await go(`/coordinator/students/${students[0].id}`); await wait("document.body.innerText.includes('Retry student profile')");
  failures.profile = false; await click('.coordinator-feedback button'); await wait("document.querySelector('.coordinator-student-details')"); check(true, 'profile error has working retry');
  await go('/coordinator/students?search=not-found'); await wait("document.body.innerText.includes('No matching students')");
  await screenshot('directory-empty'); await click('.coordinator-results button'); await wait("document.querySelector('[data-row-id]')"); check(await evaluate('location.search === ""'), 'empty-result Reset Filters clears URL and restores results');
  failures.students = true; await go('/coordinator/students'); await wait("document.body.innerText.includes('Retry loading students')");
  failures.students = false; await click('.coordinator-feedback button'); await wait("document.querySelector('[data-row-id]')"); check(true, 'directory error retry restores results');
  failures.options = true; await go('/coordinator/students'); await wait("document.body.innerText.includes('Filters could not be loaded')");
  failures.options = false; await click('.coordinator-feedback button'); await wait("!document.body.innerText.includes('Filters could not be loaded')"); check(true, 'filter options error retry works');
  await go('/coordinator/pending-work'); await wait("document.querySelector('.coordinator-workflow-table')");
  check((await text()).includes('45') && (await text()).includes('outstanding requests'), 'dashboard distinguishes student and request totals');
  await screenshot('dashboard-desktop');
  check(await evaluate(`Number(document.querySelector('.coordinator-work-summary dd').textContent) === ${students.reduce((sum, student) => sum + pendingCount(student), 0)}`), 'workload uses accurate outstanding-request totals independent of student totals');
  check(await evaluate("document.querySelector('tr[data-needs-attention=false] .coordinator-row-primary').textContent.includes('View workflow')"), 'closed-only records have a viewing action rather than a review CTA');

  await click('button[aria-controls^="requests-"]'); await wait("document.querySelector('.coordinator-request-records')");
  check((await text()).includes('Outstanding') && (await text()).includes('Completed/closed'), 'pending and completed records distinguished');
  check(await evaluate("document.querySelector('.coordinator-request-records a').getAttribute('href').startsWith('/coordinator/extra-hours/')"), 'request has existing workflow destination');
  await evaluate("document.querySelectorAll('button[aria-controls^=requests-]')[2].click()");
  await wait("document.querySelector('.coordinator-request-records a')?.textContent.includes('student schedule')");
  check(await evaluate("document.querySelector('.coordinator-request-records a').getAttribute('href').includes('returnTo=')"), 'swap-record schedule link retains dashboard return context');

  await evaluate("[...document.querySelectorAll('button')].find(el=>el.textContent.includes('Grouped Summary')).click()"); await wait("document.querySelector('.coordinator-summary-section')");
  await screenshot('dashboard-summary-desktop');
  check(await evaluate("document.querySelectorAll('.coordinator-analysis-table').length === 3"), 'summary uses aligned analytical tables for all three dimensions');
  check(await evaluate("document.querySelector('.coordinator-filter-limitation').textContent.includes('unavailable')"), 'unsupported unassigned-Advisor drill-down is explained');
  await evaluate("document.querySelector('.coordinator-summary-section:last-child').scrollIntoView({block:'end'})"); await screenshot('dashboard-summary-desktop-lower');
  await cdp('Page.bringToFront');
  await wait("document.querySelector('.coordinator-summary-section button')");
  await evaluate("document.querySelector('.coordinator-summary-section').scrollIntoView({block:'center'}); document.querySelector('.coordinator-summary-section button').focus()");
  check(await evaluate("document.activeElement.matches('.coordinator-group-drill')"), 'summary drill-down receives keyboard focus');
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await wait("new URLSearchParams(location.search).get('view') === 'workflows'");
  check(await evaluate("Boolean(new URLSearchParams(location.search).get('studentType'))"), 'summary drill-down atomically preserves selected filter');
  await cdp('Page.reload'); await wait("document.querySelector('.coordinator-workflow-table')"); check(await evaluate("document.querySelector('#pending-student-type').value !== ''"), 'dashboard filters survive refresh');
  failures.dashboard = true; await go('/coordinator/pending-work'); await wait("document.body.innerText.includes('Try Again')"); failures.dashboard = false; await click('main button'); await wait("document.querySelector('.coordinator-workflow-table')"); check(true, 'dashboard retry recovers');
  await go('/coordinator/pending-work?studentType=NORMAL&requestType=extra_hours'); await wait("document.body.innerText.includes('No matching workflows')");
  await click('.coordinator-workflow-results button'); await wait("document.querySelector('.coordinator-workflow-table')"); check(true, 'dashboard empty filter results offer a working Reset Filters action');
  noOutstanding = true;
  await go('/coordinator/pending-work'); await wait("document.querySelector('.coordinator-workflow-table')");
  check(await evaluate("document.querySelector('.coordinator-work-summary dd').textContent === '0' && !document.querySelector('tr[data-needs-attention=true]')"), 'zero pending requests stays zero and closed rows are not flagged for attention');
  await screenshot('dashboard-no-outstanding');
  await go('/coordinator/pending-work?view=summary'); await wait("document.querySelector('.coordinator-summary-empty')"); check(true, 'empty request grouping has a helpful explanation');
  noOutstanding = false;
  failures.dashboard = true;
  const dashboardCalls = calls.filter(call => call.path === '/api/coordinator/pending-work').length;
  await go('/coordinator/students'); await wait("document.querySelector('[data-row-id]')");
  check(calls.filter(call => call.path === '/api/coordinator/pending-work').length === dashboardCalls, 'directory loads without fetching the removed tab’s dashboard badge');
  failures.dashboard = false;
  for (const [width, height, device] of [[1280, 800, 'laptop'], [768, 1024, 'tablet'], [390, 844, 'mobile'], [320, 700, 'narrow-mobile']]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    for (const [route, screen, ready] of [['/coordinator/students', 'directory', "document.querySelector('[data-row-id]')"], [`/coordinator/students/${students[0].id}`, 'profile', "document.querySelector('.coordinator-student-details')"], ['/coordinator/pending-work', 'dashboard', "document.querySelector('.coordinator-workflow-table')"]]) {
      await go(route); await wait(ready); await screenshot(`${screen}-${device}`);
      check(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), `${screen} has no page overflow at ${width}px`);
      check(await evaluate("document.querySelector('.coordinator-group-one').getBoundingClientRect().right <= innerWidth + 1"), `${screen} content fits the viewport at ${width}px`);
      if (screen === 'dashboard') check(await evaluate("document.querySelector('tbody tr').getBoundingClientRect().height < 120"), `dashboard rows remain compact at ${width}px`);
      if (screen === 'directory') {
        check(await evaluate("(() => {const el=document.querySelector('.guc-reference-table-scroll'); return el.scrollWidth > el.clientWidth})()"), `directory retains all columns in horizontal scroll at ${width}px`);
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
        await wait("document.querySelector('[data-row-id]')");
        await evaluate("document.querySelector('[data-row-id]').focus()");
        check(await evaluate("document.activeElement.matches('[data-row-id]') && getComputedStyle(document.activeElement).outlineStyle !== 'none'"), `student row has visible keyboard focus at ${width}px`);
      }
    }
  }
  for (const [width, height, device] of [[1440, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'mobile'], [320, 700, 'narrow-mobile']]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await go(`/coordinator/students/${students[1].id}`); await wait("document.querySelector('.coordinator-student-details')"); await screenshot(`profile-normal-${device}`);
    check(await evaluate("getComputedStyle(document.querySelector('.student-details-actions')).flexDirection === 'row'"), `Normal profile retains compact actions at ${width}px`);
    await go('/coordinator/pending-work?view=summary'); await wait("document.querySelectorAll('.coordinator-summary-section').length === 3"); await screenshot(`dashboard-summary-${device}`);
    check(await evaluate("document.querySelector('.coordinator-workload-analysis').getBoundingClientRect().right <= innerWidth + 1"), `analytical summary fits at ${width}px`);
    await evaluate("document.querySelector('.coordinator-summary-section:last-child').scrollIntoView({block:'end'})"); await screenshot(`dashboard-summary-${device}-lower`);
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const requestRoutes = { mandatory_course_removal: '/coordinator/mandatory-course-removals', exit_exam: '/coordinator/exit-exams', slot_change: '/coordinator/slot-change-requests', extra_hours: '/coordinator/extra-hours/' + 'c'.repeat(24) };
  for (const [type, destination] of Object.entries(requestRoutes)) {
    const origin = '/coordinator/pending-work?' + new URLSearchParams({ view: 'workflows', studentType: 'ADVISING', requestType: type, advisorId, directoryReturnTo: '/coordinator/students?major=CS&page=2' });
    await go(origin); await wait("document.querySelector('.coordinator-workflow-table')");
    if (['slot_change', 'extra_hours'].includes(type)) {
      await click('button[aria-controls^="requests-"]'); await wait("document.querySelector('.coordinator-request-records')");
      await evaluate(`[...document.querySelectorAll('.coordinator-request-records a')].find(el => new URL(el.href).pathname === ${JSON.stringify(destination)}).click()`);
    } else await click('.coordinator-workflow-table .coordinator-row-primary');
    await wait(`location.pathname === ${JSON.stringify(destination)} && [...document.querySelectorAll('a')].some(el=>el.textContent.includes('Back to Pending Work'))`);
    check(await evaluate(`new URLSearchParams(location.search).get('pendingWorkReturnTo') === ${JSON.stringify(origin)}`), `${type} destination preserves exact Pending Work origin`);
    check(await evaluate("[...document.querySelectorAll('a,button')].filter(el=>/^Back to (Pending Work|Students|Extra-Hours Requests)$/.test(el.textContent.trim())).length === 1"), `${type} has one contextual Back action`);
    await cdp('Page.reload'); await wait("[...document.querySelectorAll('a')].some(el=>el.textContent.includes('Back to Pending Work'))");
    await screenshot(`request-return-${type}-desktop`);
    await evaluate("[...document.querySelectorAll('a')].find(el=>el.textContent.includes('Back to Pending Work')).click()");
    await wait("document.querySelector('.coordinator-workflow-table')");
    check(await evaluate(`location.pathname + location.search === ${JSON.stringify(origin)}`), `${type} Back returns to the original filters and view after refresh`);
    await go(destination); await wait("document.readyState === 'complete'"); await pause(100);
    check(!(await text()).includes('Back to Pending Work'), `${type} direct visit retains normal navigation`);
  }
  const swapOrigin = '/coordinator/pending-work?view=workflows&studentType=NORMAL&requestType=group_swap';
  await go(swapOrigin); await wait("document.querySelector('.coordinator-workflow-table')");
  await click('.coordinator-workflow-table .coordinator-row-primary');
  await wait("document.querySelector('.coordinator-journey-nav a')?.textContent.includes('Back to Pending Work')");
  const swapSchedule = await evaluate('location.pathname');
  await click('.coordinator-journey-nav a'); await wait("document.querySelector('.coordinator-workflow-table')");
  check(await evaluate(`location.pathname + location.search === ${JSON.stringify(swapOrigin)}`), 'group-swap schedule destination returns directly to its Pending Work origin');
  await go(swapSchedule); await wait("document.querySelector('.coordinator-journey-nav')");
  check(await evaluate("!document.querySelector('.coordinator-journey-nav').textContent.includes('Pending Work')"), 'direct schedule visit does not inherit stale Pending Work context');
  const summaryOrigin = '/coordinator/pending-work?view=summary&studentType=ADVISING&requestType=any';
  await go('/coordinator/exit-exams?' + new URLSearchParams({ pendingWorkReturnTo: summaryOrigin, existingQuery: 'retained' }));
  await wait("document.querySelector('.coordinator-exit-approve')");
  check(await evaluate("new URLSearchParams(location.search).get('existingQuery') === 'retained'"), 'destination query parameters remain intact');
  check(await evaluate("getComputedStyle(document.querySelector('.coordinator-exit-approve')).backgroundColor === getComputedStyle(document.querySelector('.coordinator-exit-exams h1')).color"), 'Exit Exam heading and primary approval action use matching navy');
  check(await evaluate("getComputedStyle(document.querySelector('.coordinator-exit-exams .text-amber-700')).color !== getComputedStyle(document.querySelector('.coordinator-exit-exams h1')).color"), 'Exit Exam pending status retains its semantic warning color');
  await screenshot('exit-exams-color-desktop');
  await evaluate("[...document.querySelectorAll('a')].find(el=>el.textContent.includes('Back to Pending Work')).click()"); await wait("document.querySelector('.coordinator-analysis-table')");
  check(await evaluate(`location.pathname + location.search === ${JSON.stringify(summaryOrigin)}`), 'request return supports the original Grouped Summary view');
  for (const invalid of ['https://evil.example/coordinator/pending-work', '/coordinator/pending-work?bad=%ZZ']) {
    await go('/coordinator/exit-exams?' + new URLSearchParams({ pendingWorkReturnTo: invalid })); await wait("document.querySelector('.coordinator-exit-exams')");
    check(!(await text()).includes('Back to Pending Work') && (await text()).includes('Back to Students'), 'unsafe request return context falls back to normal navigation');
  }
  const drills = [
    ['Student types', 'studentType', 'ADVISING', { requestType: 'any', advisorId }],
    ['Request types', 'requestType', 'extra_hours', { studentType: 'ADVISING', advisorId }],
    ['Advisors', 'advisorId', advisorId, { studentType: 'ADVISING', requestType: 'any' }],
  ];
  for (const [title, field, value, unrelated] of drills) {
    const origin = '/coordinator/pending-work?' + new URLSearchParams({ view: 'summary', ...unrelated, page: '2' });
    await go(origin); await wait("document.querySelector('.coordinator-analysis-table')");
    const label = field === 'studentType' ? 'Advising' : field === 'requestType' ? 'Extra Hours' : 'Dr. Mona Hassan';
    await evaluate(`document.querySelector('section[aria-label="${title}"] button[aria-label="Show workflows: ${label}"]').click()`);
    await wait("document.querySelector('.coordinator-workflow-table')");
    check(await evaluate(`new URLSearchParams(location.search).get(${JSON.stringify(field)}) === ${JSON.stringify(value)} && new URLSearchParams(location.search).get('view') === 'workflows'`), `${title} drill-down applies the supported filter and active view`);
    check(await evaluate(`${JSON.stringify(Object.entries(unrelated))}.every(([key,value]) => new URLSearchParams(location.search).get(key) === value)`), `${title} drill-down preserves unrelated filters`);
    check(await evaluate("[...document.querySelectorAll('.coordinator-student-meta')].every(el=>el.textContent.includes('Advising'))"), `${title} drill-down displays the expected matching students`);
    await evaluate("[...document.querySelectorAll('a')].find(el=>el.textContent.includes('Back to Grouped Summary')).click()"); await wait("document.querySelector('.coordinator-analysis-table')");
    check(await evaluate(`location.pathname + location.search === ${JSON.stringify(origin)}`), `${title} has an explicit return to its original summary`);
  }
  for (const [width, height, device] of [[1440, 1000, 'desktop'], [1280, 800, 'laptop'], [390, 844, 'mobile'], [320, 700, 'narrow-mobile']]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await go('/coordinator/pending-work'); await wait("document.querySelector('.coordinator-row-secondary')");
    check(await evaluate(`(() => { const parent=document.querySelector('.coordinator-row-secondary'); const rows=[...parent.children].map(el=>el.getBoundingClientRect()); return rows.every(rect=>Math.abs(rect.height-28)<1) && ${width > 800 ? 'rows.every(rect=>Math.abs(rect.top-rows[0].top)<1)' : 'rows.every(rect=>rect.right<=parent.getBoundingClientRect().right+1)'}; })()`), `row secondary actions have consistent height and alignment at ${width}px`);
    await evaluate("document.querySelector('.coordinator-row-secondary').scrollIntoView({block:'center'})"); await screenshot(`row-alignment-${device}`);
    await go('/coordinator/exit-exams?' + new URLSearchParams({ pendingWorkReturnTo: summaryOrigin })); await wait("document.querySelector('.coordinator-exit-approve')");
    check(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), `Exit Exam page has no horizontal overflow at ${width}px`);
    await screenshot(`exit-exams-color-${device}`);
  }
  check(mutations.length === 0, 'no mutation requests submitted');
  verifyExitDecision = true;
  await go('/coordinator/exit-exams'); await wait("document.querySelector('.coordinator-exit-approve')");
  await click('.coordinator-exit-exams tbody tr:nth-child(2) .guc-directory-student-link');
  await wait("document.querySelector('[role=dialog]')");
  check(await evaluate("document.querySelector('[role=dialog]').innerText.includes('Dr. Historical Reviewer') && document.querySelector('[role=dialog]').innerText.includes('Historical audit note.') && !document.querySelector('[role=dialog] textarea')"), 'Exit Exam list payload displays reviewer and historical note in a read-only dialog');
  await click('[aria-label="Close dialog"]');
  await click('.coordinator-exit-approve');
  const submit = 'button[form="decision-dialog-form"]';
  check(await evaluate(`document.querySelector(${JSON.stringify(submit)}).disabled`), 'Exit Exam decision requires an audit note');
  await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.includes('Reject Exit Exam')).click()");
  await evaluate(`(() => {
    const note = document.querySelector('#decision-response-note');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(note, '  Audited mock rejection.  ');
    note.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await wait(`!document.querySelector(${JSON.stringify(submit)}).disabled`);
  await click(submit);
  await wait("!document.querySelector('[role=dialog]') && document.querySelector('[role=status]')?.innerText.includes('rejected')");
  assert.deepEqual(exitDecisions, [{ decision: 'REJECTED', responseNote: 'Audited mock rejection.' }]);
  check(await evaluate("document.querySelector('.coordinator-exit-exams tbody tr').innerText.includes('CSEN 501') && document.querySelector('.coordinator-exit-exams tbody tr').innerText.includes('Nour Abdelrahman')"), 'Exit Exam retains the list row identity and course after a raw decision response');
  await click('.coordinator-exit-exams tbody tr:first-child .guc-directory-student-link');
  check(await evaluate("document.querySelector('[role=dialog]').innerText.includes('Dr. New Reviewer') && document.querySelector('[role=dialog]').innerText.includes('Audited mock rejection.') && !document.querySelector('[role=dialog] textarea')"), 'new Exit Exam audit record shows the decision endpoint reviewer and note');
  check(mutations.length === 0, 'only the explicitly mocked Exit Exam decision was sent');
}

async function verifyTermSelectors() {
  const student = `/coordinator/students/${students[0].id}`;
  const popup = '.acl-academic-term-dropdown[data-open]';
  const trigger = '.acl-academic-term-trigger';
  const press = async key => {
    const windowsVirtualKeyCode = { Escape: 27, Enter: 13, ArrowDown: 40 }[key];
    for (const type of ['keyDown', 'keyUp']) {
      await cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode });
    }
  };
  const visit = async (route, selector) => {
    await go(route);
    await wait(`location.pathname === ${JSON.stringify(route.split('?')[0])} && document.querySelector(${JSON.stringify(selector)}) &&
      !document.querySelector(${JSON.stringify(selector)}).disabled`);
  };
  const choose = async (selector, choice = 'Spring 2026/2027') => {
    await click(selector);
    await wait(`document.querySelector('${popup}')`);
    await evaluate(`[...document.querySelectorAll('${popup} [role=option]')].find(item => item.textContent.trim() === ${JSON.stringify(choice)}).click()`);
    await wait(`!document.querySelector('${popup}')`);
    await wait(`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(choice)})`);
  };
  const verifyRequest = (after, path, label) => check(calls.slice(after).some(call =>
    call.path === `/api${path}` && call.query.termId === springTerm._id), label);

  await go('/coordinator/student-group-assignment');
  await wait("document.querySelector('#ga-term:disabled')?.textContent.includes('Loading terms…')");
  await wait("document.querySelector('#ga-term:not(:disabled)')?.textContent.includes('Winter 2026/2027')");
  check(true, 'assignment keeps the term trigger disabled while academic terms load');

  await visit('/coordinator/standard-schedule-templates', '#template-term');
  await click('#template-term');
  await wait(`document.querySelector('${popup}')`);
  check(await evaluate(`(() => {
    const list = document.querySelector('${popup}');
    const selected = list.querySelector('[aria-selected="true"]');
    return list.scrollHeight > list.clientHeight && selected?.textContent.includes('Winter 2026/2027')
      && selected.getAttribute('data-selected') !== null && Boolean(selected.querySelector('svg'));
  })()`), 'template picker scrolls long lists and highlights the original default with a checkmark');
  await evaluate(`document.querySelector('${popup}').scrollTop = 1000`);
  check(await evaluate(`document.querySelector('${popup}').scrollTop > 0`), 'academic term options scroll in the shared popup');
  await press('Escape');
  await wait(`!document.querySelector('${popup}')`);
  await click('#template-term');
  await wait(`document.querySelector('${popup} [aria-selected="true"]')`);
  await evaluate(`document.querySelector('${popup} [aria-selected="true"]').focus()`);
  const templateCalls = calls.length;
  await press('ArrowDown');
  await press('Enter');
  await wait("document.querySelector('#template-term').textContent.includes('Spring 2026/2027')");
  for (let retry = 0; retry < 30 && !calls.slice(templateCalls).some(call => call.path === '/api/standard-schedule-templates' && call.query.termId === springTerm._id); retry++) await pause(30);
  verifyRequest(templateCalls, '/standard-schedule-templates', 'keyboard term change reloads schedule templates');
  await wait("document.querySelector('.schedule-templates-page [role=status] button')?.textContent.includes('Reset Filters')");
  await click('.schedule-templates-page [role=status] button');
  await wait("document.querySelector('#template-term').textContent.includes('Winter 2026/2027')");
  check(await evaluate("document.activeElement.id === 'template-term'"), 'template reset restores the original term and trigger focus');

  for (const [route, selector, path, label] of [
    [`${student}/academic-records`, '#coordinator-academic-term', `/students/${students[0].id}/schedule`, 'Academic Records current courses'],
    [`/coordinator/students/${students[2].id}/academic-records`, '#academic-records-term', `/advising-students/${students[2].id}/academic-history`, 'Academic Records fallback'],
    [`${student}/academic-records?tab=mandatory-courses`, '#candidate-term', `/students/${students[0].id}/mandatory-course-candidates`, 'Mandatory Courses'],
    [`${student}/schedule`, '#staff-schedule-term', `/students/${students[0].id}/schedule`, 'Student Schedule'],
    [`${student}/scheduling-review`, '#staff-term', `/students/${students[0].id}/schedule`, 'Scheduling Review'],
    [`${student}/bachelor-project`, trigger, `/students/${students[0].id}/bachelor-project/options`, 'Bachelor Project'],
  ]) {
    await visit(route, selector);
    const after = calls.length;
    await choose(selector);
    await wait("document.querySelector('.acl-academic-term-trigger') && !document.querySelector('.acl-academic-term-dropdown[data-open]')");
    for (let retry = 0; retry < 30 && !calls.slice(after).some(call => call.path === `/api${path}` && call.query.termId === springTerm._id); retry++) await pause(30);
    verifyRequest(after, path, label + ' reloads data using the original term ID');
  }

  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await visit(`${student}/graduation-plan`, trigger);
  await evaluate(`document.querySelector('${trigger}').scrollIntoView({ block: 'center', inline: 'center' })`);
  await click(trigger);
  await wait(`document.querySelector('${popup}')`);
  check(await evaluate(`(() => {
    const list = document.querySelector('${popup}');
    const bounds = list.getBoundingClientRect();
    return bounds.top >= 0 && bounds.left >= -1 && bounds.right <= innerWidth + 1
      && list.textContent.includes('Not Assigned') && list.textContent.includes('Sem 10 - Final')
      && list.textContent.includes('Fulfill via Approved Exit Exam');
  })()`), 'graduation popup stays within the mobile viewport and retains special choices and term details');
  await press('Escape');
  await wait(`!document.querySelector('${popup}')`);
  await choose(trigger, 'Spring 2026/2027 (Sem 10 - Final)');
  await choose(trigger, 'Fulfill via Approved Exit Exam');
  await choose(trigger, '— Not Assigned —');
  check(mutations.length === 0, 'all selector changes were read-only or unsaved fixture edits');
}

async function verifyAccountProfile() {
  const profile = '.professional-profile';
  await cdp('Page.bringToFront');
  await cdp('Browser.grantPermissions', { origin: base, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  const bounds = `Array.from(document.querySelectorAll(
    '${profile}__heading, ${profile}__cover, ${profile}__avatar, ${profile}__identity-copy, ${profile}__info-card, ${profile}__academic, ${profile}__academic-tile, ${profile}__about'
  ), (element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height];
  })`;

  const centered = `(() => {
    const page = document.querySelector('${profile}');
    const boundsOf = (part) => page.querySelector('${profile}__' + part).getBoundingClientRect();
    const [hero, cover, avatar, badge, university] =
      ['hero', 'cover', 'avatar', 'role', 'university'].map(boundsOf);
    const name = page.querySelector('#professional-profile-name').getBoundingClientRect();
    const corners = getComputedStyle(page.querySelector('${profile}__avatar'));
    const center = rect => rect.left + rect.width / 2;
    return page.querySelector('h1.sr-only')?.textContent === 'My Profile' &&
      page.querySelectorAll('${profile}__heading p').length === 1 &&
      page.querySelector('${profile}__heading p').textContent === 'Your workspace' &&
      Math.abs(avatar.width - avatar.height) < 1 &&
      [corners.borderTopLeftRadius, corners.borderTopRightRadius,
        corners.borderBottomRightRadius, corners.borderBottomLeftRadius].every(radius => radius === '25%') &&
      [avatar, name, badge, university].every(rect => Math.abs(center(rect) - center(hero)) < 1) &&
      Math.abs(avatar.top + avatar.height / 2 - cover.bottom) < 1 &&
      (innerWidth < 1200 || (avatar.width >= 150 && avatar.width <= 170)) &&
      avatar.bottom < name.top && name.bottom <= badge.top && badge.bottom <= university.top;
  })()`;

  const openFromMenu = async () => {
    await wait(`document.querySelector('[aria-label="Account menu"]')`);
    await click('[aria-label="Account menu"]');
    await wait("Array.from(document.querySelectorAll('[role=menuitem]')).some(item => item.textContent.includes('My profile'))");
    await evaluate("Array.from(document.querySelectorAll('[role=menuitem]')).find(item => item.textContent.includes('My profile')).click()");
  };

  for (const [width, height, entry, open] of [
    [1440, 1000, 'account menu', openFromMenu],
    [768, 1000, 'tablet direct entry', () => go('/profile')],
    [390, 844, 'direct entry', () => go('/profile')],
    [390, 844, 'refresh', () => cdp('Page.reload')],
  ]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await open();
    await wait(`document.querySelector('.guc-shell-content ${profile}[data-loading]')`);
    check(await evaluate(`!document.querySelector('.acl-profile') &&
      document.querySelector('${profile}__heading h1.sr-only')?.textContent === 'My Profile' &&
      document.querySelector('${profile}__heading p').textContent === 'Your workspace' &&
      document.querySelector('${profile}__heading').querySelectorAll('p').length === 1 &&
      document.querySelector('.profile-picture-camera--placeholder') &&
      !document.querySelector('[aria-label="Edit profile picture"]') &&
      document.querySelectorAll('${profile}__info-card').length === 2 &&
      !document.querySelector('${profile}__cover img') &&
      getComputedStyle(document.querySelector('${profile}__cover')).animationName === 'professional-profile-shimmer'`),
    `Coordinator skeleton appears for ${entry} at ${width}px`);
    check(await evaluate(centered), `Coordinator skeleton centers the rounded-square avatar and identity at ${width}px`);
    const loadingBounds = await evaluate(bounds);
    await screenshot(`account-profile-loading-${entry.replaceAll(' ', '-')}`);
    await wait(`document.querySelector('${profile}__cover img')?.naturalWidth > 0 &&
      document.querySelector('${profile}').getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
    check(await evaluate(centered), `Coordinator profile centers the rounded-square avatar and identity at ${width}px`);
    check(await evaluate(`document.querySelector('${profile}__heading h1.sr-only') &&
      document.querySelector('${profile}__heading').querySelectorAll('p').length === 1 &&
      Boolean(document.querySelector('[aria-label="Edit profile picture"]'))`), `Coordinator compact heading and camera appear at ${width}px`);
    const loadedBounds = await evaluate(bounds);
    check(loadingBounds.length === 7 && loadingBounds.every((rect, i) =>
      rect.every((value, j) => Math.abs(value - loadedBounds[i][j]) < 1)),
    `Coordinator profile geometry is stable after ${entry} at ${width}px`);
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await wait(`document.querySelector('${profile}__cover img')?.naturalWidth > 0`);
  check(await evaluate(`(() => {
    const page = document.querySelector('${profile}');
    const name = page.querySelector('#professional-profile-name');
    const banner = page.querySelector('${profile}__cover').getBoundingClientRect();
    const avatar = page.querySelector('${profile}__avatar');
    const avatarBounds = avatar.getBoundingClientRect();
    return name.textContent === ${JSON.stringify(coordinatorProfile.fullName)}
      && page.textContent.includes(${JSON.stringify(coordinatorProfile.gucEmail)})
      && avatar.textContent === 'SN' && page.querySelector('${profile}__role').textContent === 'Coordinator'
      && banner.height >= 220 && banner.height <= 260
      && avatarBounds.top < banner.bottom && avatarBounds.bottom > banner.bottom;
  })()`), 'authenticated name, initials, email, and role appear with the overlapping avatar and local cover');

  await wait(`document.querySelector('[aria-label="Copy GUC email"]')`);
  await click('[aria-label="Copy GUC email"]');
  await wait("document.querySelector('.professional-profile__copy-status')?.textContent === 'Email copied.'");
  await wait(`document.querySelector('${profile}').getAnimations({ subtree: true }).every((animation) => animation.playState === 'finished')`);
  const clipboard = await cdp('Runtime.evaluate', { expression: 'navigator.clipboard.readText()', awaitPromise: true, returnByValue: true });
  check(clipboard.result.value === coordinatorProfile.gucEmail, 'Copy writes the exact email and announces success');

  for (const [width, height] of [[1440, 1000], [768, 1000], [390, 844], [320, 700]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await wait(`innerWidth === ${width}`);
    check(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1 &&
      document.querySelector('${profile}__about').textContent.includes('Responsible for managing academic scheduling')`),
    `profile and About content fit at ${width}px`);
    await screenshot(`account-profile-${width}`);
  }
  await verifyProfilePicture(openFromMenu, centered, '/coordinator/pending-work');
  savedPictures.set(coordinatorProfile.gucEmail, 'winter-cat');
  profileFixture = { ...coordinatorProfile, fullName: 'Nour Abdelrahman Mohamed El-Sayed — Long Coordinator Name' };
  await go('/profile?fixture=long-name');
  await wait(`document.querySelector('.guc-shell-content ${profile}[data-loading]')`);
  const longNameLoadingBounds = await evaluate(bounds);
  await wait(`document.querySelector('${profile}__cover img')?.naturalWidth > 0 &&
    document.querySelector('${profile}').getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
  check(await evaluate(centered), 'long Coordinator name wraps below the avatar with the badge and university centered');
  const longNameLoadedBounds = await evaluate(bounds);
  check(longNameLoadingBounds.every((rect, i) => rect.every((value, j) =>
    Math.abs(value - longNameLoadedBounds[i][j]) < 1)), 'long Coordinator name retains the same skeleton geometry at 320px');
  profileFixture = coordinatorProfile;

  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  check(await evaluate(`getComputedStyle(document.querySelector('${profile}__hero')).animationName === 'none'`),
    'profile entrance motion respects reduced motion');

  await go('/profile?fixture=reduced-motion');
  await wait(`document.querySelector('.guc-shell-content ${profile}[data-loading]')`);
  check(await evaluate(`getComputedStyle(document.querySelector('${profile}__cover')).animationName === 'none'`),
    'Coordinator skeleton shimmer respects reduced motion');

  profileFailure = true;
  await go('/profile?fixture=error');
  await wait("location.search === '?fixture=error' && document.querySelector('.acl-profile__state [role=alert]')");
  check((await text()).includes('Try Again'), 'profile request errors retain the existing retry state');
  profileFailure = false;

  await cdp('Emulation.setEmulatedMedia', { features: [] });
  for (const [role, label, home, studentType] of [
    ['ADVISOR', 'Advisor', '/advisor/students'],
    ['ADMINISTRATOR', 'Administrator', '/admin/academic-terms'],
    ['NORMAL_STUDENT', 'Normal Student', '/student/schedule', 'NORMAL'],
    ['ADVISING_STUDENT', 'Advising Student', '/student/academic-records', 'ADVISING'],
  ]) {
    const advising = studentType === 'ADVISING';
    profileAuthRole = role;
    profileFixture = {
      fullName: `${label} Fixture`, gucEmail: `${role.toLowerCase()}@guc.edu.eg`,
      role: studentType ? 'STUDENT' : role, studentType, studentNumber: '64-12345',
      major: 'CS', currentSemester: 6, academicStanding: advising ? 'probation' : 'good_academic_standing',
      scheduleStatus: advising ? 'draft' : 'schedule_assigned',
      assignedAdvisor: advising ? { fullName: 'Dr. Mona Hassan', gucEmail: 'mona@guc.edu.eg' } : null,
    };
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await go('/login');
    await wait("document.querySelector('#login-email')");
    await changeInput('#login-email', profileFixture.gucEmail);
    await changeInput('#login-password', 'local-fixture-password');
    await click('button[type=submit]');
    await wait(`location.pathname === ${JSON.stringify(home)}`);
    await openFromMenu();
    await wait(`document.querySelector('.guc-shell-content ${profile}[data-loading]')`);
    const tiles = advising ? 8 : studentType ? 7 : 0;
    check(await evaluate(centered), `${label} skeleton uses the shared centered profile`);
    check(await evaluate(`!document.querySelector('.acl-profile') &&
      document.querySelectorAll('${profile}__academic-tile').length === ${tiles} &&
      getComputedStyle(document.querySelector('${profile}__cover')).animationName === 'professional-profile-shimmer'`),
    `${label} shows the approved skeleton with ${tiles} academic tiles`);
    await wait(`document.querySelector('${profile}__cover img')?.naturalWidth > 0`);
    check(await evaluate(centered), `${label} profile uses the shared centered layout`);
    check(await evaluate(`!document.querySelector('.guc-shell-avatar [data-preset], .guc-shell-avatar img') &&
      Boolean(document.querySelector('[aria-label="Edit profile picture"]'))`),
    `${label} has its own avatar and editor after switching accounts`);
    const initials = profileFixture.fullName.split(' ').slice(0, 2).map(part => part[0]).join('');
    check(await evaluate(`document.querySelector('#professional-profile-name').textContent === ${JSON.stringify(profileFixture.fullName)} &&
      document.querySelector('${profile}__role').textContent === ${JSON.stringify(label)} &&
      document.querySelector('${profile}__avatar').textContent === ${JSON.stringify(initials)} &&
      document.querySelectorAll('${profile}__academic-tile').length === ${tiles}`),
    `${label} displays fixture identity and expected academic section`);

    if (studentType) {
      const actual = await evaluate(`Array.from(document.querySelectorAll('${profile}__academic-tile'),
        tile => [tile.querySelector('dt').textContent, tile.querySelector('dd').textContent])`);
      assert.deepEqual(actual, [
        ['Student ID', '64-12345'], ['Student Type', advising ? 'Advising' : 'Normal'],
        ['Major', 'CS'], ['Current Semester', '6'], ['Academic Standing', advising ? 'Probation' : 'Good Academic Standing'],
        ['Schedule Status', advising ? 'Draft' : 'Schedule Assigned'], ['Assigned Advisor', advising ? 'Dr. Mona Hassan' : 'Not Assigned'],
        ...(advising ? [['Advisor GUC Email', 'mona@guc.edu.eg']] : []),
      ]);
      check(await evaluate(`document.querySelectorAll('${profile}__academic-tile .guc-workflow-badge').length === 2 &&
        ${advising ? `Boolean(document.querySelector('a[href="mailto:mona@guc.edu.eg"]'))` : 'true'}`),
      `${label} retains all academic values, semantic badges and applicable advisor email`);
    }

    await click('[aria-label="Copy GUC email"]');
    await wait("document.querySelector('.professional-profile__copy-status')?.textContent === 'Email copied.'");
    const copied = await cdp('Runtime.evaluate', { expression: 'navigator.clipboard.readText()', awaitPromise: true, returnByValue: true });
    check(copied.result.value === profileFixture.gucEmail, `${label} copies the exact authenticated email`);
    for (const [width, height] of [[768, 1000], [390, 844]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await wait(`innerWidth === ${width}`);
      check(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1 &&
        Boolean(document.querySelector('${profile}__about'))`), `${label} profile fits at ${width}px`);
    }
    await wait(`document.querySelector('${profile}').getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
    await screenshot(`account-profile-${role.toLowerCase()}-mobile`);
    await cdp('Page.reload');
    await wait(`document.querySelector('${profile}[data-loading]') &&
      !document.querySelector('.guc-shell-content')`);
    check(await evaluate(centered) && await evaluate(`!document.querySelector('${profile}__academic') &&
      !document.querySelector('[aria-label="Edit profile picture"]')`),
    `${label} refresh uses the centered neutral skeleton before session restoration`);
    await wait(`document.querySelector('.guc-shell-content ${profile}[data-loading]')`);
    const loadingBounds = await evaluate(bounds);
    await wait(`document.querySelector('${profile}__cover img')?.naturalWidth > 0 &&
      document.querySelector('${profile}').getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
    const loadedBounds = await evaluate(bounds);
    check(loadingBounds.length === loadedBounds.length && loadingBounds.every((rect, i) =>
      rect.every((value, j) => Math.abs(value - loadedBounds[i][j]) < 1)),
    `${label} skeleton and loaded layout align on mobile after refresh`);
    await verifyProfilePicture(openFromMenu, centered, home);
    assert.equal(savedPictures.get(coordinatorProfile.gucEmail), 'winter-cat');
  }
  assert.deepEqual(mutations, []);
}


async function verifyProfilePicture(openFromMenu, centered, home) {
  const { fullName, gucEmail } = profileFixture;
  const initials = fullName.split(' ').slice(0, 2).map(part => part[0]).join('');
  const changes = () => fixturePictureChanges.get(gucEmail) ?? [];
  const button = async (region, name) => {
    const selector = JSON.stringify(region);
    const label = JSON.stringify(name);
    const expression = `Array.from(document.querySelectorAll(${selector})).find(node => node.textContent.trim() === ${label})`;
    await wait(expression, name);
    await evaluate(`${expression}.click()`);
  };
  const edit = async name => {
    await wait("document.querySelector('[aria-label=\"Edit profile picture\"]')");
    await click('[aria-label="Edit profile picture"]');
    await button('[role=menuitem]', name);
    await wait("document.querySelector('.profile-picture-dialog')");
  };
  const picker = "document.querySelector('.profile-picture-dialog input[type=file]')";
  const dialogButton = name => button('.profile-picture-dialog button', name);

  await edit('Upload a photo');
  await evaluate(`(() => {
    const files = new DataTransfer();
    files.items.add(new File(['invalid'], 'invalid.png', { type: 'image/png' }));
    const picker = ${picker};
    picker.files = files.files;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait("document.querySelector('.profile-picture-error')?.textContent.includes('JPEG, PNG, or WebP')");
  check(changes().length === 0, 'invalid photo is rejected before an upload request');

  await evaluate(`(async () => {
    const image = document.createElement('canvas');
    image.width = 300;
    image.height = 180;
    const context = image.getContext('2d');
    context.fillStyle = '#a46c44';
    context.fillRect(0, 0, 300, 180);
    context.fillStyle = '#f0dec4';
    context.fillRect(0, 0, 150, 180);
    const blob = await new Promise(resolve => image.toBlob(resolve, 'image/png'));
    const files = new DataTransfer();
    files.items.add(new File([blob], 'photo.png', { type: blob.type }));
    const picker = ${picker};
    picker.files = files.files;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait("document.querySelector('.profile-picture-preview')");
  const cropSample = "document.querySelector('.profile-picture-preview').getContext('2d').getImageData(100, 100, 1, 1).data[0]";
  const originalSample = await evaluate(cropSample);
  await evaluate(`(() => {
    const controls = document.querySelectorAll('.profile-picture-crop-controls input');
    for (const [input, value] of [[controls[0], '2'], [controls[1], '100']]) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  })()`);
  await wait(`${cropSample} !== ${originalSample}`, 'zoom and positioning update the crop');
  const previewSample = await evaluate(cropSample);
  await screenshot('account-profile-photo-crop-mobile');
  await dialogButton('Save');
  await wait("document.querySelector('.profile-picture-dialog')?.textContent.includes('Saving…')");
  await wait("document.querySelector('.professional-profile__avatar img')?.naturalWidth === 384 && document.querySelector('.guc-shell-avatar img')?.naturalWidth === 384");
  check(await evaluate(centered), `${profileAuthRole} crop preserves the frame and synchronizes the header`);
  check(await evaluate(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 384;
    const context = canvas.getContext('2d');
    context.drawImage(document.querySelector('.professional-profile__avatar img'), 0, 0);
    return Math.abs(context.getImageData(100, 100, 1, 1).data[0] - ${previewSample}) < 10;
  })()`), 'saved photo matches the selected zoom and crop');
  assert.deepEqual(changes(), ['photo']);

  await edit('Choose an avatar');
  await click('input[value="evergreen"]');
  await dialogButton('Cancel');
  await wait("!document.querySelector('.profile-picture-dialog')");
  check(changes().length === 1, 'cancel leaves the photo in place');
  await edit('Choose an avatar');
  await click('input[value="campus"]');
  await dialogButton('Save');
  const presetInBoth = "document.querySelector('.professional-profile__avatar [data-preset=campus]') && document.querySelector('.guc-shell-avatar [data-preset=campus]')";
  await wait(presetInBoth);
  check(changes()[1] === 'preset', 'choosing a preset replaces the uploaded photo in both avatars');
  await click('[aria-label="Account menu"]');
  await wait("document.querySelector('.wallet-account-menu [data-preset=campus]')");
  check(true, 'account dropdown immediately displays the saved preset');
  await cdp('Page.reload');
  await wait(presetInBoth);
  check(true, 'saved preset survives a profile refresh');

  await click('[aria-label="Account menu"]');
  await button('[role=menuitem]', 'Sign out');
  await button('[role=alertdialog] button', 'Logout');
  await wait("location.pathname === '/login' && document.querySelector('#login-email')");
  await changeInput('#login-email', gucEmail);
  await changeInput('#login-password', 'local-fixture-password');
  await click('button[type=submit]');
  await wait(`location.pathname === ${JSON.stringify(home)}`);
  await openFromMenu();
  await wait(presetInBoth);
  check(true, 'saved preset survives sign-out and re-login');

  await edit('Remove profile picture');
  await dialogButton('Remove');
  await wait(`document.querySelector('.professional-profile__avatar')?.textContent === ${JSON.stringify(initials)} &&
    document.querySelector('.guc-shell-avatar')?.textContent.trim() === ${JSON.stringify(initials[0])}`);
  assert.deepEqual(changes(), ['photo', 'preset', 'remove']);
  check(true, 'removal restores initials in the profile and header');
}
