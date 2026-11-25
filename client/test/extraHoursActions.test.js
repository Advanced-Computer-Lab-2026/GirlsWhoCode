import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { decisionFormSchema, extraHoursFormSchema } from '../src/features/extra-hours/formSchemas.js';

async function setup(t, kind) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  let cursor = 0;
  const states = [], refs = [];
  const runtime = {
    values: kind === 'decision' ? { decision: 'approved', responseNote: 'Reviewed.' } : { courses: { a: { selected: true, hours: 2 }, b: { selected: true, hours: 1 } } },
    calls: [], saved: 0, navigations: [], search: new URLSearchParams(),
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; },
    useRef(initial) { const i = cursor++; return refs[i] ??= { current: initial }; },
    useForm() { return { register: name => ({ name }), control: {}, formState: { errors: runtime.formErrors ?? {}, isValid: runtime.isValid ?? true, isSubmitting: runtime.isSubmitting ?? false }, handleSubmit: callback => event => {
      event.preventDefault();
      const result = (kind === 'decision' ? decisionFormSchema : extraHoursFormSchema).safeParse(runtime.values);
      if (result.success) return callback(result.data);
    } }; },
    request(...args) { return new Promise((resolve, reject) => runtime.calls.push({ args, resolve, reject })); },
  };
  globalThis.__extraHoursActions = runtime;
  const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, plugins: [{
    name: 'extra-hours-action-boundaries', enforce: 'pre',
    resolveId(id) { if (id.startsWith('virtual:eh-')) return `\0${id}`; },
    load(id) {
      if (id === '\0virtual:eh-hooks') return `const r=globalThis.__extraHoursActions; export const useState=(...a)=>r.useState(...a); export const useRef=(...a)=>r.useRef(...a); export const useEffect=()=>{}; export const useCallback=f=>f;`;
      if (id === '\0virtual:eh-form') return `const r=globalThis.__extraHoursActions; export const useForm=()=>r.useForm(); export const useWatch=()=>r.values.courses;`;
      if (id === '\0virtual:eh-router') return `export {Link} from 'react-router-dom'; export const useNavigate=()=> (...a)=>globalThis.__extraHoursActions.navigations.push(a); export const useParams=()=>({studentId:'student-1'}); export const useLocation=()=>({search:'?'+globalThis.__extraHoursActions.search}); export const useSearchParams=()=>[globalThis.__extraHoursActions.search,value=>{globalThis.__extraHoursActions.search=new URLSearchParams(value);}];`;
    },
    transform(code, id) {
      if (id.endsWith('/usePendingWorkReturn.js')) return code.replace("from 'react-router-dom';", "from 'virtual:eh-router';");
      if (id.endsWith('/ExtraHoursDetails.jsx') || id.endsWith('/ExtraHoursCreate.jsx') || id.endsWith('/DecisionForm.jsx')) return code
        .replace("from 'react';", "from 'virtual:eh-hooks';")
        .replace("from 'react-hook-form';", "from 'virtual:eh-form';")
        .replace("from 'react-router-dom';", "from 'virtual:eh-router';")
        + (id.endsWith('/ExtraHoursDetails.jsx') ? '\nexport { DecisionForm };' : '');
      if (id.endsWith('/useExtraHoursResource.js')) return `export const useExtraHoursResource=()=>globalThis.__extraHoursActions.resource;`;
      if (id.endsWith('/api/extraHours.js')) return `export const decideExtraHours=(...a)=>globalThis.__extraHoursActions.request(...a); export const createExtraHours=decideExtraHours; export const getExtraHours=()=>{}; export const getExtraHoursContext=()=>{}; export const getExtraHoursTerms=()=>{};`;
    },
  }] });
  t.after(async () => { await vite.close(); delete globalThis.__extraHoursActions; });
  const mod = await vite.ssrLoadModule(`/src/features/extra-hours/${kind === 'decision' ? 'ExtraHoursDetails' : 'ExtraHoursCreate'}.jsx`);
  return { runtime, renderPage() { cursor = 0; return mod.ExtraHoursCreate(); }, renderDetails(role) { cursor = 0; return mod.ExtraHoursDetails({ role }); }, render(props) { cursor = 0; return (kind === 'decision' ? mod.DecisionForm : mod.RequestForm)(props); }, html(tree) { return renderToStaticMarkup(createElement(MemoryRouter, null, tree)); } };
}
const event = value => ({ preventDefault() {}, nativeEvent: { submitter: value ? { value } : null } });

