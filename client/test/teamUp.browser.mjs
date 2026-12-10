// Build with GWC_LOCAL_API_PORT=59999 and run against isolated Chrome CDP port 9223.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const dist = resolve(process.env.GWC_TEAMUP_DIST ?? new URL('../dist/', import.meta.url).pathname);
const output = process.env.GWC_TEAMUP_SCREENSHOTS ?? '/tmp/gwc-teamup-screenshots';
await mkdir(output, { recursive: true });
const projectId = 'a'.repeat(24), roleId = 'b'.repeat(24), termId = 'c'.repeat(24), meetingId = 'd'.repeat(24);
let rejectProfile = false, rejectRecommendations = false, rejectBooking = false, teamOwner = true, availabilityState = null;
let profile = null, role = 'NORMAL_STUDENT', meeting = null, populated = false;
const projectQueries = [], projectWrites = [];
let project = {
    id: projectId, termId, title: 'Campus Garden Lab', description: 'Build a sensor network for the campus garden.',
    category: 'ACADEMIC', deadline: '2027-12-12T16:00:00Z', status: 'OPEN', maxTeamSize: 4, remaining: 3,
    interests: ['Sustainability', 'Robotics'], isOwner: true, isMember: true,
    criteria: { majors: ['CS'], minimumSemester: 5, completedCourses: [] },
    roles: [{ id: roleId, title: 'Developer', openings: 2, remaining: 2, requiredSkills: ['React'], preferredSkills: ['Sensors'] }],
};
const factors = { roles: { value: 1, matched: ['Developer'] }, skills: { value: 1, matched: ['React'] },
    interests: { value: 1, matched: ['Robotics'] }, availability: { value: null } };
