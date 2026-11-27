import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setImmediate } from 'node:timers';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
let vite, Page, realApi, api, presentation;
const notice = (type = 'SLOT_CHANGE_SUBMITTED', extra = {}) => ({ id: '1'.repeat(24), type, message: 'An update for your own request.', createdAt: '2026-11-11T10:00:00Z', isRead: false, ...extra });
const response = (data = [notice()], page = 1) => ({ data, meta: { page, pageSize: 20, total: data.length ? 21 : 0, totalPages: data.length ? 2 : 0 } });

function inboxPage(items, { isRead, page = 1, pageSize = 20 } = {}) {
    const filtered = typeof isRead === 'boolean' ? items.filter(item => item.isRead === isRead) : items;
    return { data: filtered.slice((page - 1) * pageSize, page * pageSize),
        meta: { page, pageSize, total: filtered.length, totalPages: Math.ceil(filtered.length / pageSize) } };
}

test.before(async () => {
    vite = await createServer({ root, configFile: `${root}vite.config.js`, logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        plugins: [{ name: 'notification-test-runtime', enforce: 'pre',
            resolveId(id) { if (id === 'virtual:notification-hooks') return `\0${id}`; },
            load(id) { if (id === '\0virtual:notification-hooks') return ['useState', 'useEffect', 'useRef'].map(name => `export const ${name}=(...args)=>globalThis.__notificationsTest.${name}(...args);`).join('\n'); },
            transform(code, id) {
                if (id.endsWith('/pages/NotificationsPage.jsx')) return code.replace("from 'react'", "from 'virtual:notification-hooks'");
                if (id.endsWith('/context/useAuth.js')) return 'export const useAuth=()=>globalThis.__notificationsTest.auth;';
            },
        }],
    });
    ({ default: Page } = await vite.ssrLoadModule('/src/pages/NotificationsPage.jsx'));
    presentation = await vite.ssrLoadModule('/src/features/notifications/presentation.js');
    realApi = await vite.ssrLoadModule('/src/api/notifications.js');
    ({ default: api } = await vite.ssrLoadModule('/src/lib/api.js'));
});
test.after(async () => { await vite?.close(); delete globalThis.__notificationsTest; delete globalThis.window; delete globalThis.document; });