test('87 actual decision form sends explicit approve/reject with trimmed note and version, prevents duplicates and preserves failures', async t => {
  const app = await setup(t, 'decision');
  const props = { request: { id: 'request-1', updatedAt: '2026-11-07T12:00:00.000Z' }, onSaved: decision => { app.runtime.saved++; app.runtime.savedDecision = decision; } };
  const initial = app.html(app.render(props));
  assert.match(initial, /<label for="coordinator-response-note"/);
  assert.match(initial, /<textarea[^>]*id="coordinator-response-note"/);
  assert.match(initial, /Explain your decision to the Advisor and student\.\.\./);
  assert.match(initial, /Maximum 2,000 characters/);
  assert.match(initial, /maxLength="2000"/);
  await app.render(props).props.onSubmit(event());
  assert.equal(app.runtime.calls.length, 0);
  assert.match(app.html(app.render(props)), /Choose Approve request or Reject request/);
  app.runtime.values.responseNote = ' ';
  await app.render(props).props.onSubmit(event('approved'));
  assert.equal(app.runtime.calls.length, 0);
  for (const decision of ['rejected', 'approved']) {
    app.runtime.values.responseNote = '  Reviewed.  ';
    const pending = app.render(props).props.onSubmit(event(decision));
    const call = app.runtime.calls.at(-1), count = app.runtime.calls.length;
    await app.render(props).props.onSubmit(event(decision));
    assert.equal(app.runtime.calls.length, count);
    assert.deepEqual(call.args.slice(0, 2), ['request-1', { decision, responseNote: 'Reviewed.', expectedUpdatedAt: props.request.updatedAt }]);
    if (decision === 'rejected') {
      call.reject(new Error('Another decision won.'));
      await pending;
      assert.equal(app.runtime.saved, 0);
      assert.match(app.html(app.render(props)), /Another decision won/);
      assert.equal(app.runtime.values.responseNote, '  Reviewed.  ');
    } else { call.resolve({}); await pending; assert.equal(app.runtime.saved, 1); assert.equal(app.runtime.savedDecision, decision); }
  }
});

test('83 actual request form itemizes new/repeated prices and submits selected course IDs only, with errors retained and duplicate prevention', async t => {
  const app = await setup(t, 'create');
  const context = { studentId: 'student-1', studentNumber: '83-00001', termId: 'term-1', termLabel: 'Winter',
    eligibility: { eligible: true, checks: { probation: false, policyNote: 'Internal requirement 113 applicability clarification; TA confirmation.' } }, courses: [
      { courseId: 'a', courseCode: 'NEW101', name: 'New course', creditHours: 2, courseCategory: 'new', pricePerHourPiasters: 80000 },
      { courseId: 'b', courseCode: 'REP101', name: 'Repeated course', creditHours: 1, courseCategory: 'repeated', pricePerHourPiasters: 100000 },
    ] };
  const props = { context };
  const html = app.html(app.render(props));
  assert.doesNotMatch(html, /requirement 113|TA confirmation|applicability clarification|Requests within the three-hour ceiling/);
  assert.match(html, /eh-course-option/);
  assert.match(html, /eh-course-code/);
  assert.match(html, /eh-course-name/);
  assert.match(html, /eh-hours-input/);
  assert.match(html, /aria-label="Estimated request cost"/);
  for (const value of ['NEW101', 'REP101', '800.00', '1,600.00', '1,000.00', '2,600.00']) assert.ok(html.includes(value));
  app.runtime.values.courses.b = { selected: false, hours: -1 };
  let pending = app.render(props).props.onSubmit(event());
  const first = app.runtime.calls[0];
  await app.render(props).props.onSubmit(event());
  assert.equal(app.runtime.calls.length, 1);
  assert.deepEqual(first.args[0], { studentId: 'student-1', termId: 'term-1', requestedCourses: [{ courseId: 'a', requestedHours: 2 }] });
  first.reject(new Error('Eligibility changed.')); await pending;
  assert.equal(app.runtime.navigations.length, 0);
  assert.match(app.html(app.render(props)), /Eligibility changed/);
  assert.equal(app.runtime.values.courses.a.selected, true);
  pending = app.render(props).props.onSubmit(event());
  app.runtime.calls[1].resolve({ data: { id: 'new-request' } }); await pending;
  assert.deepEqual(app.runtime.navigations, [['/advisor/extra-hours/new-request', { replace: true }]]);
});