const files = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const { pathname } = url;
    const fail = (status, message) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ error: { message } })); };
    const send = data => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ data })); };
    if (pathname.startsWith('/api/')) {
        if (pathname === '/api/auth/me') return send({ user: { id: 'e'.repeat(24), fullName: 'TeamUp Student', role, gucEmail: 'teamup@example.test' } });
        if (pathname === '/api/course-filter-options') return send([{ value: 'CS501', label: 'CS501 — Software Design' }]);
        if (pathname === '/api/auth/csrf-token') return send({ csrfToken: 'mock-teamup-csrf' });
        if (pathname.includes('/notifications/unread-count')) return send({ count: 0 });
        if (pathname === '/api/notifications') return send([]);
        if (pathname.startsWith('/api/teamup/')) {
            assert.equal(['NORMAL_STUDENT', 'ADVISING_STUDENT'].includes(role), true);
            let input;
            if (request.method !== 'GET') {
                const chunks = [];
                for await (const chunk of request) chunks.push(chunk);
                if (chunks.length) input = JSON.parse(Buffer.concat(chunks));
                assert.equal(request.headers['x-csrf-token'], 'mock-teamup-csrf');
            }
            const path = pathname.slice('/api/teamup'.length);
            if (path === '/profile/me') {
                if (input && rejectProfile) return fail(500, 'Profile could not be saved.');
                if (input) profile = input;
                return send(profile);
            }
            if (path === '/projects/summary') return send(populated ? { total: 14, recruiting: 11, closed: 2 } : { total: 0, recruiting: 0, closed: 0 });
            if (path === '/academic-options') return send({ majors: ['CS', 'DMET'], semesters: [5, 6, 7] });
            if (path === '/terms') return send([{ _id: termId, academicYear: '2027/2028', season: 'WINTER' }]);
            if (path === '/projects' && input) {
                projectWrites.push(input);
                project = { ...project, ...input, roles: input.roles.map(item => ({ ...item, id: roleId, remaining: item.openings })) };
                return send(project);
            }
            if (path === '/projects') {
                const query = Object.fromEntries(url.searchParams);
                projectQueries.push(query);
                const matches = !query.search || [project.title, ...project.roles.flatMap(item => [item.title, ...item.requiredSkills, ...item.preferredSkills])]
                    .some(value => value.toLowerCase().includes(query.search.toLowerCase()));
                const projects = populated && matches && (query.scope === 'owned' || project.status === 'OPEN')
                    && (!query.category || project.category === query.category)
                    && (!query.recruitment || (query.recruitment === 'closed' ? project.status === 'CLOSED' : project.status === 'OPEN')) ? [project] : [];
                return send({ projects, page: 1, pageSize: 12, total: projects.length });
            }
            if (path === `/projects/${projectId}`) {
                if (input) {
                    projectWrites.push(input);
                    project = { ...project, ...input, roles: input.roles.map(item => ({ ...item, remaining: item.openings })) };
                }
                return send(project);
            }
            if (path === `/projects/${projectId}/close`) { project.status = 'CLOSED'; return send(project); }
            if (path === '/recommendations/projects' && rejectRecommendations) return fail(503, 'Recommendations could not be loaded.');
            if (path === '/recommendations/projects') return send(!populated || project.status !== 'OPEN' ? [] : [{ ...project, score: 75, recommendation: { role: 'Developer', factors, missingRequirements: [] } }]);
            if (path.endsWith('/recommendations/teammates')) return send([{ id: 'f'.repeat(24), name: 'Rania Adel', skills: ['React', 'Sensors'],
                preferredRoles: ['Developer'], recruiting: true, experience: 'Arduino monitoring project.',
                score: 80, factors: { required: { value: 1, matched: ['React'], missing: [] }, availability: { value: null } } }]);
            if (path.endsWith('/work-items')) return send([{ id: '9'.repeat(24), kind: 'MILESTONE', title: 'Prototype review', deadline: project.deadline }]);
            if (path === '/teams') return send(populated ? [{ id: projectId, title: project.title, isOwner: teamOwner, category: project.category, acceptedCount: 1, maxTeamSize: 4 }] : []);
            if (path.endsWith('/availability')) {
                if (availabilityState === 'error') return fail(503, 'Common availability could not be loaded.');
                const dates = Array.from({ length: 7 }, (_, index) => `2027-12-${10 + index}`);
                return send({ title: project.title, isOwner: teamOwner, memberCount: 2, from: '2027-12-10', to: '2027-12-16',
                first: '2027-12-01', last: '2027-12-31',
                outsideAcademicTerms: availabilityState === 'OUTSIDE', missingSchedules: availabilityState === 'UNKNOWN', missingDeclarations: availabilityState === 'UNKNOWN',
                days: availabilityState ? dates.map(date => ({ date, status: availabilityState === 'OUTSIDE' ? 'UNKNOWN' : availabilityState, intervals: [] })) : [
                    { date: '2027-12-10', status: 'AVAILABLE', intervals: [{ start: '2027-12-10T18:04:00Z', end: '2027-12-10T19:04:00Z' }] },
                    { date: '2027-12-11', status: 'UNAVAILABLE', intervals: [] },
                    ...dates.slice(2).map(date => ({ date, status: 'UNAVAILABLE', intervals: [] })),
                ] });
            }
            if (path.endsWith('/cancel')) { meeting.status = 'CANCELLED'; return send(meeting); }
            if (path.includes('/meetings') && input) {
                if (rejectBooking) return fail(409, 'The selected time conflicts with another confirmed meeting.');
                meeting = { ...input, id: meetingId, status: 'CONFIRMED' }; return send(meeting); }
            if (path.endsWith('/meetings')) return send({ title: project.title, meetings: meeting ? [meeting] : [], isOwner: teamOwner });
        }
        return send([]);
    }
    const file = resolve(dist, `.${pathname}`);
    try {
        const extension = extname(file);
        const target = extension && file.startsWith(dist + sep) ? file : join(dist, 'index.html');
        response.setHeader('Content-Type', files[extname(target)] ?? 'application/octet-stream');
        response.end(await readFile(target));
    } catch {
        response.statusCode = 404;
        response.end();
    }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const chrome = 'http://127.0.0.1:9223';
