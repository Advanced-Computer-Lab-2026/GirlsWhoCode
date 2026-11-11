import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setImmediate } from 'node:timers';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, Page, realApi, api;
const notice = (type = 'SLOT_CHANGE_SUBMITTED', extra = {}) => ({ id: '1'.repeat(24), type, message: 'An update for your own request.', createdAt: '2026-11-11T10:00:00Z', isRead: false, ...extra });
const response = (data = [notice()], page = 1) => ({ data, meta: { page, pageSize: 20, total: 21, totalPages: 2 } });

test.before(async () => {
    vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        plugins: [{ name: 'notification-test-runtime', enforce: 'pre',
            resolveId(id) { if (id === 'virtual:notification-hooks') return `\0${id}`; },
            load(id) { if (id === '\0virtual:notification-hooks') return ['useState', 'useEffect'].map(name => `export const ${name}=(...args)=>globalThis.__notificationsTest.${name}(...args);`).join('\n'); },
            transform(code, id) {
                if (id.endsWith('/pages/NotificationsPage.jsx')) return code.replace("from 'react'", "from 'virtual:notification-hooks'")
                    .replace("import { Link, useNavigate } from 'react-router-dom';", "import { Link } from 'react-router-dom'; const useNavigate=()=>globalThis.__notificationsTest.navigate;");
                if (id.endsWith('/context/useAuth.js')) return 'export const useAuth=()=>globalThis.__notificationsTest.auth;';
            },
        }],
    });
    ({ default: Page } = await vite.ssrLoadModule('/src/pages/NotificationsPage.jsx'));
    realApi = await vite.ssrLoadModule('/src/api/notifications.js');
    ({ default: api } = await vite.ssrLoadModule('/src/lib/api.js'));
});
test.after(async () => { await vite?.close(); delete globalThis.__notificationsTest; });

function setup({ get = async () => response(), patch = async id => ({ data: { id, isRead: true, readAt: '2026-11-11T10:05:00Z' } }), auth = { loading: false, isAuthenticated: true } } = {}) {
    let cursor = 0;
    const states = [], effects = [], calls = [];
    const runtime = {
        auth, navigate() {},
        useState(value) { const i = cursor++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
        useEffect(fn, deps) { const i = cursor++; const old = effects[i]; if (!old || deps.some((v, j) => v !== old.deps[j])) effects[i] = { fn, deps, dirty: true, cleanup: old?.cleanup }; },
    };
    globalThis.__notificationsTest = runtime;
    api.defaults.adapter = async config => {
        if (config.url === '/auth/csrf-token') return { data: { data: { csrfToken: 'fictional-csrf' } }, status: 200, config };
        calls.push(config);
        const data = config.method === 'get' ? await get(config.params, config.signal) : await patch(decodeURIComponent(config.url.split('/')[2]));
        return { data, status: 200, config };
    };
    const tree = () => { cursor = 0; return Page(); };
    const settle = () => new Promise(resolve => setImmediate(resolve));
    const text = node => node == null || typeof node === 'boolean' ? '' : typeof node === 'string' ? node : typeof node === 'number' ? String(node) : [node?.props?.children].flat(Infinity).map(text).join('');
    function find(node, predicate) {
        if (!node || typeof node !== 'object') return;
        if (predicate(node)) return node;
        for (const child of [node.props?.children].flat(Infinity)) { const match = find(child, predicate); if (match) return match; }
    }
    const button = label => find(tree(), n => typeof n.props?.onClick === 'function' && text(n).includes(label));
    return { calls, tree, button, states, runtime,
        html: () => renderToStaticMarkup(h(MemoryRouter, null, tree())),
        async flush() { tree(); effects.forEach(e => { if (e.dirty) { e.cleanup?.(); e.cleanup = e.fn(); e.dirty = false; } }); await settle(); },
        unmount() { effects.forEach(e => e.cleanup?.()); },
    };
}

for (const type of ['SCHEDULE_PROCESSED', 'GROUP_SWAP_OPEN', 'GROUP_SWAP_COMPLETED', 'SLOT_CHANGE_DECIDED', 'EXTRA_HOURS_DECIDED',
    'EXTRA_HOURS_PAYMENT_SUCCEEDED', 'EXTRA_HOURS_CHARGE_DEFERRED', 'EXTRA_HOURS_REFUNDED', 'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED', 'GRADUATION_PLAN_DECIDED', 'EXIT_EXAM_DECIDED',
    'ADVISING_STUDENT_ASSIGNED', 'SLOT_CHANGE_SUBMITTED', 'SLOT_CHANGE_WITHDRAWN', 'GRADUATION_PLAN_SUBMITTED', 'EXIT_EXAM_SUBMITTED',
    'MANDATORY_COURSE_REMOVAL_SUBMITTED', 'EXTRA_HOURS_SUBMITTED']) {
    test(`notification page renders ${type} with shared responsive UI and mark-read action`, async () => {
        const app = setup({ get: async () => response([notice(type)]) });
        assert.match(app.html(), /Loading notifications/); await app.flush();
        const html = app.html(); assert.match(html, /An update for your own request/); assert.match(html, /Unread/);
        assert.match(html, /sm:flex-row/); assert.match(html, /bg-primary\/5/); assert.match(html, /Mark as Read/);
        assert.match(html, new RegExp(type.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase())));
        await app.button('Mark as Read').props.onClick();
        assert.doesNotMatch(app.html(), /Unread|Mark as Read/);
        assert.equal(app.calls[1].method, 'patch'); assert.equal(app.calls[1].headers['X-CSRF-Token'], 'fictional-csrf');
        app.unmount();
    });
}