function setup({ get = async () => response(), unread = async () => 12, patch = async id => ({ data: { id, isRead: true, readAt: '2026-11-11T10:05:00Z' } }), auth = { loading: false, isAuthenticated: true } } = {}) {
    globalThis.window = new EventTarget();
    globalThis.window.matchMedia = () => Object.assign(new EventTarget(), { matches: false });
    globalThis.document = new EventTarget();
    let cursor = 0;
    const states = [], effects = [], calls = [];
    const runtime = {
        auth, navigate() {},
        useState(value) { const i = cursor++; if (!(i in states)) states[i] = typeof value === 'function' ? value() : value; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
        useRef(value) { const i = cursor++; return states[i] ??= { current: value }; },
        useEffect(fn, deps) { const i = cursor++; const old = effects[i]; if (!old || deps.some((v, j) => v !== old.deps[j])) effects[i] = { fn, deps, dirty: true, cleanup: old?.cleanup }; },
    };
    globalThis.__notificationsTest = runtime;
    api.defaults.adapter = async config => {
        if (config.url === '/auth/csrf-token') return { data: { data: { csrfToken: 'fictional-csrf' } }, status: 200, config };
        if (config.url === '/notifications/unread-count') {
            return { data: { data: { count: await unread() } }, status: 200, config };
        }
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
    const open = label => button(label).props.onClick({ currentTarget: null });
    const filter = id => find(tree(), n => n.props?.label === 'Notification filters').props.onSelect(id);
    const close = () => find(tree(), n => n.props?.['aria-label'] === 'Close notification details').props.onClick();
    return { calls, tree, button, open, filter, close, states, runtime,
        html: () => renderToStaticMarkup(h(MemoryRouter, null, tree())),
        async flush() { tree(); effects.forEach(e => { if (e.dirty) { e.cleanup?.(); e.cleanup = e.fn(); e.dirty = false; } }); await settle(); },
        unmount() { effects.forEach(e => e.cleanup?.()); },
    };
}

for (const type of ['SCHEDULE_PROCESSED', 'GROUP_SWAP_OPEN', 'GROUP_SWAP_COMPLETED', 'SLOT_CHANGE_DECIDED', 'EXTRA_HOURS_DECIDED',
    'EXTRA_HOURS_PAYMENT_SUCCEEDED', 'EXTRA_HOURS_CHARGE_DEFERRED', 'EXTRA_HOURS_REFUNDED', 'EXTRA_HOURS_DEFERRED_CHARGE_CANCELLED', 'GRADUATION_PLAN_DECIDED', 'EXIT_EXAM_DECIDED',
    'ADVISING_STUDENT_ASSIGNED', 'SLOT_CHANGE_SUBMITTED', 'SLOT_CHANGE_WITHDRAWN', 'GRADUATION_PLAN_SUBMITTED', 'EXIT_EXAM_SUBMITTED',
    'MANDATORY_COURSE_REMOVAL_SUBMITTED', 'EXTRA_HOURS_SUBMITTED']) {
    test(`notification page renders ${type} with an event icon and updates read state when opened`, async () => {
        const app = setup({ get: async () => response([notice(type)]) });
        assert.match(app.html(), /Loading notifications/); await app.flush();
        const title = type.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
        const html = app.html();
        assert.match(html, /An update for your own request/);
        assert.match(html, /data-unread="true"/);
        assert.match(html, /notice-inbox-icon" data-tone="(?!neutral)/);
        assert.doesNotMatch(html, /id="notification-details"/);
        await app.open(title);
        assert.match(app.html(), /id="notification-details"/);
        assert.match(app.html(), /System notification/);
        assert.match(app.html(), /data-unread="false"/);
        assert.equal(app.calls[1].method, 'patch');
        assert.equal(app.calls[1].headers['X-CSRF-Token'], 'fictional-csrf');
        app.unmount();
    });
}

test('anonymous and loading sessions cannot load notifications', async () => {
    for (const auth of [{ loading: true, isAuthenticated: false }, { loading: false, isAuthenticated: false }]) {
        const app = setup({ auth }); await app.flush();
        assert.equal(app.calls.length, 0); assert.match(app.html(), auth.loading ? /Loading notifications/ : /Please sign in/); app.unmount();
    }
});
test('list failure provides retry; retry shows loading and then an empty state', async () => {
    let fail = true;
    const app = setup({ get: async () => { if (fail) throw new Error('network failed'); return response([]); } });
    await app.flush(); assert.match(app.html(), /Notifications could not be loaded/);
    fail = false; app.button('Try again').props.onClick(); assert.match(app.html(), /Loading notifications/);
    await app.flush(); assert.match(app.html(), /No notifications yet/); app.unmount();
});
test('mark-read failure retains unread state and displays server error', async () => {
    const app = setup({ patch: async () => { throw { response: { data: { error: { message: 'Update unavailable.' } } } }; } });
    await app.flush(); await app.open('Slot Change Submitted');
    assert.match(app.html(), /Update unavailable/); assert.match(app.html(), /data-unread="true"/);
    assert.ok(app.button('Mark as read')); app.unmount();
});
test('in-flight mark-read prevents duplicate writes', async () => {
    let finish;
    const app = setup({ get: async () => response([notice(), notice('SLOT_CHANGE_WITHDRAWN', { id: '2'.repeat(24) })]), patch: () => new Promise(resolve => { finish = resolve; }) });
    await app.flush(); const open = app.button('Slot Change Submitted').props.onClick;
    const pending = open({ currentTarget: null });
    assert.match(app.html(), /Saving/);
    assert.equal(app.button('Mark as read'), undefined);
    await open({ currentTarget: null });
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
    await app.flush(); app.unmount(); await Promise.resolve(); assert.equal(app.calls[0].signal.aborted, true);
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
    const pending = app.open('Update');
    await new Promise(resolve => setImmediate(resolve));
    app.runtime.auth = { ...app.runtime.auth, user: { id: 'second-account' } };
    assert.match(app.html(), /Loading notifications/); assert.doesNotMatch(app.html(), /First account update/);
    await app.flush(); assert.match(app.html(), /Second account update/);
    finish({ data: { isRead: true, readAt: '2026-11-11T10:05:00Z' } }); await pending;
    assert.match(app.html(), /data-unread="true"/); assert.match(app.html(), /Second account update/); app.unmount();
});

test('explicit sender records render photos and initials while entity names never substitute for a sender', async () => {
    const app = setup({ get: async () => response([
        notice('EXIT_EXAM_SUBMITTED', { sender: { id: 'verified-1', fullName: 'Mona Hassan', role: 'Academic Advisor', avatarUrl: '/media/mona.jpg' } }),
        notice('GROUP_SWAP_OPEN', { id: '2'.repeat(24), sender: { id: 'verified-2', fullName: 'Nour Ali', avatarUrl: 'javascript:ignored' } }),
        notice('UNKNOWN', { id: '3'.repeat(24), student: { fullName: 'Referenced Person' }, sender: { fullName: 'Unverified Person' } }),
    ]) });
    await app.flush();
    const html = app.html();
    assert.match(html, /MH<img[^>]*src="\/media\/mona.jpg"/);
    assert.match(html, /Mona Hassan · Academic Advisor/);
    assert.match(html, /data-tone="slate"[^>]*>NA<\/span>/);
    assert.match(html, /data-tone="neutral"[^>]*><svg/);
    assert.doesNotMatch(html, /javascript:|Referenced Person|Unverified Person/);
    await app.open('Unknown');
    assert.match(app.html(), /Sender unavailable/);
    app.unmount();
});

test('filters preserve server pagination and global unread count, and opening refreshes the count', async () => {
    let count = 12;
    const rows = [notice(), notice('SCHEDULE_PROCESSED', { id: '2'.repeat(24), isRead: true })];
    const app = setup({
        unread: async () => count,
        get: async query => inboxPage(rows, query),
        patch: async () => { rows[0].isRead = true; count -= 1; return { data: { isRead: true } }; },
    });
    await app.flush();
    assert.match(app.html(), /class="notice-inbox-filter-count" data-page-count="false"[^>]*>12<\/span>/);
    app.filter('read');
    await app.flush();
    assert.doesNotMatch(app.html(), /Slot Change Submitted/);
    assert.match(app.html(), /Schedule Processed/);
    app.filter('unread');
    await app.flush();
    assert.doesNotMatch(app.html(), /Schedule Processed/);
    await app.open('Slot Change Submitted');
    await app.flush();
    assert.match(app.html(), /class="notice-inbox-filter-count" data-page-count="false"[^>]*>11<\/span>/);
    assert.match(app.html(), /You’re all caught up/);
    assert.match(app.html(), /id="notification-details"/);
    assert.deepEqual(app.calls.filter(call => call.method === 'get').map(call => call.params.isRead), [undefined, true, false, false]);
    app.close();
    assert.match(app.html(), /id="notification-details"[^>]*data-open="false"[^>]*aria-hidden="true"/);
    app.unmount();
});

test('reported Extra Hours entity ID is informational and never creates a request link', async () => {
    const id = '6af7442e4f0c7c8117827c2d';
    const app = setup({
        auth: { loading: false, isAuthenticated: true, user: { id: 'coordinator', role: 'COORDINATOR' } },
        get: async () => response([
            notice('EXTRA_HOURS_SUBMITTED', { relatedEntityType: 'ExtraHoursRequest', relatedEntityId: id }),
            notice('UPDATE', { id: '2'.repeat(24), isRead: true, message: 'Unlinked details', relatedEntityType: 'Other', relatedEntityId: id }),
        ]),
    });
    await app.flush();
    await app.open('Extra Hours Submitted');
    assert.match(app.html(), /id="notification-details-title">Extra Hours Submitted/);
    assert.doesNotMatch(app.html(), /Open request details|href="[^"]*extra-hours/);
    assert.deepEqual(app.calls.map(call => call.url), ['/notifications', `/notifications/${notice().id}/read`]);
    await app.open('Update');
    assert.match(app.html(), /id="notification-details-title">Update/);
    assert.doesNotMatch(app.html(), /Open request details/);
    assert.equal(app.calls.filter(call => call.method === 'patch').length, 1);
    app.unmount();
});

test('groups by Cairo calendar date and handles invalid timestamps', () => {
    const rows = [
        notice('UPDATE', { createdAt: '2026-11-11T22:15:00Z' }),
        notice('UPDATE', { createdAt: '2026-11-11T21:59:00Z' }),
        notice('UPDATE', { createdAt: 'unknown' }),
    ];
    assert.deepEqual(presentation.groupNotifications(rows, new Date('2026-11-11T22:30:00Z')).map(([name]) => name),
        ['Today', 'Yesterday', 'Date unavailable']);
});

test('date sections apply Cairo day, Monday week and month precedence to unsorted notifications', () => {
    const rows = [
        ['older', '2026-09-30T23:30:00+03:00'],
        ['last-month', '2026-10-31T21:30:00Z'],
        ['earlier-this-month', '2026-11-15T20:00:00Z'],
        ['last-week', '2026-11-22T20:00:00Z'],
        ['tuesday', '2026-11-24T19:00:00Z'],
        ['monday', '2026-11-22T22:30:00Z'],
        ['yesterday', '2026-11-25T15:00:00Z'],
        ['today', '2026-11-25T22:05:00Z'],
        ['newest', '2026-11-26T05:00:00Z'],
    ].map(([id, createdAt]) => notice('UPDATE', { id, createdAt }));
    const sections = presentation.groupNotifications(rows, new Date('2026-11-26T10:00:00Z'));
    assert.deepEqual(sections.map(([label, items]) => [label, items.map(item => item.id)]), [
        ['Today', ['newest', 'today']],
        ['Yesterday', ['yesterday']],
        ['This Week', ['tuesday', 'monday']],
        ['Last Week', ['last-week']],
        ['Earlier This Month', ['earlier-this-month']],
        ['Last Month', ['last-month']],
        ['September 2026', ['older']],
    ]);
});

test('weeks and yesterday take precedence across a Cairo month and year boundary', () => {
    const rows = [
        notice('UPDATE', { id: 'today', createdAt: '2026-01-05T10:00:00Z' }),
        notice('UPDATE', { id: 'sunday', createdAt: '2026-01-04T21:59:00Z' }),
        notice('UPDATE', { id: 'december', createdAt: '2025-12-31T18:00:00Z' }),
        notice('UPDATE', { id: 'previous-month', createdAt: '2025-12-28T21:59:00Z' }),
        notice('UPDATE', { id: 'older', createdAt: '2025-11-30T21:59:00Z' }),
    ];
    const now = new Date('2026-01-05T12:00:00Z');
    const sections = presentation.notificationSections(rows, rows.filter(item => item.id !== 'sunday'), now);
    assert.deepEqual(sections.map(([label, entries]) => [label, entries.map(item => item.id)]), [
        ['Today', ['today']], ['Last Week', ['december']],
        ['Last Month', ['previous-month']], ['November 2025', ['older']],
    ]);
    assert.equal(presentation.groupNotifications(rows, now)[1][0], 'Yesterday');
});

const deadlineReminder = (number, deadline = '2026-11-21', overrides = {}) =>
    notice('ADVISING_DEADLINE_REMINDER', {
        id: number.toString(16).padStart(24, '0'),
        relatedEntityType: 'Schedule',
        relatedEntityId: (number + 100).toString(16).padStart(24, '0'),
        message: `The advising schedule for student 55-${number} remains open. Advising deadline: ${deadline} (Cairo date).`,
        ...overrides,
    });

test('only compatible same-deadline reminders on the supplied page are grouped and no records are lost', () => {
    const rows = [
        deadlineReminder(11), deadlineReminder(12), deadlineReminder(13, '2026-11-22'),
        deadlineReminder(14, '2026-11-21', { message: 'A different advising action is required.' }),
        deadlineReminder(15, '2026-11-21', { relatedEntityType: 'Other' }),
        deadlineReminder(16, '2026-11-21', { sender: { id: 'explicit', fullName: 'Actual Sender' } }),
        notice('EXTRA_HOURS_SUBMITTED'),
    ];
    const sections = presentation.notificationSections(rows, rows);
    const entries = sections.flatMap(([, values]) => values);
    assert.deepEqual(entries.flatMap(item => item.items ?? [item.item]), rows);
    assert.equal(entries[0].deadline, '2026-11-21');
    assert.deepEqual(entries[0].items.map(item => item.id), rows.slice(0, 2).map(item => item.id));
    assert.equal(entries.slice(1).every(item => !item.items), true);
    assert.equal(presentation.notificationSections([rows[0]], [rows[0]])[0][1][0].item, rows[0]);
});

test('same-deadline reminders keep their own date sections when filtering', () => {
    const rows = [
        deadlineReminder(11, '2026-11-29', { createdAt: '2026-11-25T13:00:00Z' }),
        deadlineReminder(12, '2026-11-29', { createdAt: '2026-11-26T09:00:00Z' }),
        deadlineReminder(13, '2026-11-29', { createdAt: '2026-11-26T07:00:00Z', isRead: true }),
    ];
    const now = new Date('2026-11-26T10:00:00Z');
    const sections = presentation.notificationSections(rows, rows, now);
    assert.deepEqual(sections.map(([title]) => title), ['Today', 'Yesterday']);
    assert.deepEqual(sections[0][1][0].items, [rows[1], rows[2]]);
    assert.equal(sections[1][1][0].item, rows[0]);
    assert.deepEqual(presentation.notificationSections(rows, [rows[2]], now)
        .map(([title, entries]) => [title, entries[0].items]), [['Today', [rows[2]]]]);
});

test('expanding a reminder bundle does not mark it read; individual selection updates only that record and respects filters', async () => {
    let count = 13;
    const rows = [deadlineReminder(11), deadlineReminder(12), deadlineReminder(13, '2026-11-21', { isRead: true })];
    const app = setup({
        get: async query => inboxPage(rows, query),
        unread: async () => count,
        patch: async id => { rows.find(item => item.id === id).isRead = true; count -= 1; return { data: { id, isRead: true } }; },
    });
    await app.flush();
    assert.match(app.html(), /3 advising deadline reminders/);
    assert.doesNotMatch(app.html(), /Student 55-11/);
    app.button('Show 3 reminders').props.onClick();
    assert.match(app.html(), /Student 55-11/);
    assert.equal(app.calls.filter(call => call.method === 'patch').length, 0);
    await app.open('Student 55-11');
    await app.flush();
    assert.match(app.html(), /class="notice-inbox-filter-count" data-page-count="false"[^>]*>12<\/span>/);
    assert.match(app.html(), /Advising deadline<\/dt>/);
    assert.deepEqual(app.calls.filter(call => call.method === 'patch').map(call => call.url),
        [`/notifications/${rows[0].id}/read`]);
    app.close();
    app.button('Hide reminders').props.onClick();
    assert.doesNotMatch(app.html(), /Student 55-12/);
    app.filter('unread');
    await app.flush();
    assert.doesNotMatch(app.html(), /student 55-11/i);
    assert.match(app.html(), /student 55-12/i);
    assert.doesNotMatch(app.html(), /Show 1 reminder/);
    app.unmount();
});

test('Unread tab displays zero for an empty inbox without creating any notification rows', async () => {
    const app = setup({ get: async () => response([]), unread: async () => 0 });
    await app.flush();
    const html = app.html();
    assert.match(html, /No notifications yet/);
    assert.match(html, /class="notice-inbox-filter-count" data-page-count="false"[^>]*>0<\/span>/);
    assert.doesNotMatch(html, /notice-inbox-item|notice-inbox-count|guc-reference-advisor-action/);
    app.unmount();
});

test('if refreshing the inbox count fails, the Unread tab identifies its current-page fallback', async () => {
    let calls = 0;
    const app = setup({
        get: async () => response([notice(), notice('SCHEDULE_PROCESSED', { id: '2'.repeat(24) })]),
        unread: async () => { if (calls++) throw new Error('Unavailable'); return 27; },
    });
    await app.flush();
    assert.match(app.html(), /data-page-count="false"[^>]*>27<\/span>/);
    await app.open('Slot Change Submitted');
    await app.flush();
    assert.match(app.html(), /data-page-count="true" title="Unread on this page">1<span class="sr-only"> on this page<\/span>/);
    app.unmount();
});

test('compact layout follows the visible notification count, including filtered results', async () => {
    const items = Array.from({ length: 5 }, (_, index) => notice('UPDATE', {
        id: String(index + 1).repeat(24),
        isRead: index >= 2,
    }));
    const app = setup({ get: async query => inboxPage(items, query) });
    await app.flush();
    assert.match(app.html(), /class="notice-inbox"[^>]*data-compact="false"/);
    for (const filter of ['unread', 'read']) {
        app.filter(filter);
        await app.flush();
        assert.match(app.html(), /class="notice-inbox"[^>]*data-compact="true"/);
    }
    app.filter('all');
    await app.flush();
    assert.match(app.html(), /class="notice-inbox"[^>]*data-compact="false"/);
    app.unmount();
});

test('Unread from the last All page opens page one of the global unread results', async () => {
    const items = Array.from({ length: 26 }, (_, index) => notice('UPDATE', {
        id: (index + 1).toString(16).padStart(24, '0'),
        isRead: index >= 10,
        message: `Record ${index + 1}`,
    }));
    const app = setup({ get: async query => inboxPage(items, query), unread: async () => 10 });
    await app.flush();
    app.button('Next').props.onClick();
    await app.flush();
    assert.match(app.html(), /Page 2 of/);
    assert.match(app.html(), /Record 26/);
    app.filter('unread');
    await app.flush();
    assert.deepEqual(app.calls.at(-1).params, { page: 1, pageSize: 20, isRead: false });
    assert.match(app.html(), /Record 10/);
    assert.doesNotMatch(app.html(), /Record 26|caught up|Page 2 of/);
    app.unmount();
});

test('reading the last notification on an unread page refills and corrects the page without closing its inspector', async () => {
    const items = Array.from({ length: 21 }, (_, index) => notice(index === 20 ? 'LAST_ITEM' : 'UPDATE', {
        id: (index + 1).toString(16).padStart(24, '0'),
        message: `Record ${index + 1}`,
    }));
    const app = setup({ get: async query => inboxPage(items, query), patch: async id => {
        items.find(item => item.id === id).isRead = true;
        return { data: { id, isRead: true } };
    } });
    await app.flush();
    app.filter('unread');
    await app.flush();
    app.button('Next').props.onClick();
    await app.flush();
    await app.open('Last Item');
    assert.doesNotMatch(app.html(), /caught up/);
    await app.flush();
    await app.flush();
    assert.deepEqual(app.calls.at(-1).params, { page: 1, pageSize: 20, isRead: false });
    assert.match(app.html(), /Record 20/);
    assert.match(app.html(), /id="notification-details-title">Last Item/);
    assert.doesNotMatch(app.html(), /Page 2 of|caught up/);
    app.unmount();
});

test('tab badges show account-wide All, Unread and Read totals from the API', async () => {
    const items = Array.from({ length: 31 }, (_, index) => notice('UPDATE', {
        id: (index + 1).toString(16).padStart(24, '0'),
        isRead: index >= 8,
    }));
    const app = setup({ get: async query => inboxPage(items, query), unread: async () => 8 });
    await app.flush();
    assert.match(app.html(), /All<span class="notice-inbox-tab-count">31<\/span>/);
    assert.match(app.html(), /Unread<span class="notice-inbox-filter-count"[^>]*>8<\/span>/);
    assert.match(app.html(), /Read<span class="notice-inbox-tab-count">23<\/span>/);
    app.filter('read');
    await app.flush();
    assert.match(app.html(), /Read<span class="notice-inbox-tab-count">23<\/span>/);
    assert.deepEqual(app.calls.at(-1).params, { page: 1, pageSize: 20, isRead: true });
    app.unmount();
});