const target = await fetch(`${chrome}/json/new?about:blank`, { method: 'PUT' }).then(response => response.json());
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let next = 0;
const inflight = new Map(), exceptions = [];
socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
    if (message.id) {
        const entry = inflight.get(message.id);
        inflight.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message)); else entry.resolve(message.result);
    }
};
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    inflight.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
    const value = await cdp('Runtime.evaluate', { expression, returnByValue: true });
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description ?? value.exceptionDetails.text);
    return value.result.value;
};
const wait = async expression => {
    for (let attempt = 0; attempt < 120; attempt++) {
        if (await evaluate(`Boolean(${expression})`)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.fail(`Timed out: ${expression}; ${await evaluate('location.pathname + " " + document.body.innerText.slice(0, 1500)')}`);
};
const open = async path => {
    await cdp('Page.navigate', { url: origin + path });
    await wait(`location.pathname === ${JSON.stringify(path.split(/[?#]/)[0])} && !!document.querySelector('.teamup-workspace')`);
};
const screenshot = async (name, settling = true) => {
    if (settling) await wait("[...document.querySelectorAll('.village-passage, .teamup-wizard-body, .teamup-success-mark, .teamup-project-menu-options')].every(node => node.getAnimations().every(animation => animation.playState !== 'running'))");
    const image = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(join(output, `${name}.png`), Buffer.from(image.data, 'base64'));
};
const press = async label => {
    const expression = `[...document.querySelectorAll('button, a')].find(button => !button.disabled && button.textContent.trim() === ${JSON.stringify(label)})`;
    await wait(expression);
    await evaluate(`${expression}.click()`);
};
const fillInput = async (selector, value) => evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles:true }));
})()`);
const fill = async (label, value) => evaluate(`(() => {
    const field = [...document.querySelectorAll('.teamup-field')].find(item => item.firstElementChild.textContent.replace(/\\s*\\*$/, '').trim() === ${JSON.stringify(label)});
    const input = field.querySelector('input,select,textarea');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles:true }));
})()`);
const select = async (label, option) => {
    await evaluate(`document.querySelector('button[aria-label=' + JSON.stringify(${JSON.stringify(label)}) + ']').click()`);
    const expression = `[...document.querySelectorAll('[role=option]')].find(item => item.textContent.trim().startsWith(${JSON.stringify(option)}))`;
    await wait(expression);
    await evaluate(`${expression}.click()`);
};
const setTime = async (label, hour, minute, period) => {
    const trigger = `button[aria-label^="${label}:"]`;
    await wait(`document.querySelector(${JSON.stringify(trigger)})`);
    await evaluate(`document.querySelector(${JSON.stringify(trigger)}).click()`);
    const popup = `.teamup-time-popup[aria-label="${label}"]`;
    for (const [column, value] of [['Hour', hour], ['Minute', minute], ['AM / PM', period]]) {
        const options = `${popup} [aria-label="${column}"] button`;
        const option = `[...document.querySelectorAll(${JSON.stringify(options)})].find(node => node.textContent.trim() === ${JSON.stringify(value)})`;
        await wait(option);
        await evaluate(`${option}.click()`);
        await wait(`${option}?.getAttribute('aria-pressed') === 'true'`);
    }
    const commit = `[...document.querySelectorAll(${JSON.stringify(popup + ' button')})].find(node => node.textContent.trim() === 'Set time')`;
    await evaluate(`${commit}.click()`);
    await wait(`!document.querySelector(${JSON.stringify(popup)})`);
    await wait(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('aria-label').endsWith(${JSON.stringify(`${hour}:${minute} ${period}`)})`);
};
const chip = async (label, input, option) => {
    await fill(label, input);
    const expression = `[...document.querySelectorAll('.teamup-combobox-menu [role=option]')].find(item => item.textContent.trim() === ${JSON.stringify(option)})`;
    await wait(expression);
    await evaluate(`${expression}.click()`);
};
const base = '/student/teamup';
const discover = `${base}/discover`;
const viewport = ([width, height]) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const sizes = [[1440, 1000], [1280, 800], [1280, 700], [768, 1024], [390, 844]];
const noOverflow = async () => assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));
const captureWizard = async name => {
    for (const [width, height] of sizes) {
        await viewport([width, height]);
        await wait(`innerWidth === ${width}`);
        await noOverflow();
        if (width === 1440 || width === 390) await screenshot(width === 1440 ? name : `${name}-mobile`);
    }
    await viewport(sizes[0]);
};