test('87 details are actionable only for Coordinator pending submitted unsettled requests; finalized history stays read-only', async t => {
  const app = await setup(t, 'decision');
  const request = { id: 'request-1', studentName: 'Student', requestingAdvisor: { name: 'Advisor' }, coordinatorDecision: 'pending', requestStatus: 'submitted', settlementStatus: 'not_started', requestedCourses: [], totalAmountPiasters: 0 };
  const html = (changes, role = 'coordinator') => {
    app.runtime.resource = { loading: false, error: '', data: { data: { ...request, ...changes } }, retry() {} };
    return app.html(app.renderDetails(role));
  };
  assert.match(html({}), /Approve request/);
  for (const role of ['advisor', 'coordinator', 'student']) {
    const page = html({}, role);
    assert.match(page, new RegExp(`href="/${role}/extra-hours"`));
    assert.match(page, /eh-back-button/);
    assert.match(page, role === 'student' ? /Back to My Extra-Hours Requests/ : /Back to Extra-Hours Requests/);
    assert.equal((page.match(/Back to (?:My )?Extra-Hours Requests/g) ?? []).length, 1);
    assert.match(page, /focus-visible:ring-3/);
  }
  app.runtime.search.set('pendingWorkReturnTo', '/coordinator/pending-work?view=summary&requestType=extra_hours');
  assert.match(html({}), /Back to Pending Work/);
  assert.doesNotMatch(html({}), /Back to Extra-Hours Requests/);
  assert.doesNotMatch(html({}, 'advisor'), /Back to Pending Work/);
  app.runtime.search.set('pendingWorkReturnTo', 'https://evil.example');
  assert.doesNotMatch(html({}), /Back to Pending Work/);
  app.runtime.search = new URLSearchParams();
  const actionable = html({});
  const charges = actionable.indexOf('Itemized course charges');
  const summary = actionable.indexOf('id="eligibility-snapshot-heading"');
  const note = actionable.indexOf('<textarea');
  const history = actionable.indexOf('Status and decision history');
  assert.ok(charges < summary && summary < note && note < history);
  assert.equal((actionable.match(/<form/g) ?? []).length, 1);
  assert.equal((actionable.match(/<textarea/g) ?? []).length, 1);
  assert.match(actionable, /maxLength="2000" required=""/);
  assert.match(actionable, /Review the eligibility checks and itemized costs above before approving or rejecting this request\./);
  assert.match(actionable, /eh-coordinator-decision/);
  assert.doesNotMatch(actionable, /<details|View full eligibility evidence|Eligibility review/);
  assert.doesNotMatch(html({}, 'advisor'), /Eligibility review|View full eligibility evidence/);
  assert.doesNotMatch(html({ coordinatorDecision: 'approved' }), /Eligibility review|View full eligibility evidence/);
  for (const changes of [{ coordinatorDecision: 'approved' }, { coordinatorDecision: 'rejected' }, { requestStatus: 'cancelled' }, { requestStatus: 'withdrawn' }, { settlementStatus: 'paid' }, { settlementStatus: 'refunded' }]) assert.doesNotMatch(html(changes), /<form|Approve request|Reject request/);
  for (const role of ['advisor', 'student']) assert.doesNotMatch(html({}, role), /<form|Approve request|Reject request/);
  const finalized = html({ coordinatorDecision: 'approved', requestStatus: 'cancelled', settlementStatus: 'refunded', responseNote: 'Recorded Coordinator decision.' });
  assert.match(finalized, /Recorded Coordinator decision/);
  assert.match(finalized, /Read only/);
  assert.match(finalized, /Historical approved request/);
});

test('87 decision form exposes pending state and disables the note and both actions without hiding required guidance', async t => {
  const app = await setup(t, 'decision');
  app.runtime.isSubmitting = true;
  const html = app.html(app.render({ request: { id: 'request-1' }, onSaved() {} }));
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /Saving decision/);
  assert.equal((html.match(/ disabled=""/g) ?? []).length, 3);
  app.runtime.isSubmitting = false;
  app.runtime.formErrors = { responseNote: { message: 'Provide a response note.' } };
  const invalid = app.html(app.render({ request: { id: 'request-1' }, onSaved() {} }));
  assert.match(invalid, /aria-invalid="true"/);
  assert.match(invalid, /aria-describedby="response-help response-error"/);
  assert.match(invalid, /id="response-error" role="alert"/);
});

