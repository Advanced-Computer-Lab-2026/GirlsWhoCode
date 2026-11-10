import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Uses an already-installed Chromium browser and its built-in DevTools protocol.
// No browser/dependency download, existing profile, external site or credentials.
export async function runReq92DemoBrowser({ fixture, requestId, mode = 'req92-demo', apiPort, staffWorkflow, expectedAmount = '600.25', payNow = null,
  gatewayOutcome = 'SUCCEEDED', websiteOrigin = null, stopAfterApproval = false, existingCheckoutUrl = null, confirmationDocument = false }) {
  const clientRequire = createRequire(new URL('../../../client/package.json', import.meta.url));
  const { createServer } = await import(pathToFileURL(clientRequire.resolve('vite')).href);
  const root = fileURLToPath(new URL('../../../client/', import.meta.url));
  let vite, browser, socket, closeBrowser;
  let stage = 'startup';
  const profile = await mkdtemp(join(tmpdir(), 'gwc-req92-browser-'));
  try {
    if (!websiteOrigin) {
    vite = await createServer({ root, configFile: join(root, 'vite.config.js'), configLoader: 'runner', mode,
      envDir: false, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
      cacheDir: join(profile, 'vite-cache'), logLevel: 'error',
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, ws: false,
        ...(apiPort ? { proxy: { '/api': `http://127.0.0.1:${apiPort}` } } : {}) } });
    await vite.listen();
    }
    if (websiteOrigin && websiteOrigin !== 'http://localhost:5173') throw new Error('Expected local website origin.');
    const origin = websiteOrigin || `http://127.0.0.1:${vite.httpServer.address().port}`;
    browser = spawn(process.env.REQ92_DEMO_BROWSER_PATH, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
      // Exact-port website audits target the verified IPv4 test launcher even
      // when another developer Vite process owns IPv6 localhost on that port.
      ...(websiteOrigin ? ['--host-resolver-rules=MAP localhost 127.0.0.1'] : []),
      `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
      '--disable-sync', '--disable-component-update', '--disable-default-apps', '--no-proxy-server', 'about:blank'],
    { stdio: 'ignore', windowsHide: true });
    let failure;
    browser.once('error', error => { failure = error; });
    let debuggingPort;
    for (let i = 0; i < 100; i++) {
      if (failure || browser.exitCode !== null) throw new Error('Installed browser could not start with an isolated profile.');
      try { debuggingPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); if (debuggingPort) break; } catch { /* startup */ }
      await sleep(100);
    }
    if (!debuggingPort) throw new Error('Browser debugging startup timed out.');
    const pages = await (await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)).json();
    const target = pages.find(page => page.type === 'page');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let sequence = 0;
    const pending = new Map(), events = new Map(), pageErrors = [], financialCalls = [];
    socket.addEventListener('message', event => {
      const response = JSON.parse(event.data);
      if (response.method === 'Network.requestWillBeSent') {
        const request = response.params.request;
        if (/wallet|gateway|paymob|checkout/i.test(new URL(request.url).pathname)
            && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) financialCalls.push(request.url);
      }
      if (response.method === 'Runtime.exceptionThrown') pageErrors.push(response.params.exceptionDetails.exception?.description || response.params.exceptionDetails.text);
      if (response.id) {
        const operation = pending.get(response.id);
        if (operation) { pending.delete(response.id); clearTimeout(operation.timer); response.error ? operation.reject(new Error(response.error.message)) : operation.resolve(response.result); }
      } else if (events.has(response.method)) { events.get(response.method)(); events.delete(response.method); }
    });
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Browser command timed out: ${method}`)); }, 15000);
        pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
      });
    }
    closeBrowser = () => send('Browser.close');
    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    async function wait(expression) {
      for (let i = 0; i < 300; i++) { if (await evaluate(`!!document.body && (${expression})`)) return; await sleep(100); }
      throw new Error(`Browser UI timed out: ${expression}; page: ${(await evaluate('document.body?.innerText || ""')).slice(0, 700)}; errors: ${JSON.stringify(pageErrors.slice(0, 3))}`);
    }
    async function navigation(command, params) {
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { events.delete('Page.loadEventFired'); reject(new Error('Browser page load timed out')); }, 15000);
        events.set('Page.loadEventFired', () => { clearTimeout(timer); resolve(); });
      });
      await send(command, params); await loaded;
    }
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    async function loginUi(account, destination) {
      await navigation('Page.navigate', { url: `${origin}/login` });
      await wait('!!document.querySelector("input[type=email]")');
      await evaluate(`(()=>{const set=(type,value)=>{const input=document.querySelector('input[type='+type+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));};set('email',${JSON.stringify(account.gucEmail)});set('password',${JSON.stringify(fixture.passwords?.[account.gucEmail] || fixture.password)});})()`);
      await evaluate('document.querySelector("button[type=submit]").click()');
      await wait(`location.pathname === ${JSON.stringify(destination)}`);
    }
    async function logoutUi() {
      await evaluate(`document.querySelector('button[aria-label="Logout"]').click()`);
      await wait(`!!document.querySelector('[role="alertdialog"]')`);
      await evaluate(`Array.from(document.querySelectorAll('[role="alertdialog"] button')).find(button=>button.textContent.trim()==='Logout').click()`);
      await wait('location.pathname === "/login"');
    }
    if (staffWorkflow) {
      stage = 'Advisor login and normal request creation';
      await loginUi(fixture.advisor, '/advisor/students');
      await wait(`!!document.querySelector('a[href="/advisor/extra-hours"]')`);
      await evaluate(`document.querySelector('a[href="/advisor/extra-hours"]').click()`);
      await wait('document.body.innerText.includes("New request")');
      await evaluate(`Array.from(document.querySelectorAll('section.extra-hours a')).find(link=>link.getAttribute('href')==='/advisor/students').click()`);
      await wait(`Array.from(document.querySelectorAll('tbody tr')).some(row=>row.textContent.includes('${fixture.profile.studentNumber}'))`);
      await evaluate(`Array.from(document.querySelectorAll('tbody tr')).find(row=>row.textContent.includes('${fixture.profile.studentNumber}')).querySelector('button').click()`);
      await wait(`!!document.querySelector('a[href="/advisor/students/${fixture.profile._id}/extra-hours/new"]')`);
      await evaluate(`document.querySelector('a[href="/advisor/students/${fixture.profile._id}/extra-hours/new"]').click()`);
      await wait(`!!document.querySelector('select option[value="${fixture.term._id}"]')`);
      await evaluate(`(()=>{const select=document.querySelector('section.extra-hours select');select.value='${fixture.term._id}';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await wait(`Array.from(document.querySelectorAll('tbody tr')).some(row=>row.textContent.includes('DEMO92'))`);
      await evaluate(`Array.from(document.querySelectorAll('tbody tr')).find(row=>row.textContent.includes('DEMO92')).querySelector('input[type=checkbox]').click()`);
      await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent.trim()==='Submit extra-hours request').click()`);
      await wait(`location.pathname.startsWith('/advisor/extra-hours/') && location.pathname.split('/').length === 4 && location.pathname.split('/').pop().length === 24`);
      requestId = await evaluate('location.pathname.split("/").pop()');
      await staffWorkflow.onCreated(requestId);
      stage = 'authorized Coordinator approval';
      await logoutUi();
      await loginUi(fixture.coordinator, '/coordinator/advisors/assign');
      await wait(`!!document.querySelector('a[href="/coordinator/extra-hours"]')`);
      await evaluate(`document.querySelector('a[href="/coordinator/extra-hours"]').click()`);
      await wait(`!!document.querySelector('a[href="/coordinator/extra-hours/${requestId}"]')`);
      await evaluate(`document.querySelector('a[href="/coordinator/extra-hours/${requestId}"]').click()`);
      await wait('!!document.querySelector("#coordinator-response-note")');
      await evaluate(`(()=>{const input=document.querySelector('#coordinator-response-note');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'Reviewed fictional one-hour request and authoritative itemized price.');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent.trim()==='Approve request').click()`);
      await wait('document.body.innerText.includes("Request approved successfully.")');
      await staffWorkflow.onApproved(requestId);
      await logoutUi();
    }
    stage = 'password login';
    await navigation('Page.navigate', { url: `${origin}/login` });
    await wait('!!document.querySelector("input[type=email]")');
    await evaluate(`(() => { const set=(type,value)=>{const input=document.querySelector('input[type='+type+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));};set('email',${JSON.stringify(fixture.user.gucEmail)});set('password',${JSON.stringify(fixture.passwords?.[fixture.user.gucEmail] || fixture.password)}); })()`);
    await evaluate('document.querySelector("button[type=submit]").click()');
    await wait('location.pathname === "/student/academic-records"');
    if (existingCheckoutUrl) {
      stage = 'existing pending checkout link without rewriting URL or creating an attempt';
      await navigation('Page.navigate', { url: `${origin}/student/extra-hours/${requestId}/pay-now` });
      await wait('Array.from(document.querySelectorAll("a")).some(link=>link.textContent==="Continue secure sandbox checkout")');
      const href = await evaluate('Array.from(document.querySelectorAll("a")).find(link=>link.textContent==="Continue secure sandbox checkout").href');
      assert.equal(href, existingCheckoutUrl);
      await evaluate('Array.from(document.querySelectorAll("a")).find(link=>link.textContent==="Continue secure sandbox checkout").click()');
      await wait('!!document.querySelector("#complete")');
      assert.equal(await evaluate('document.querySelector("#complete").textContent'), 'Complete fictional sandbox payment');
      assert.ok((await evaluate('document.body.innerText')).includes(expectedAmount));
      assert.deepEqual(financialCalls, [], 'Opening an existing checkout must not create or settle a payment');
      assert.deepEqual(pageErrors, []); return { requestId, existingCheckoutUrl: href };
    }
    if (mode === 'development') {
      stage = 'normal sidebar Extra Hours navigation';
      await wait(`!!document.querySelector('a[href="/student/extra-hours"]')`);
      await evaluate(`document.querySelector('a[href="/student/extra-hours"]').click()`);
      await wait('location.pathname === "/student/extra-hours"');
      await wait(`!!document.querySelector('a[href="/student/extra-hours/${requestId}/payment-choice"]')`);
      await evaluate(`Array.from(document.querySelectorAll('a')).find(link=>link.getAttribute('href')==='/student/extra-hours/${requestId}/payment-choice').click()`);
      await wait(`location.pathname === '/student/extra-hours/${requestId}/payment-choice'`);
    }
    stage = payNow ? 'Pay Now selection' : 'Pay Later selection';
    if (mode !== 'development') await navigation('Page.navigate', { url: `${origin}/student/extra-hours/${requestId}/payment-choice` });
    await wait('!!document.querySelector("input[value=PAY_LATER]")');
    assert.equal(await evaluate('!!document.querySelector("input[value=PAY_NOW]")'), true);
    if (stopAfterApproval) { assert.deepEqual(pageErrors, []); return { requestId }; }
    await evaluate(`document.querySelector('input[value=${payNow ? 'PAY_NOW' : 'PAY_LATER'}]').click()`);
    await evaluate('document.querySelector("button[type=submit]").click()');
    if (payNow) {
      await wait('document.body.innerText.includes("Confirmed: Pay Now")');
      await evaluate(`document.querySelector('a[href="/student/extra-hours/${requestId}/pay-now"]').click()`);
      await wait('document.body.innerText.includes("Wallet covers the full approved amount.")');
      assert.ok((await evaluate('document.body.innerText')).includes(expectedAmount));
      if (payNow === 'gateway') {
        await evaluate(`document.querySelector('input[value="PAYMENT_GATEWAY"]').click()`);
        await evaluate(`(()=>{const input=document.querySelector('input[type=tel]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'+201000000000');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
        await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Start secure sandbox payment').click()`);
        await wait('document.body.innerText.includes("Gateway status: PENDING")');
        await evaluate(`(()=>{const link=Array.from(document.querySelectorAll('a')).find(link=>link.textContent==='Continue secure sandbox checkout');link.href+='?returnOrigin='+encodeURIComponent(location.origin);link.click();})()`);
        await wait('document.body.innerText.includes("Fictional sandbox checkout")');
        await evaluate(`document.querySelector('#${gatewayOutcome === 'SUCCEEDED' ? 'complete' : gatewayOutcome.toLowerCase()}').click()`);
      } else await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Pay with Wallet').click()`);
      if (gatewayOutcome !== 'SUCCEEDED') {
        const message = gatewayOutcome === 'CANCELLED' ? 'Payment requires review.' : `Gateway status: ${gatewayOutcome}`;
        await wait(`document.body.innerText.includes(${JSON.stringify(message)})`);
        assert.equal(await evaluate('document.body.innerText.includes("Payment verified.")'), false);
        await navigation('Page.reload'); await wait(`document.body.innerText.includes(${JSON.stringify(message)})`);
        assert.deepEqual(pageErrors, []); return { requestId };
      }
      await wait('document.body.innerText.includes("Payment verified. Approved hours are active.")');
      await navigation('Page.reload');
      await wait('document.body.innerText.includes("Payment verified. Approved hours are active.")');
      assert.deepEqual(pageErrors, []);
      return { requestId };
    }
    await wait('document.body.innerText.includes("Confirmed: Pay Later")');
    stage = 'deferral confirmation';
    await wait(`!!document.querySelector('a[href="/student/extra-hours/${requestId}/deferred-payment"]')`);
    await evaluate(`document.querySelector('a[href="/student/extra-hours/${requestId}/deferred-payment"]').click()`);
    await wait('document.body.innerText.includes("DEMO-92-FIRST") && !!document.querySelector("input[type=checkbox]")');
    assert.equal(await evaluate('document.querySelector("button[type=submit]").disabled'), true);
    assert.ok((await evaluate('document.body.innerText')).includes(expectedAmount));
    assert.ok((await evaluate('document.body.innerText')).includes('2099-01-15'));
    await evaluate('document.querySelector("input[type=checkbox]").click()');
    assert.equal(await evaluate('document.querySelector("button[type=submit]").disabled'), false);
    await evaluate('document.querySelector("button[type=submit]").click()');
    await wait('document.body.innerText.includes("Deferral recorded.")');
    stage = 'persistent refresh';
    await navigation('Page.reload');
    await wait('document.body.innerText.includes("Deferral recorded.")');
    assert.equal(await evaluate('!!document.querySelector("button[type=submit]")'), false);
    stage = 'duplicate rejection';
    const duplicate = await evaluate(`(async()=>{ const token=await (await fetch('/api/auth/csrf-token')).json();const response=await fetch('/api/extra-hours-payments/${requestId}/deferral',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token.data.csrfToken},body:'{}'});return response.status; })()`);
    assert.equal(duplicate, 409);
    if (confirmationDocument) {
      stage = 'Requirement 94 confirmation view and actual browser file download';
      await wait(`!!document.querySelector('a[href="/student/extra-hours/${requestId}/confirmation"]')`);
      await evaluate(`document.querySelector('a[href="/student/extra-hours/${requestId}/confirmation"]').click()`);
      await wait('document.body.innerText.includes("Deferred-payment confirmation") && document.body.innerText.includes("DEMO-92-FIRST")');
      assert.ok((await evaluate('document.body.innerText')).includes(expectedAmount));
      assert.ok((await evaluate('document.body.innerText')).includes('not a paid receipt'));
      await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
      await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Download confirmation (.txt)').click()`);
      let downloaded;
      for (let i = 0; i < 150; i++) {
        try { downloaded = await readFile(join(profile, `extra-hours-confirmation-${requestId}.txt`), 'utf8'); break; }
        catch { await sleep(100); }
      }
      assert.ok(downloaded, 'Browser must save an actual downloaded file');
      assert.ok(downloaded.includes(`Amount due: ${Number(expectedAmount).toFixed(2)} EGP`));
      assert.ok(downloaded.includes('DEFERRED / UNPAID'));
      assert.ok(downloaded.includes('Related installment: DEMO-92-FIRST'));
      assert.ok(downloaded.includes(`Request: ${requestId}`));
      await navigation('Page.reload');
      await wait('document.body.innerText.includes("Deferred-payment confirmation")');
    }
    assert.deepEqual(financialCalls, [], 'Deferral must never submit to a wallet or gateway');
    assert.deepEqual(pageErrors, [], 'The complete browser workflow must have no uncaught exceptions');
    return { requestId };
  } catch (error) {
    throw new Error(`Browser ${stage} failed: ${error.message}`, { cause: error });
  } finally {
    // Graceful protocol shutdown closes the owned browser's child processes too.
    if (browser && browser.exitCode === null) {
      const exited = new Promise(resolve => browser.once('exit', resolve));
      await closeBrowser?.().catch(() => {});
      await Promise.race([exited, sleep(3000)]);
    }
    socket?.close();
    if (browser && browser.exitCode === null) { browser.kill(); await Promise.race([new Promise(resolve => browser.once('exit', resolve)), sleep(5000)]); }
    await vite?.close();
    const absolute = resolve(profile);
    if (browser?.exitCode !== null && resolve(join(absolute, '..')) === resolve(tmpdir()) && basename(absolute).startsWith('gwc-req92-browser-')) {
      await rm(absolute, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}
