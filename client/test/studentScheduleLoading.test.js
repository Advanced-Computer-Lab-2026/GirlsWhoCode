import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { describeScheduleFailure } from '../src/features/student-scheduling/scheduleFailure.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const student = '111111111111111111111111';

async function setup(t, role, studentType) {
    const states = [], effects = [], slots = [];
    let cursor = 0;
    const runtime = {
        params: role === 'STUDENT' ? {} : { studentId: student },
        profile: { role, studentType, studentId: student },
        terms: [{ _id: 'term-a' }, { _id: 'term-b' }], calls: [],
        useState(initial) {
            const index = cursor++;
            if (!(index in states)) states[index] = initial;
            return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
        },
        useEffect(fn, deps) {
            const index = cursor++;
            if (!slots[index] || deps.some((value, i) => value !== slots[index].deps[i])) {
                slots[index]?.cleanup?.();
                slots[index] = { deps };
                effects.push(() => { slots[index].cleanup = fn(); });
            }
        },
        request(id, term, options) {
            return new Promise((resolve, reject) => runtime.calls.push({ id, term, signal: options.signal, resolve, reject }));
        },
    };
    globalThis.__scheduleLoadingTest = runtime;
    const vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        plugins: [{ name: 'schedule-loading-boundaries', enforce: 'pre',
            resolveId(id) { if (id.startsWith('virtual:schedule-')) return `\0${id}`; },
            load(id) {
                if (id === '\0virtual:schedule-router') return `
                    export { Link } from 'react-router-dom';
                    export const useOutletContext = () => undefined;
                    export const useParams = () => globalThis.__scheduleLoadingTest.params;
                    export const useLocation = () => ({pathname:'/student/schedule'});`;
                if (id === '\0virtual:schedule-hooks') return `
                    export const useState = (...args) => globalThis.__scheduleLoadingTest.useState(...args);
                    export const useEffect = (...args) => globalThis.__scheduleLoadingTest.useEffect(...args);`;
            },
            transform(code, id) {
                if (id.endsWith('/pages/StudentSchedulePage.jsx')) return code.replace("from 'react';", "from 'virtual:schedule-hooks';").replace("from 'react-router-dom';", "from 'virtual:schedule-router';");
                if (id.endsWith('/features/student-scheduling/useAcademicTerms.js')) return `export const useAcademicTerms = () => ({ status:'success', terms:globalThis.__scheduleLoadingTest.terms });`;
                if (id.endsWith('/lib/api.js')) return `export default { get: async () => ({data:{data:globalThis.__scheduleLoadingTest.profile}}) };`;
                if (id.endsWith('/api/studentFeatures.js')) return `
                    export const getStudentSchedule = (...args) => globalThis.__scheduleLoadingTest.request(...args);
                    export const getEligibleSwapGroups = async () => ({groups:[]});`;
            },
        }],
    });
    t.after(async () => { slots.forEach(slot => slot?.cleanup?.()); await vite.close(); delete globalThis.__scheduleLoadingTest; });
    const { default: Page } = await vite.ssrLoadModule('/src/pages/StudentSchedulePage.jsx');
    function tree() { cursor = 0; return Page({}); }
    async function flush() { effects.splice(0).forEach(fn => fn()); await Promise.resolve(); await Promise.resolve(); }
    const markup = () => renderToStaticMarkup(h(MemoryRouter, null, tree()));
    function find(node, predicate) {
        if (!node || typeof node !== 'object') return undefined;
        if (predicate(node)) return node;
        for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
    }
    tree(); await flush(); tree(); await flush();
    return { runtime, markup, flush, changeTerm(value) {
        // The Advising Student header is now a reusable child component.
        // Exercise its parent-controlled term-change contract without reaching into its DOM.
        const root = tree();
        const selector = find(root, node => node.type === 'select');
        if (selector) selector.props.onChange({target:{value}});
        else {
            const workspace = find(root, node => typeof node.props?.onTermChange === 'function' && node.props?.selectedTermId);
            assert.ok(workspace, 'Expected Advising Schedule workspace with term-change callback');
            workspace.props.onTermChange(value);
        }
        tree();
    } };
}