test('anonymous and loading sessions cannot load notifications', async () => {
    for (const auth of [{ loading: true, isAuthenticated: false }, { loading: false, isAuthenticated: false }]) {
        const app = setup({ auth }); await app.flush();
        assert.equal(app.calls.length, 0); assert.match(app.html(), auth.loading ? /Checking your session/ : /Please sign in/); app.unmount();
    }
});
test('list failure provides retry; retry shows loading and then an empty state', async () => {
    let fail = true;
    const app = setup({ get: async () => { if (fail) throw new Error('network failed'); return response([]); } });
    await app.flush(); assert.match(app.html(), /Notifications could not be loaded/);
    fail = false; app.button('Try Again').props.onClick(); assert.match(app.html(), /Loading notifications/);
    await app.flush(); assert.match(app.html(), /No Notifications/); app.unmount();
});
test('mark-read failure retains unread state and displays server error', async () => {
    const app = setup({ patch: async () => { throw { response: { data: { error: { message: 'Update unavailable.' } } } }; } });
    await app.flush(); await app.button('Mark as Read').props.onClick();
    assert.match(app.html(), /Update unavailable/); assert.match(app.html(), /Unread/); app.unmount();
});
test('in-flight mark-read disables every read button and avoids overlapping writes', async () => {
    let finish;
    const app = setup({ get: async () => response([notice(), notice('SLOT_CHANGE_WITHDRAWN', { id: '2'.repeat(24) })]), patch: () => new Promise(resolve => { finish = resolve; }) });
    await app.flush(); const pending = app.button('Mark as Read').props.onClick();
    assert.match(app.html(), /Saving/); assert.equal(app.button('Mark as Read').props.disabled, true);
    await app.button('Mark as Read').props.onClick();
    await new Promise(resolve => setImmediate(resolve)); assert.equal(app.calls.filter(c => c.method === 'patch').length, 1);
    finish({ data: { isRead: true, readAt: '2026-11-11T10:05:00Z' } }); await pending; app.unmount();
});
test('pagination loads only the requested page and hides old data while loading', async () => {
    const app = setup({ get: async ({ page }) => response([notice('UPDATE', { message: `Page ${page} update` })], page) });
    await app.flush(); assert.equal(app.button('Previous').props.disabled, true);
    app.button('Next').props.onClick(); assert.match(app.html(), /Loading notifications/); assert.doesNotMatch(app.html(), /Page 1 update/);
    await app.flush(); assert.match(app.html(), /Page 2 update/); assert.equal(app.calls[1].params.page, 2);
    assert.equal(app.button('Next').props.disabled, true); app.unmount();
});
test('unmount aborts requests and late success cannot update state', async () => {
    let finish;
    const app = setup({ get: () => new Promise(resolve => { finish = resolve; }) });
    await app.flush(); app.unmount(); assert.equal(app.calls[0].signal.aborted, true);
    finish(response()); await new Promise(resolve => setImmediate(resolve)); assert.match(app.html(), /Loading notifications/);
});
test('messages are escaped and invalid dates remain renderable', async () => {
    const app = setup({ get: async () => response([notice(null, { message: '<script>private()</script>', createdAt: 'bad-date' })]) });
    await app.flush(); assert.match(app.html(), /&lt;script&gt;/); assert.match(app.html(), /Time unavailable/); app.unmount();
});
test('real API adapter paginates without recipient parameters and URL-encodes notification IDs', async () => {
    const calls = [];
    api.defaults.adapter = async config => { calls.push(config); return { data: config.url === '/auth/csrf-token' ? { data: { csrfToken: 'fictional-csrf' } } : response(), status: 200, config }; };
    const controller = new AbortController();
    await realApi.listNotifications({ page: 3, pageSize: 10, signal: controller.signal, recipientUserId: 'forged' });
    assert.deepEqual(calls[0].params, { page: 3, pageSize: 10 }); assert.equal(calls[0].signal, controller.signal);
    await realApi.markNotificationRead('id/with?special');
    assert.equal(calls.at(-1).url, '/notifications/id%2Fwith%3Fspecial/read');
    assert.equal(calls.at(-1).headers['X-CSRF-Token'], 'fictional-csrf');
    api.defaults.adapter = async () => { throw new Error('network failure'); };
    await assert.rejects(realApi.listNotifications(), /network failure/);
});

test('changing accounts hides previous results and ignores an old mark-read response', async () => {
    let loads = 0, finish;
    const app = setup({ auth: { loading: false, isAuthenticated: true, user: { id: 'first-account' } },
        get: async () => response([notice('UPDATE', { message: ++loads === 1 ? 'First account update' : 'Second account update' })]),
        patch: () => new Promise(resolve => { finish = resolve; }) });
    await app.flush(); assert.match(app.html(), /First account update/);
    const pending = app.button('Mark as Read').props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    app.runtime.auth = { ...app.runtime.auth, user: { id: 'second-account' } };
    assert.match(app.html(), /Loading notifications/); assert.doesNotMatch(app.html(), /First account update/);
    await app.flush(); assert.match(app.html(), /Second account update/);
    finish({ data: { isRead: true, readAt: '2026-11-11T10:05:00Z' } }); await pending;
    assert.match(app.html(), /Unread/); assert.match(app.html(), /Second account update/); app.unmount();
});
