// Run against a local build made with GWC_LOCAL_API_PORT=59999 and isolated Chrome on 9223.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const dist = resolve(process.env.GWC_NOTIFICATION_DIST ?? fileURLToPath(new URL('../dist', import.meta.url)));
const output = process.env.GWC_SCREENSHOTS ?? join(tmpdir(), 'gwc-notifications');
await mkdir(output, { recursive: true });
let user = { id: 'a'.repeat(24), role: 'COORDINATOR', fullName: 'Coordinator Preview', gucEmail: 'preview@guc.edu.eg' };
const row = (number, type, message, extra = {}) => ({
  id: String(number).repeat(24), type, message, isRead: false,
  createdAt: new Date(Date.now() - number * 3_600_000).toISOString(), ...extra,
});
const reportedRequest = '6af7442e4f0c7c8117827c2d';
const forbiddenRequest = 'e'.repeat(24);
const accessibleRequest = 'b'.repeat(24);
const regular = [
  row(1, 'EXTRA_HOURS_SUBMITTED', 'An extra-hours request requires your review.',
    { relatedEntityType: 'ExtraHoursRequest', relatedEntityId: reportedRequest }),
  row(2, 'GRADUATION_PLAN_SUBMITTED', 'A finalized graduation plan has been submitted and requires your review.',
    { relatedEntityType: 'GraduationPlan', relatedEntityId: 'c'.repeat(24) }),
  row(3, 'SCHEDULE_PROCESSED', 'The academic schedule has been processed and is available in the portal.', { isRead: true }),
  row(4, 'GROUP_SWAP_COMPLETED', 'A study group swap was completed successfully.', { isRead: true }),
  row(5, 'EXIT_EXAM_SUBMITTED', 'An exit-exam request requires your review. Review the petition in the Exit Exam workspace.',
    { createdAt: new Date(Date.now() - 86_400_000).toISOString(), relatedEntityType: 'ExitExamRequest', relatedEntityId: 'd'.repeat(24) }),
  row(6, 'UPDATE', 'Additional information is available in the portal. ' +
    'The academic scheduling team is reviewing the submitted records and will publish any confirmed changes in the portal.\n\n'.repeat(36),
    { createdAt: new Date(Date.now() - 4 * 86_400_000).toISOString(), isRead: true }),
];
const reminders = Array.from({ length: 10 }, (_, index) => ({
  id: (50 + index).toString(16).padStart(24, '0'),
  type: 'ADVISING_DEADLINE_REMINDER',
  relatedEntityType: 'Schedule',
  relatedEntityId: (150 + index).toString(16).padStart(24, '0'),
  message: `The advising schedule for student 55-${1201 + index} remains open. Advising deadline: ${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} (Cairo date).`,
  createdAt: new Date(Date.now() - (index + 1) * 120_000).toISOString(),
  isRead: index >= 6,
}));
const records = [...regular, ...reminders].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
let failWrite = true;
let inboxRecords = [];
const mutations = [];
const requestLookups = [];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const send = (data, status = 200) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(data));
  };
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/auth/me') return send({ data: { user } });
    if (url.pathname === '/api/auth/csrf-token') return send({ data: { csrfToken: 'fixture-token' } });
    if (url.pathname === '/api/notifications/unread-count') return send({ data: { count: inboxRecords.filter(item => !item.isRead).length } });
    if (url.pathname === '/api/notifications') {
      const page = Number(url.searchParams.get('page') ?? 1);
      const read = url.searchParams.get('isRead');
      const filtered = read === null ? inboxRecords : inboxRecords.filter(item => item.isRead === (read === 'true'));
      const data = filtered.slice((page - 1) * 20, page * 20);
      return send({ data, meta: { page, pageSize: 20, totalPages: Math.ceil(filtered.length / 20), total: filtered.length } });
    }
    const requestDetails = url.pathname.match(/^\/api\/extra-hours-requests\/([a-f0-9]{24})$/);
    if (requestDetails) {
      const id = requestDetails[1];
      const status = id === accessibleRequest ? 200 : id === forbiddenRequest ? 403 : 404;
      requestLookups.push({ id, status });
      if (status === 404) return send({ error: { message: 'Request not found.' } }, status);
      if (status === 403) return send({ error: { message: 'You cannot view this request.' } }, status);
      return send({ data: {
        id, studentName: 'Fixture Student', studentNumber: '55-1201', termLabel: 'Winter term',
        requestingAdvisor: { name: 'Fixture Advisor' }, requestedCourses: [], history: [],
        requestStatus: 'withdrawn', settlementStatus: 'not_started', requestedHours: 0, totalAmountPiasters: 0,
      } });
    }
    const match = url.pathname.match(/^\/api\/notifications\/([a-f0-9]{24})\/read$/);
    if (request.method === 'PATCH' && match) {
      mutations.push(match[1]);
      const record = records.find(item => item.id === match[1]);
      if (!record) return send({ error: { message: 'Notification not found.' } }, 404);
      if (failWrite) {
        failWrite = false;
        return send({ error: { message: 'Could not save the read status.' } }, 503);
      }
      record.isRead = true;
      return send({ data: { id: record.id, isRead: true, readAt: new Date().toISOString() } });
    }
    return send({ error: { message: 'Unexpected API fixture route.' } }, 404);
  }
  try {
    let file = resolve(dist, `.${url.pathname}`);
    if (file !== dist && !file.startsWith(dist + sep)) throw new Error('Outside build directory');
    if (!extname(file)) file = join(dist, 'index.html');
    const contents = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    response.end(contents);
  } catch {
    response.writeHead(404).end();
  }
});