for (const [role, type] of [['STUDENT', 'NORMAL'], ['STUDENT', 'ADVISING'], ['ADVISOR'], ['COORDINATOR'], ['ADMINISTRATOR']]) {
    test(`${role} ${type ?? ''}: initial displayed term automatically requests the schedule`, async t => {
        const app = await setup(t, role, type);
        assert.equal(app.runtime.calls.length, 1);
        assert.equal(app.runtime.calls[0].term, 'term-a');
        assert.equal(app.runtime.calls[0].id, student);
        assert.match(app.markup(), /Loading schedule/);
    });
}

test('changing terms aborts the obsolete request and ignores its late response', async t => {
    const app = await setup(t, 'STUDENT', 'ADVISING');
    const old = app.runtime.calls[0];
    app.changeTerm('term-b'); await app.flush();
    assert.equal(old.signal.aborted, true);
    assert.equal(app.runtime.calls[1].term, 'term-b');
    old.resolve({schedule:{courses:[{courseCode:'STALE'}]}}); await app.flush();
    assert.doesNotMatch(app.markup(), /STALE/);
    assert.match(app.markup(), /Loading schedule/);
});

test('changing students aborts the previous request and hides stale schedule data', async t => {
    const app = await setup(t, 'ADVISOR');
    const old = app.runtime.calls[0];
    app.runtime.params.studentId = '222222222222222222222222';
    app.markup(); await app.flush();
    assert.equal(old.signal.aborted, true);
    assert.equal(app.runtime.calls[1].id, app.runtime.params.studentId);
    old.resolve({schedule:{courses:[{courseCode:'STALE'}]}}); await app.flush();
    assert.doesNotMatch(app.markup(), /STALE/);
});

for (const [status, code, kind] of [[404,'SCHEDULE_NOT_FOUND','missing'],[403,'SCHEDULE_NOT_VISIBLE','unavailable'],[403,'FORBIDDEN','error'],[404,'STUDENT_NOT_FOUND','error'],[401,'UNAUTHENTICATED','error'],[409,'SCHEDULE_DATA_INCONSISTENT','error']]) {
    test(`${status} ${code} is classified as ${kind}`, () => {
        assert.equal(describeScheduleFailure({response:{status,data:{error:{code}}}}).kind, kind);
    });
}

test('missing schedule renders a neutral state', async t => {
    const app = await setup(t, 'STUDENT', 'ADVISING');
    app.runtime.calls[0].reject({response:{status:404,data:{error:{code:'SCHEDULE_NOT_FOUND'}}}});
    await app.flush();
    assert.match(app.markup(), /No schedule is available for the selected academic term/);
    assert.doesNotMatch(app.markup(), /role="alert"/);
});

test('a hidden draft shows an unavailable state without exposing its contents', async t => {
    const app = await setup(t, 'STUDENT', 'ADVISING');
    app.runtime.calls[0].reject({response:{status:403,data:{error:{code:'SCHEDULE_NOT_VISIBLE',message:'private details'}}}});
    await app.flush();
    assert.match(app.markup(), /not available for viewing yet/);
    assert.doesNotMatch(app.markup(), /private details|role="alert"/);
});

test('permission failures remain alerts', async t => {
    const app = await setup(t, 'STUDENT', 'ADVISING');
    app.runtime.calls[0].reject({response:{status:403,data:{error:{code:'FORBIDDEN',message:'Access denied'}}}});
    await app.flush();
    assert.match(app.markup(), /role="alert"/);
    assert.match(app.markup(), /Access denied/);
});

test('the shared calendar renders course details, all components, rooms, groups and days off', async t => {
    const vite = await createServer({root, configFile:`${root}vite.config.js`, logLevel:'error',
        server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
    t.after(() => vite.close());
    const { ScheduleCalendar } = await vite.ssrLoadModule('/src/features/student-scheduling/ScheduleCalendar.jsx');
    const html = renderToStaticMarkup(h(ScheduleCalendar, {schedule:{state:'PROCESSED', daysOff:[7],
        courses:[{courseCode:'TEST 101',courseName:'Test course',slots:['LECTURE','TUTORIAL','LAB'].map((type,index) => ({
            slotId:String(index),type,groupNumber:2,day:index + 1,startMinute:540,endMinute:600,room:`Room ${index + 1}`,
        }))}]}}));
    for (const text of ['TEST 101','Test course','Lecture','Tutorial','Lab','Room 1','Room 2','Room 3','09:00','Friday']) assert.ok(html.toLowerCase().includes(text.toLowerCase()), text);
});