try {
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Page.bringToFront');
    await viewport(sizes[0]);
    await open(base);
    await wait("document.querySelector('.village-globe-link img')?.naturalWidth > 0");
    assert.equal(await evaluate("!!document.querySelector('.teamup-discovery, .teamup-nav, .village-map')"), false);
    const sidebar = 'nav[aria-label="Primary navigation"] a[href="/student/teamup"]';
    assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(sidebar)})`), true);
    assert.equal(await evaluate("document.querySelector('.village-engraving textPath').textContent"), 'Mochi’s TeamUp Village');
    assert.equal(await evaluate("document.querySelector('.village-globe-link').tagName"), 'BUTTON');
    assert.equal(await evaluate("document.querySelector('.village-globe-link').innerText.includes('Step Inside')"), false);
    await screenshot('snow-globe-entrance');
    const engravingClip = await evaluate(`(() => {
        const box = document.querySelector('.village-engraving').getBoundingClientRect();
        return { x: box.left, y: box.top + scrollY - 25, width: box.width, height: box.height + 50, scale: 1.8 };
    })()`);
    const engraved = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: engravingClip });
    await writeFile(join(output, 'engraved-globe-base.png'), Buffer.from(engraved.data, 'base64'));

    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
    assert.equal(await evaluate("document.activeElement.matches('.village-globe-link')"), true);
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await wait("location.hash === '#teamup-square' && document.activeElement.id === 'teamup-square'");
    await screenshot('through-the-glass', false);
    await wait("document.querySelector('.village-map-art')?.naturalWidth > 0");
    assert.equal(await evaluate("document.querySelectorAll('.village-destinations a').length"), 4);
    assert.equal(await evaluate("!!document.querySelector('.teamup-discovery, .teamup-nav, .village-entrance')"), false);
    await screenshot('teamup-square');
    await viewport([390, 844]);
    await noOverflow();
    await screenshot('teamup-square-mobile');
    await viewport(sizes[0]);
    await evaluate("history.back()");
    await wait("document.querySelector('.village-entrance')");
    await evaluate("history.forward()");
    await wait("document.querySelectorAll('.village-destinations a').length === 4");
    await press('The Christmas MarketDiscover Projects');
    await wait("document.body.innerText.includes('Tell us what you enjoy') && document.body.innerText.includes('No open projects right now')");
    assert.equal(await evaluate("!!document.querySelector('.village-entrance, .village-map, .teamup-nav')"), false);
    await screenshot('discover-empty');
    await evaluate(`document.querySelector(${JSON.stringify(sidebar)}).click()`);
    await wait("document.querySelector('.village-entrance') && !location.hash");
    await evaluate("document.querySelector('.village-globe-link').click()");
    await press('Return to the Snow Globe');
    await wait("document.querySelector('.village-entrance')");
    await evaluate("document.querySelector('.village-globe-link').click()");
    await press('The Christmas WorkshopMy Projects');
    await wait("document.body.innerText.includes('Your first project starts here')");
    await screenshot('my-projects-empty');
    await press('Mochi’s Village');
    await press('Winter CabinsMy Teams');
    await wait("document.body.innerText.includes('Make room for your first team')");
    await screenshot('my-teams-empty');
    await press('Received invitations');
    await wait("location.search === '?section=invitations' && document.body.innerText.includes('No invitations received yet.')");
    await screenshot('village-post-office');
    await press('My applications');
    await wait("location.search === '?section=applications' && document.body.innerText.includes('No applications submitted yet.')");
    await screenshot('my-applications');
    await press('Mochi’s Village');
    await press('The Passport OfficeMy Collaboration Profile');
    await wait("location.pathname.endsWith('/profile')");
    await cdp('Page.navigate', { url: origin + base + '#teamup-recommended' });
    await wait("document.activeElement.id === 'teamup-recommended'");
    await open(`${base}/profile`);
    await wait("document.querySelector('progress')");
    await press('Save changes');
    await wait("document.querySelector('[role=dialog]')?.innerText.includes(\"You're all set!\")");
    await open(discover);
    await wait("document.body.innerText.includes('Add technical skills or preferred roles')");
    await open(`${base}/profile`);
    await press('Edit profile');
    await wait("document.querySelector('.teamup-profile-edit')");
    await screenshot('profile-editing');
    await wait("document.querySelector('progress')");
    await chip('Technical skills', 'Rea', 'React');
    await chip('Technical skills', 'Sensors', 'Add “Sensors”');
    await chip('Preferred roles', 'Research', 'Researcher');
    assert.equal(await evaluate("document.querySelector('progress').value"), 2);
    assert.equal(await evaluate("document.querySelector('[aria-label=\"Discoverable by eligible project owners\"]').checked"), false);
    await evaluate("document.querySelector('[aria-label=\"Discoverable by eligible project owners\"]').click()");
    await press('Add time slot');
    await setTime('Start of window 1', '04', '00', 'PM');
    await setTime('End of window 1', '05', '00', 'PM');
    rejectProfile = true;
    await press('Save changes');
    await wait("document.querySelector('.teamup-error')?.textContent.includes('Profile could not be saved')");
    assert.equal(await evaluate("!!document.querySelector('[role=dialog]')"), false);
    rejectProfile = false;
    await press('Save changes');
    await wait("document.querySelector('[role=dialog]')?.innerText.includes(\"You're all set!\")");
    await wait("getComputedStyle(document.querySelector('.teamup-success-mark')).opacity === '1'");
    for (const [width, height] of sizes) {
        await viewport([width, height]);
        await wait(`innerWidth === ${width}`);
        assert.equal(await evaluate(`(() => {
            const dialog = document.querySelector('[role=dialog]').getBoundingClientRect();
            return dialog.left >= 0 && dialog.top >= 0 && dialog.right <= innerWidth && dialog.bottom <= innerHeight;
        })()`), true);
        if (width === 390) await screenshot('profile-success-mobile');
    }
    await viewport(sizes[0]);
    await screenshot('profile-success');
    await press('View my profile');
    await wait("document.querySelector('.teamup-profile-summary')");
    assert.deepEqual(profile.skills, ['React', 'Sensors']);
    assert.equal(profile.discoverable, true);
    assert.deepEqual(profile.availability, [{ day: 1, start: '16:00', end: '17:00' }]);
    await open(`${base}/profile`);
    await wait("document.querySelector('progress')?.value === 3");
    await screenshot('collaboration-profile');
    await open(discover);
    await wait("document.body.innerText.includes('Your next adventure is waiting.')");

    rejectRecommendations = true;
    await open(discover);
    await wait("document.querySelector('.teamup-recommendations [role=alert]')?.textContent.includes('Recommendations could not be loaded')");
    assert.equal(await evaluate("document.querySelector('.teamup-recommendations').innerText.includes('Your next adventure is waiting.')"), false);
    rejectRecommendations = false;
    populated = true;
    await press('Try again');
    await open(discover);
    await wait("document.querySelector('.teamup-discover-recommended')");
    await screenshot('discover-desktop');
    await wait("document.querySelector('.winter-persistent-cat')");
    assert.equal(await evaluate(`(() => {
        const mochi = document.querySelector('.winter-persistent-cat');
        const previous = mochi.hasAttribute('data-advising-control-overlap');
        mochi.setAttribute('data-advising-control-overlap', '');
        const passesThrough = getComputedStyle(mochi).pointerEvents === 'none';
        mochi.toggleAttribute('data-advising-control-overlap', previous);
        return passesThrough && !!document.querySelector('.teamup-workspace[data-winter-protect-controls]');
    })()`), true);
    assert.equal(await evaluate("document.querySelector('.teamup-discover-icon svg')?.classList.contains('lucide-graduation-cap')"), true);
    await fillInput('[aria-label="Search projects"]', 'Rea');
    await wait("document.querySelector('.teamup-search-suggestions')?.innerText.includes('React')");
    assert.equal(projectQueries.findLast(query => query.search)?.search, 'Rea');
    await press('React');
    await evaluate(`document.querySelector('[aria-label="Clear project search"]').click()`);
    assert.equal(await evaluate("document.querySelector('[aria-label=\"Search projects\"]').value"), '');
    await wait("document.querySelector('.teamup-discovery .teamup-card h3')?.innerText === 'Campus Garden Lab'");
    await select('Category', 'Hackathon');
    await wait("document.body.innerText.includes('No projects match your search')");
    await press('Reset search and category');
    await wait("document.querySelector('.teamup-discovery .teamup-card h3')?.innerText === 'Campus Garden Lab'");

    await open(`${base}/projects/new`);
    await wait("document.querySelector('.teamup-project-stepper [aria-current=step]')");
    await press('Continue to Build Your Team');
    assert.ok(await evaluate("document.querySelector('.teamup-project-stepper [aria-current=step]').innerText.includes('Project Details')"));
    await fill('Project title', 'Garden sensor team');
    await fill('Description', 'Gather local temperature and moisture data.');
    await select('Category', 'Academic project');
    assert.equal(await evaluate("document.body.innerText.includes('Academic term')"), false);
    await fillInput('[aria-label="Recruitment date"]', '2027-12-12');
    await setTime('Time (Cairo)', '06', '00', 'PM');
    await captureWizard('wizard-1-details');
    await press('Continue to Build Your Team');
    await press('Add role');
    await fill('Role title', 'Developer');
    await chip('Required skills', 'Rea', 'React');
    await chip('Preferred skills', 'Sensors', 'Add “Sensors”');
    await captureWizard('wizard-2-team');
    await press('Continue to Academic Requirements');
    await wait("!document.querySelector('input[placeholder=\"Search university majors\"]')?.disabled");
    await chip('Eligible majors', 'Computer', 'Computer Science (CS)');
    await chip('Completed courses', 'Software', 'CS501 — Software Design');
    await fill('Minimum semester', '5');
    await captureWizard('wizard-3-academic');
    await press('Continue to Review & Publish');
    await wait("document.querySelector('.teamup-preview')?.innerText.includes('Garden sensor team')");
    assert.equal(projectWrites.length, 0);
    await captureWizard('wizard-4-review');
    await evaluate("document.querySelector('.teamup-project-stepper button').click()");
    await wait("document.querySelector('.teamup-wizard input')?.value === 'Garden sensor team'");
    await press('Mochi’s Village');
    await press('Keep editing');
    await press('Continue to Build Your Team');
    await press('Continue to Academic Requirements');
    await press('Continue to Review & Publish');
    await press('Publish project');
    await wait("location.pathname.endsWith('/aaaaaaaaaaaaaaaaaaaaaaaa') && document.body.innerText.includes('Garden sensor team')");
    assert.equal(projectWrites.length, 1);
    assert.equal('termId' in projectWrites[0], false);
    assert.deepEqual(projectWrites[0].criteria, { majors: ['CS'], minimumSemester: 5, completedCourses: ['CS501'] });
    await screenshot('project-details');
    await open(`${base}/projects/${projectId}/edit`);
    await wait("document.querySelector('.teamup-wizard input')?.value === 'Garden sensor team'");
    await screenshot('edit-project');
    await fill('Project title', 'Garden sensor studio');
    await press('Continue to Build Your Team');
    await press('Continue to Academic Requirements');
    await press('Continue to Review & Publish');
    await press('Save changes');
    await wait("location.pathname.endsWith('/aaaaaaaaaaaaaaaaaaaaaaaa') && document.body.innerText.includes('Garden sensor studio')");
    assert.equal(projectWrites[1].roles[0].id, roleId);
    await open(`${base}/my-projects`);
    await wait("document.querySelector('.teamup-owned-row')");
    assert.match(await evaluate("document.querySelector('.teamup-owned-row').innerText"), /Team formation — 1 of 4 members/);
    await press('Closed');
    await wait("document.body.innerText.includes('No projects in this filter')");
    assert.equal(projectQueries.at(-1).recruitment, 'closed');
    const filterRequestCount = projectQueries.length;
    await press('Recruiting');
    await wait("[...document.querySelectorAll('.teamup-filters [aria-pressed=true]')].some(node => node.textContent === 'Recruiting') && document.querySelector('.teamup-owned-row')");
    assert.ok(projectQueries.slice(filterRequestCount).some(query => query.recruitment === 'recruiting'));
    await screenshot('my-projects');
    await open(`${base}/my-projects/${projectId}?tab=recruitment&section=recommendations`);
    await wait("document.querySelector('.teamup-candidate-score strong')?.textContent === '80%'");
    await evaluate("document.querySelector('.teamup-match summary').click()");
    await screenshot('teammates');
    await open(`${base}/my-teams`);
    await wait("document.body.innerText.includes('Garden sensor studio')");
    await screenshot('my-teams');
    await open(`${base}/my-teams/${projectId}?tab=team&section=availability`);
    await wait("document.querySelectorAll('.teamup-availability-grid [role=columnheader]').length === 8");
    assert.equal(await evaluate("document.querySelectorAll('.teamup-availability-grid button').length"), 1);
    assert.equal(await evaluate("document.querySelector('.teamup-availability-readiness').open"), false);
    await screenshot('availability');
    const calendarRoute = `${base}/my-teams/${projectId}?tab=team&section=availability`;
    availabilityState = 'UNKNOWN';
    await open(calendarRoute);
    await wait("document.body.innerText.includes('We need a little more information before') && document.body.innerText.includes('cannot verify an academic schedule') && document.body.innerText.includes('has not declared')");
    assert.equal(await evaluate("!!document.querySelector('.teamup-availability-grid button')"), false);
    assert.equal(await evaluate("!!document.querySelector('.teamup-availability-grid [data-status=UNKNOWN]')"), true);
    await screenshot('availability-unknown');
    availabilityState = 'OUTSIDE';
    await open(calendarRoute);
    await wait("document.body.innerText.includes('outside the academic calendar')");
    assert.equal(await evaluate("!!document.querySelector('.teamup-availability-grid [data-status=UNKNOWN]')"), true);
    availabilityState = 'UNAVAILABLE';
    await open(calendarRoute);
    await wait("document.body.innerText.includes('No common time this week.')");
    assert.equal(await evaluate("!!document.querySelector('.teamup-availability-grid button')"), false);
    availabilityState = 'error';
    await open(calendarRoute);
    await wait("document.querySelector('.teamup-error')?.innerText.includes('could not be loaded')");
    availabilityState = null;
    await press('Try again');
    await wait("document.querySelector('.teamup-availability-grid button')");
    await open(`${base}/my-teams/${projectId}?tab=team&section=meetings`);
    await press('Schedule a meeting');
    await wait("document.querySelector('.teamup-availability-grid button')");
    await evaluate("document.querySelector('.teamup-availability-grid button').click()");
    assert.equal(await evaluate("document.querySelector('.teamup-availability-grid button').getAttribute('aria-pressed')"), 'true');
    await fill('Meeting title', 'Design review');
    assert.equal(await evaluate("!!document.querySelector('.teamup-meeting-editor input[type=datetime-local]')"), false);
    assert.equal(await evaluate("document.querySelector('.teamup-meeting-editor input[type=range]:last-of-type') !== null"), true);
    await press('45 min');
    rejectBooking = true;
    await press('Schedule meeting');
    await wait("document.querySelector('.teamup-error')?.innerText.includes('conflicts with another')");
    assert.equal(meeting, null);
    await screenshot('meeting-conflict');
    rejectBooking = false;
    await press('Schedule meeting');
    await wait("document.querySelector('.teamup-meeting')?.innerText.includes('Design review')");
    await screenshot('meetings');
    await cdp('Page.reload');
    await wait("document.querySelector('.teamup-meeting')?.innerText.includes('Design review')");
    await press('Reschedule');
    await wait("document.querySelector('.teamup-availability-grid button')");
    await evaluate("document.querySelector('.teamup-availability-grid button').click()");
    await press('15 min');
    await fillInput('.teamup-meeting-editor input[type=range]', '26');
    await press('Save new time');
    await wait("document.querySelector('.teamup-meeting')?.innerText.includes('20:30')");
    await press('Cancel meeting');
    await wait("document.querySelector('[role=dialog].action-dialog')");
    await evaluate("document.querySelector('[role=dialog].action-dialog .action-dialog-submit').click()");
    await wait("document.querySelector('.teamup-meeting [data-status=CANCELLED]')");
    teamOwner = false;
    await open(`${base}/my-teams/${projectId}?tab=team&section=availability`);
    await wait("document.querySelector('.teamup-availability-grid')");
    assert.equal(await evaluate("!!document.querySelector('.teamup-meeting-steps')"), false);
    assert.equal(await evaluate("!!document.querySelector('.teamup-availability-grid button')"), false);
    await open(`${base}/my-teams/${projectId}?tab=team&section=meetings`);
    await wait("document.querySelector('.teamup-meeting [data-status=CANCELLED]')");
    assert.equal(await evaluate("document.body.innerText.includes('Schedule a meeting')"), false);
    teamOwner = true;
    await open(`${base}/my-projects/${projectId}`);
    const expanded = ".teamup-project-menu-trigger[aria-expanded=true]";
    const selected = ".teamup-project-menu-options:not([hidden]) [aria-current=location]";
    await wait("document.querySelector('.teamup-project-tabs [aria-current=page]')?.textContent === 'Overview'");
    assert.equal(await evaluate("document.querySelector('.teamup-project-subtabs')"), null);
    await screenshot('dropdown-overview');
    await press('Recruitment');
    await wait(`document.querySelector('${expanded}')?.textContent === 'Recruitment'`);
    assert.equal(await evaluate("location.search"), '');
    await screenshot('dropdown-recruitment-open');
    await press('Recruitment');
    await wait(`!document.querySelector('${expanded}')`);
    await evaluate("document.querySelector('.teamup-project-menu-trigger').focus()");
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await wait(`document.querySelector('${expanded}')`);
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
    assert.match(await evaluate('document.activeElement.textContent'), /Applications/);
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(`!document.querySelector('${expanded}')`);
    assert.equal(await evaluate('document.activeElement.textContent'), 'Recruitment');
    await press('Recruitment');
    await press('Team');
    assert.equal(await evaluate(`document.querySelectorAll('${expanded}').length`), 1);
    await screenshot('dropdown-team-open');
    await evaluate("document.querySelector('.teamup-announcement-head').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
    await wait(`!document.querySelector('${expanded}')`);
    for (const [trigger, options] of [
        ['Recruitment', [['Applications', 'applications'], ['Recommended teammates', 'recommendations'], ['Sent invitations', 'invitations']]],
        ['Team', [['Members', 'members'], ['Meetings', 'meetings'], ['Common availability', 'availability']]],
        ['Tasks & milestones', [['Tasks', 'teamup-project-tasks'], ['Milestones', 'teamup-project-milestones']]]
    ]) {
        await press(trigger);
        if (trigger === 'Tasks & milestones') await screenshot('dropdown-work-open');
        for (const [label, destination] of options) {
            const option = `[...document.querySelectorAll('.teamup-project-menu-options:not([hidden]) a')].find(link => link.textContent.startsWith(${JSON.stringify(label)}))`;
            await wait(option);
            await evaluate(`${option}.click()`);
            await wait(`!document.querySelector('${expanded}') && [...document.querySelectorAll('.teamup-project-menu-options [aria-current=location]')].some(link => link.href.endsWith(${JSON.stringify(destination)}))`);
            if (destination.startsWith('teamup-project-')) await wait(`document.activeElement.id === '${destination}'`);
            await press(trigger);
            await wait(`document.querySelector('${selected}')?.textContent.startsWith(${JSON.stringify(label)})`);
            await evaluate("document.querySelector('.teamup-project-tabs').scrollIntoView({block:'center'})");
            await screenshot(`dropdown-selected-${destination}`);
        }
        await press(trigger);
    }
    await press('Team');
    await press('Overview');
    await wait(`location.search === '?tab=overview' && !document.querySelector('${expanded}')`);
    await screenshot('dropdown-all-closed');
    await evaluate('history.back()');
    await wait("location.hash === '#teamup-project-milestones' && document.querySelector('.teamup-task-group')");
    await evaluate('history.forward()');
    await wait("location.search === '?tab=overview' && document.querySelector('.teamup-description')");
    for (const [width, height] of [[768, 1024], [390, 844]]) {
        await viewport([width, height]);
        await press('Team');
        await noOverflow();
        await screenshot(`dropdown-team-${width}`);
        await press('Team');
    }

    const pages = [
        ['', '.village-globe-link', 'snow-globe'], ['/discover', '.teamup-discover-recommended', 'discover'], ['/profile', 'progress', 'profile'],
        ['/my-projects', '.teamup-owned-row', 'my-projects'], ['/my-teams', '.teamup-membership-row', 'my-teams'],
        ['/projects/new', '.teamup-project-stepper', 'create-project'],
        [`/projects/${projectId}/edit`, '.teamup-project-stepper', 'edit-project'],
        [`/projects/${projectId}`, '.teamup-description', 'project-details'],
        [`/my-projects/${projectId}?tab=recruitment&section=recommendations`, '.teamup-candidate-score', 'teammates'],
        [`/my-teams/${projectId}?tab=team&section=availability`, '.teamup-availability-grid', 'availability'],
        [`/my-teams/${projectId}?tab=team&section=meetings`, '.teamup-meeting', 'meetings'],
    ];
    for (const [width, height] of sizes) {
        await viewport([width, height]);
        for (const [path, selector, name] of pages) {
            await open(base + path);
            await wait(`document.querySelector(${JSON.stringify(selector)})`);
            await noOverflow();
            if (width === 390 || !path || path === '/discover') await screenshot(`${name}-${width}x${height}`);
        }
    }
    await open(`${base}/projects/${projectId}`);
    const actions = "[aria-label='Project actions'], [aria-label='More project actions']";
    if (await evaluate(`Boolean(document.querySelector(${JSON.stringify(actions)}))`)) {
        await evaluate(`document.querySelector(${JSON.stringify(actions)}).click()`);
    }
    await press('Close recruitment');
    await wait("document.querySelector('[role=dialog].action-dialog')");
    await evaluate("document.querySelector('[role=dialog].action-dialog .action-dialog-submit').click()");
    await wait("document.querySelector('.teamup-status[data-status=CLOSED]')");
    await open(discover);
    await wait("document.body.innerText.includes('No open projects right now') && document.body.innerText.includes('Your next adventure is waiting.')");
    role = 'ADVISING_STUDENT';
    project.status = 'OPEN';
    for (const [category, icon] of [['COMPETITION', 'trophy'], ['HACKATHON', 'code-xml'], ['PERSONAL', 'lightbulb']]) {
        project.category = category;
        await open(discover);
        await wait(`document.querySelector('.teamup-discover-icon svg.lucide-${icon}')`);
    }
    project.category = 'ACADEMIC';
    await open(discover);
    await wait("document.querySelector('.teamup-discover-recommended')");
    await screenshot('advising-student-discover');
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await open(base);
    await wait("document.querySelector('.village-globe-link img')?.naturalWidth > 0");
    await screenshot('advising-student-globe');
    await evaluate("document.querySelector('.village-globe-link').click()");
    await wait("document.querySelector('.village-passage') && getComputedStyle(document.querySelector('.village-passage')).display === 'none'");
    await screenshot('advising-student-village');
    await cdp('Emulation.setEmulatedMedia', { features: [] });
    await open(`${base}/profile`);
    await wait("document.querySelector('.teamup-profile-summary')");
    await open(`${base}/my-teams/${projectId}?tab=team&section=availability`);
    await wait("document.querySelector('.teamup-availability-grid')");
    await cdp('Page.navigate', { url: 'about:blank' });
    await wait("location.href === 'about:blank'");
    project.isOwner = false;
    await open(`${base}/my-teams/${projectId}?tab=team&section=availability`);
    await wait("document.querySelector('.teamup-availability-grid')");
    assert.equal(await evaluate("[...document.querySelectorAll('.teamup-project-menu-trigger')].some(node => node.textContent === 'Recruitment')"), false);
    await press('Team');
    await wait(`document.querySelector('${selected}')?.textContent === 'Common availability'`);
    await screenshot('dropdown-advising-member');
    role = 'COORDINATOR';
    await cdp('Page.navigate', { url: origin + base });
    await wait("document.querySelector('[role=alert] h1')?.textContent === 'Access Denied'");
    assert.equal(await evaluate("!!document.querySelector('.teamup-workspace')"), false);
    assert.deepEqual(exceptions, []);
    console.log(`TeamUp browser flows passed. Screenshots: ${output}`);
} finally {
    socket.close();
    await fetch(`${chrome}/json/close/${target.id}`);
    await new Promise(resolve => server.close(resolve));
}