await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
const base = `http://127.0.0.1:${server.address().port}`;
const chrome = 'http://127.0.0.1:9223';
let target, ws;
try {
  target = await (await fetch(`${chrome}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, reject) => {
    ws.addEventListener('open', done, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    const handler = pending.get(message.id);
    if (handler) {
      pending.delete(message.id);
      if (message.error) handler.reject(new Error(message.error.message));
      else handler.done(message.result);
    }
  });
  const cdp = (method, params = {}) => new Promise((done, reject) => {
    pending.set(++id, { done, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const value = await cdp('Runtime.evaluate', { expression, returnByValue: true });
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description ?? value.exceptionDetails.text);
    return value.result.value;
  };
  const wait = async expression => {
    for (let attempt = 0; attempt < 160; attempt++) {
      if (await evaluate(`Boolean(${expression})`)) return;
      await new Promise(done => setTimeout(done, 50));
    }
    throw new Error(`Timed out: ${expression}. Page: ${await evaluate("location.pathname + location.search")}. Body: ${await evaluate("document.body.textContent.slice(0, 400)")}. Drawer: ${await evaluate("document.querySelector('.notice-inbox-drawer')?.innerText")}. Writes: ${mutations.length}. Errors: ${errors.join(', ')}`);
  };
  const colorToken = (selector, token) => evaluate(`(() => {
    const sample = document.createElement('span');
    sample.style.color = 'var(' + ${JSON.stringify(token)} + ')';
    document.querySelector(${JSON.stringify(selector)}).append(sample);
    const color = getComputedStyle(sample).color;
    sample.remove();
    return color;
  })()`);
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) {
      await cdp('Input.dispatchKeyEvent', {
        type, key, code, windowsVirtualKeyCode, modifiers,
        ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}),
      });
    }
  };
  const viewport = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const drawerAligned = `(() => {
    const firstCard = document.querySelector('.notice-inbox-group > ul > li > .notice-inbox-row');
    const panel = document.querySelector('.notice-inbox-drawer');
    const viewport = document.querySelector('.notice-inbox-scroll');
    return firstCard && panel && Math.abs(panel.getBoundingClientRect().top
      - firstCard.getBoundingClientRect().top - viewport.scrollTop) < 1;
  })()`;
  const screenshot = async file => {
    const shot = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(output, file), Buffer.from(shot.data, 'base64'));
  };

  await cdp('Runtime.enable');
  await viewport(1440, 950);
  await cdp('Page.navigate', { url: `${base}/notifications` });
  const item = title => evaluate(`[...document.querySelectorAll('.notice-inbox-item')].find(button => button.textContent.includes(${JSON.stringify(title)})).click()`);
  const filter = title => evaluate(`[...document.querySelectorAll('.guc-directory-tab')].find(button => button.firstElementChild?.firstChild?.textContent.trim() === ${JSON.stringify(title)}).click()`);
  const delay = ms => new Promise(done => setTimeout(done, ms));

  await wait("document.querySelector('.notice-inbox-empty')?.textContent.includes('No notifications yet') && document.querySelector('.notice-inbox-filter-count')?.textContent === '0'");
  assert.ok(await evaluate("!document.querySelector('.notice-inbox-item') && !document.querySelector('.notice-inbox .guc-reference-advisor-action')"));
  assert.ok(await evaluate("document.querySelector('.notice-inbox-surface').offsetHeight < 250"));
  await screenshot('00-empty-inbox.png');
  await viewport(390, 844);
  await wait("innerWidth === 390");
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await screenshot('00-empty-mobile.png');
  await viewport(1440, 950);
  inboxRecords = records;
  await cdp('Page.reload');

  await wait("document.querySelectorAll('.notice-inbox-item').length === 6 && document.querySelector('.notice-inbox-filter-count')?.textContent === '9'");
  assert.ok(await evaluate("document.querySelector('.notice-inbox-group-toggle').textContent.includes('Show 10 reminders')"));
  const rowStyles = await evaluate(`(() => {
    const styles = unread => {
      const row = document.querySelector('.notice-inbox-item[data-unread="' + unread + '"]');
      return {
        background: getComputedStyle(row).backgroundColor,
        accent: getComputedStyle(row).borderInlineStartColor,
        weight: Number(getComputedStyle(row.querySelector('.notice-inbox-title')).fontWeight),
        label: row.querySelector('.notice-inbox-meta .sr-only').textContent,
      };
    };
    return { unread: styles(true), read: styles(false), dots: document.querySelectorAll('.notice-inbox-unread').length };
  })()`);
  assert.deepEqual(rowStyles.unread, {
    background: await colorToken('.notice-inbox', '--notice-accent-wash'),
    accent: await colorToken('.notice-inbox', '--notice-unread-edge'), weight: 750, label: 'Unread',
  });
  assert.equal(rowStyles.read.background, await colorToken('.notice-inbox', '--directory-espresso-row-odd'));
  assert.equal(rowStyles.read.label, 'Read');
  assert.ok(rowStyles.read.weight < rowStyles.unread.weight);
  assert.equal(rowStyles.dots, 0);
  const iconBackground = await colorToken('.notice-inbox', '--notice-navy');
  assert.ok(await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.notice-inbox-group')].map(group => [...group.querySelectorAll(':scope > ul > li > .notice-inbox-row')]).find(rows => rows.length >= 2);
    const [first, second] = rows.map(row => row.getBoundingClientRect());
    return second.top - first.bottom === 12 &&
      getComputedStyle(rows[1]).borderRadius === '15px' &&
      getComputedStyle(rows[1].querySelector('.notice-inbox-icon')).backgroundColor === ${JSON.stringify(iconBackground)} &&
      getComputedStyle(document.querySelector('.notice-inbox-surface')).backgroundColor === 'rgba(0, 0, 0, 0)';
  })()`));
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.guc-directory-tab')].map(tab => tab.textContent.trim())"), ['All16', 'Unread9', 'Read7']);
  await screenshot('02-inbox-grouped.png');
  await filter('Read');
  await wait("document.querySelector('.guc-directory-tab[aria-pressed=true]').firstElementChild.firstChild.textContent.trim() === 'Read' && document.querySelector('.notice-inbox-item')");
  assert.ok(await evaluate("document.querySelector('.notice-inbox-surface').getBoundingClientRect().height < 440"));
  assert.ok(await evaluate("document.querySelector('.notice-inbox-scroll').scrollHeight === document.querySelector('.notice-inbox-scroll').clientHeight"));
  await screenshot('01-inbox-closed.png');
  await filter('All');
  await wait("document.querySelector('.notice-inbox-group-toggle')?.textContent.includes('Show 10 reminders')");
  await click('.notice-inbox-group-toggle');
  await wait("document.querySelectorAll('.notice-inbox-bundle-items .notice-inbox-item').length === 10");
  assert.equal(mutations.length, 0);
  assert.ok(await evaluate("document.querySelector('.notice-inbox-group-toggle').textContent.includes('Hide reminders')"));
  assert.ok(await evaluate("document.querySelector('.notice-inbox-scroll').scrollHeight > document.querySelector('.notice-inbox-scroll').clientHeight"));
  await screenshot('03-reminder-group-expanded.png');
  await click('.notice-inbox-group-toggle');
  await wait("!document.querySelector('.notice-inbox-bundle-items .notice-inbox-item')");

  await evaluate(`(() => {
    window.drawerTransitions = [];
    document.querySelector('.notice-inbox-workspace').addEventListener('transitionrun', event => {
      if (event.target.matches('.notice-inbox-workspace, .notice-inbox-drawer')) {
        window.drawerTransitions.push(event.propertyName);
      }
    });
    [...document.querySelectorAll('.notice-inbox-item')].find(button => button.textContent.includes('Extra Hours Submitted')).focus();
  })()`);
  await key('Enter', 'Enter', 13);
  await wait("document.querySelector('.notice-inbox-drawer [role=alert]')?.textContent.includes('Could not save')");
  assert.equal(await evaluate("document.activeElement.id"), 'notification-details-title');
  assert.equal(await evaluate("document.querySelector('.notice-inbox-item[aria-expanded=true]').dataset.unread"), 'true');
  assert.equal(await evaluate("document.querySelectorAll('.notice-inbox-drawer a').length"), 0);
  assert.equal(await evaluate('location.pathname'), '/notifications');
  assert.deepEqual(requestLookups, []);
  await evaluate("[...document.querySelectorAll('.notice-inbox-drawer button')].find(button => button.textContent === 'Mark as read').click()");
  await wait("document.querySelector('.notice-inbox-filter-count')?.textContent === '8'");
  assert.match(await evaluate("getComputedStyle(document.querySelector('.notice-inbox-drawer')).transitionDuration"), /0.32s/);
  await wait("window.drawerTransitions.includes('grid-template-columns') && window.drawerTransitions.includes('transform')");
  await delay(340);
  const shortHeight = await evaluate("document.querySelector('.notice-inbox-drawer').offsetHeight");
  assert.ok(shortHeight < 370, `Short card height is ${shortHeight}`);
  assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer').getBoundingClientRect().left - document.querySelector('.notice-inbox-surface').getBoundingClientRect().right >= 21"));
  assert.ok(await evaluate(drawerAligned));
  assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer').getBoundingClientRect().right <= innerWidth"));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.notice-inbox-item[aria-expanded=true]')).borderInlineStartColor"), await colorToken('.notice-inbox', '--notice-accent'));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.notice-inbox-item[aria-expanded=true][data-unread=false]')).backgroundColor"), await colorToken('.notice-inbox', '--directory-espresso-row-odd'));
  await screenshot('04-desktop-drawer.png');

  await item('Additional information is available');
  await wait("document.querySelector('#notification-details-title')?.textContent === 'Update'");
  assert.ok(await evaluate(drawerAligned));
  await delay(350);
  assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer-body').scrollHeight > document.querySelector('.notice-inbox-drawer-body').clientHeight"));
  assert.ok(await evaluate(`document.querySelector('.notice-inbox-drawer').offsetHeight > ${shortHeight}`));
  await item('Graduation Plan Submitted');
  await wait("document.querySelector('#notification-details-title')?.textContent === 'Graduation Plan Submitted'");
  await evaluate('window.drawerTransitions.length = 0');
  await key('Escape', 'Escape', 27);
  await wait("document.querySelector('.notice-inbox-drawer[data-open=false]')");
  await wait("window.drawerTransitions.includes('grid-template-columns') && window.drawerTransitions.includes('transform')");
  assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer').inert"));
  await wait("!document.querySelector('.notice-inbox-drawer')");
  assert.ok(await evaluate("document.activeElement.textContent.includes('Graduation Plan Submitted')"));

  await filter('Unread');
  await wait("document.querySelector('.notice-inbox-group-toggle')");
  await click('.notice-inbox-group-toggle');
  await item('Student 55-1201');
  await wait("document.querySelector('#notification-details-title')?.textContent === 'Advising Deadline Reminder'");
  await wait("document.querySelector('.notice-inbox-filter-count')?.textContent === '6'");
  await wait(drawerAligned);
  await key('Escape', 'Escape', 27);
  await wait("!document.querySelector('.notice-inbox-drawer')");
  assert.ok(await evaluate("document.activeElement.matches('.notice-inbox-group-toggle')"));
  await filter('All');
  await wait("document.querySelectorAll('.notice-inbox-item').length === 6");

  await viewport(390, 844);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await item('Extra Hours Submitted');
  await wait("document.querySelector('.notice-inbox-drawer[aria-modal=true]')");
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.notice-inbox-drawer')).transitionDuration"), '0s');
  assert.ok(await evaluate("document.querySelector('.notice-inbox-main').inert"));
  assert.ok(await evaluate("Boolean(document.elementFromPoint(24, 24)?.closest('.notice-inbox-drawer'))"));
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate("document.activeElement.getAttribute('aria-label')"), 'Close notification details');
  await key('Tab', 'Tab', 9, 8);
  assert.equal(await evaluate("document.activeElement.getAttribute('aria-label')"), 'Close notification details');
  await screenshot('05-mobile-drawer.png');
  await click('[aria-label="Close notification details"]');
  await wait("!document.querySelector('.notice-inbox-drawer')");
  assert.ok(await evaluate("document.activeElement.matches('.notice-inbox-item')"));
  for (const [id, screen] of [
    [reportedRequest, 'Request not found.'], [forbiddenRequest, 'You cannot view this request.'],
    [accessibleRequest, 'Fixture Student'],
  ]) {
    await cdp('Page.navigate', { url: `${base}/coordinator/extra-hours/${id}` });
    await wait(`document.querySelector('.eh-request-details')?.textContent.includes(${JSON.stringify(screen)})`);
  }
  assert.deepEqual(requestLookups, [
    { id: reportedRequest, status: 404 }, { id: forbiddenRequest, status: 403 }, { id: accessibleRequest, status: 200 },
  ]);
  await cdp('Emulation.setEmulatedMedia', { features: [] });
  const roleLabels = [
    ['NORMAL_STUDENT', 'Normal Student'], ['ADVISING_STUDENT', 'Advising Student'],
    ['ADVISOR', 'Advisor'], ['COORDINATOR', 'Coordinator'],
  ];
  const sample = [regular[2], regular[3], ...regular];
  const compactRows = [...new Map(sample.map(record => [record.id, record])).values()];
  for (const [role, label] of roleLabels) {
    user = { ...user, role, fullName: `${label} Preview` };
    for (const width of [1440, 390]) {
      await viewport(width, width === 1440 ? 950 : 844);
      // Exercise every size once, then check both viewports for each other role.
      for (const size of role === 'NORMAL_STUDENT' ? [1, 2, 3, 5] : [2]) {
        inboxRecords = compactRows.slice(0, size).map(record => ({ ...record, isRead: true }));
        await cdp('Page.navigate', { url: `${base}/notifications?layout=${role}-${width}-${size}` });
        await wait(`location.search === '?layout=${role}-${width}-${size}' &&
          document.body.textContent.includes(${JSON.stringify(user.fullName)}) &&
          document.querySelectorAll('.notice-inbox-item').length === ${size} &&
          document.querySelector('.notice-inbox')?.dataset.compact === '${size <= 3}'`);
        const desktop = width === 1440;
        const capture = role === 'NORMAL_STUDENT' && size <= 2;
        const filename = `${desktop ? 'desktop' : 'mobile'}-${size === 1 ? 'one' : 'two'}`;
        if (desktop && size <= 3) {
          await wait("document.querySelector('.notice-inbox-surface').offsetWidth <= 928");
          assert.ok(await evaluate("document.querySelector('.notice-inbox-surface').offsetWidth >= 850"));
        }
        if (desktop && size === 5) assert.ok(await evaluate("document.querySelector('.notice-inbox-surface').offsetWidth > 900"));
        assert.ok(await evaluate("document.querySelector('.notice-inbox-scroll').scrollHeight === document.querySelector('.notice-inbox-scroll').clientHeight"));
        assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
        assert.ok(await evaluate(`document.querySelector('.notice-inbox-surface').offsetHeight < ${155 + size * 70}`));
        if (capture) await screenshot(`${filename}-closed.png`);

        await click('.notice-inbox-item');
        await wait("document.querySelector('.notice-inbox-drawer[data-open=true]')");
        if (desktop) {
          await delay(350);
          assert.ok(await evaluate(`(() => {
            const inbox = document.querySelector('.notice-inbox-surface').getBoundingClientRect();
            const inspector = document.querySelector('.notice-inbox-drawer').getBoundingClientRect();
            const center = document.querySelector('.notice-inbox').getBoundingClientRect();
            return inspector.left - inbox.right >= 21 && inspector.height < 385 &&
              Math.abs((inbox.left + inspector.right) / 2 - (center.left + center.right) / 2) < 2;
          })()`), `Inspector layout fits ${role} with ${size} notifications at ${width}px`);
          if (size <= 3) assert.ok(await evaluate("document.querySelector('.notice-inbox-workspace').offsetWidth <= 1184"));
        } else {
          await wait("document.querySelector('.notice-inbox-drawer[aria-modal=true]')");
          await delay(350);
          assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer').offsetWidth === innerWidth && document.documentElement.scrollWidth <= innerWidth"));
        }
        if (capture) await screenshot(`${filename}-open.png`);
        await key('Escape', 'Escape', 27);
        await wait("!document.querySelector('.notice-inbox-drawer') && document.activeElement.matches('.notice-inbox-item')");
      }
    }
  }
  inboxRecords = Array.from({ length: 32 }, (_, index) => ({
    ...regular[2],
    id: (300 + index).toString(16).padStart(24, '0'),
    message: `Schedule processing update ${index + 1}.`,
    isRead: index >= 10,
  }));
  const pageButton = label => evaluate(`[...document.querySelectorAll('.notice-inbox-pagination button')].find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`);
  for (const width of [1440, 390]) {
    await viewport(width, width === 1440 ? 950 : 844);
    const device = width === 1440 ? 'desktop' : 'mobile';
    await cdp('Page.navigate', { url: `${base}/notifications?pagination=${device}` });
    await wait(`location.search === '?pagination=${device}' && document.querySelectorAll('.notice-inbox-item').length === 20 &&
      document.querySelector('.notice-inbox-filter-count')?.textContent === '10'`);
    assert.ok(await evaluate("document.querySelector('.notice-inbox-scroll').scrollHeight > document.querySelector('.notice-inbox-scroll').clientHeight"));
    assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
    assert.ok(await evaluate(`(() => {
      const list = document.querySelector('.notice-inbox-scroll');
      const styles = getComputedStyle(list);
      list.focus();
      return document.activeElement === list && styles.scrollbarWidth === 'none' && styles.overflowY === 'auto';
    })()`));
    assert.ok(await evaluate(`(() => {
      const list = document.querySelector('.notice-inbox-scroll');
      const first = list.querySelector('.notice-inbox-item').getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      return Math.abs(list.scrollTop) < 1 && first.top >= bounds.top && first.bottom <= bounds.bottom;
    })()`));
    const point = await evaluate(`(() => {
      const bounds = document.querySelector('.notice-inbox-scroll').getBoundingClientRect();
      return { x: Math.round(bounds.left + bounds.width / 2), y: Math.round(bounds.top + 80) };
    })()`);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY: 180 });
    await wait("document.querySelector('.notice-inbox-scroll').scrollTop > 0");
    await key('End', 'End', 35);
    await wait(`(() => {
      const list = document.querySelector('.notice-inbox-scroll');
      const last = [...list.querySelectorAll('.notice-inbox-item')].at(-1).getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      return list.scrollTop > 0 && last.bottom <= bounds.bottom + 1 && last.top >= bounds.top;
    })()`);
    if (width === 1440) {
      await key('Home', 'Home', 36);
      await wait("document.querySelector('.notice-inbox-scroll').scrollTop < 1");
      await key('End', 'End', 35);
      await wait("document.querySelector('.notice-inbox-scroll').scrollTop > 0");
      await evaluate("[...document.querySelectorAll('.notice-inbox-item[data-unread=false]')].at(-1).click()");
      await wait(drawerAligned);
      await key('Escape', 'Escape', 27);
      await wait("!document.querySelector('.notice-inbox-drawer')");
      await evaluate("document.querySelector('.notice-inbox-scroll').scrollTop = 0");
    } else {
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
      await cdp('Input.synthesizeScrollGesture', {
        ...point, yDistance: 140, speed: 700, gestureSourceType: 'touch',
      });
      await wait(`(() => {
        const list = document.querySelector('.notice-inbox-scroll');
        return list.scrollTop < list.scrollHeight - list.clientHeight - 20;
      })()`);
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
    await screenshot(`populated-coordinator-${device}.png`);
    await pageButton('Next');
    await wait("document.querySelector('.notice-inbox-scroll')?.textContent.includes('update 32.')");
    await screenshot(`last-page-all-${device}.png`);
    await filter('Unread');
    await wait("document.querySelectorAll('.notice-inbox-item[data-unread=true]').length === 10");
    assert.ok(await evaluate("!document.querySelector('.notice-inbox-pagination') && !document.querySelector('.notice-inbox-empty')"));
    await screenshot(`unread-from-last-page-${device}.png`);
    await filter('Read');
    await wait("document.querySelectorAll('.notice-inbox-item[data-unread=false]').length === 20");
    await pageButton('Next');
    await wait("document.querySelectorAll('.notice-inbox-item[data-unread=false]').length === 2 && document.querySelector('.notice-inbox-pagination').textContent.includes('Page 2 of 2')");
    await screenshot(`last-page-read-${device}.png`);
  }
  await viewport(960, 900);
  await click('.notice-inbox-item');
  await wait("document.querySelector('.notice-inbox-drawer[data-open=true]') && !document.querySelector('.notice-inbox-drawer').hasAttribute('aria-modal')");
  await delay(350);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  assert.ok(await evaluate("document.querySelector('.notice-inbox-drawer').getBoundingClientRect().left - document.querySelector('.notice-inbox-surface').getBoundingClientRect().right >= 21"));
  assert.ok(await evaluate(drawerAligned));
  await screenshot('tablet-with-inspector.png');
  assert.deepEqual(errors, []);
  assert.deepEqual(mutations, [regular[0].id, regular[0].id, regular[1].id, reminders[0].id]);
  console.log(`Notifications desktop and mobile browser checks passed. Screenshots in ${output}`);
} finally {
  ws?.close();
  if (target) await fetch(`${chrome}/json/close/${target.id}`).catch(() => {});
  await new Promise(done => server.close(done));
}