test('request creation uses the shared back button and labelled term field without changing term/student context', async t => {
  const app = await setup(t, 'create');
  app.runtime.resource = { loading: false, error: '', data: { data: [{ id: 'term-1', academicYear: '2026/2027', season: 'WINTER' }] } };
  const page = app.renderPage();
  const html = app.html(page);
  assert.match(html, /Back to Extra-Hours Requests/);
  assert.match(html, /eh-back-button/);
  assert.match(html, /href="\/advisor\/extra-hours"/);
  assert.match(html, /<label for="extra-hours-term"/);
  assert.match(html, /<select id="extra-hours-term"/);
  assert.match(html, /eh-term-field/);
  function find(node, predicate) { if (!node || typeof node !== 'object') return; if (predicate(node)) return node; for (const child of [node.props?.children].flat(Infinity)) { const result = find(child, predicate); if (result) return result; } }
  const select = find(page, node => node.type === 'select');
  select.props.onChange({ target: { value: 'term-1' } });
  assert.equal(app.runtime.search.get('termId'), 'term-1');
  const context = find(app.renderPage(), node => node.props?.termId === 'term-1');
  assert.equal(context.props.studentId, 'student-1');
  find(app.renderPage(), node => node.type === 'select').props.onChange({ target: { value: '' } });
  assert.equal(app.runtime.search.has('termId'), false);
});


test('guided request details validate before review; review reuses amounts and submits only after confirmation', async t => {
  const app = await setup(t, 'create');
  const context = { studentId: 'student-1', studentName: 'Test Student', studentNumber: '83-00001', termId: 'term-1', termLabel: 'Winter 2026', eligibility: { eligible: true, checks: { probation: false } }, courses: [
    { courseId: 'a', courseCode: 'NEW101', name: 'New course', creditHours: 2, courseCategory: 'new', pricePerHourPiasters: 80000 },
    { courseId: 'b', courseCode: 'REP101', name: 'Repeated course', creditHours: 1, courseCategory: 'repeated', pricePerHourPiasters: 100000 },
  ] };
  let step = 2;
  let cancelled = false;
  const props = () => ({ context, guided: true, step, onStep: value => { step = value; }, onCancel: () => { cancelled = true; } });
  app.runtime.values.courses = {};
  await app.render(props()).props.onSubmit(event());
  assert.equal(step, 2);
  assert.equal(app.runtime.calls.length, 0);
  app.runtime.values.courses = { a: { selected: true, hours: 1.5 }, b: { selected: false } };
  await app.render(props()).props.onSubmit(event());
  assert.equal(step, 3);
  assert.equal(app.runtime.calls.length, 0);
  const review = app.html(app.render(props()));
  for (const text of ['Test Student', '83-00001', 'Winter 2026', '1.5', '1,200.00', 'Submit Request']) assert.ok(review.includes(text));
  function find(node, label) { if (!node || typeof node !== 'object') return; if (node.props?.children === label) return node; for (const child of [node.props?.children].flat(Infinity)) { const result = find(child, label); if (result) return result; } }
  find(app.render(props()), 'Back').props.onClick();
  assert.equal(step, 2);
  assert.equal(app.runtime.values.courses.a.hours, 1.5);
  find(app.render(props()), 'Cancel').props.onClick();
  assert.equal(cancelled, true);
  assert.equal(app.runtime.calls.length, 0);
  await app.render(props()).props.onSubmit(event());
  const pending = app.render(props()).props.onSubmit(event());
  await app.render(props()).props.onSubmit(event());
  assert.equal(app.runtime.calls.length, 1);
  assert.deepEqual(app.runtime.calls[0].args[0], { studentId: 'student-1', termId: 'term-1', requestedCourses: [{ courseId: 'a', requestedHours: 1.5 }] });
  app.runtime.calls[0].resolve({ data: { id: 'mock-request' } });
  await pending;
  assert.deepEqual(app.runtime.navigations, [['/advisor/extra-hours/mock-request', { replace: true }]]);
});
