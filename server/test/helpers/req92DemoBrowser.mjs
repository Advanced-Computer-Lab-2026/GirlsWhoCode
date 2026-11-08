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
export async function runReq92DemoBrowser({ fixture, requestId }) {
  const clientRequire = createRequire(new URL('../../../client/package.json', import.meta.url));
  const { createServer } = await import(pathToFileURL(clientRequire.resolve('vite')).href);
  const root = fileURLToPath(new URL('../../../client/', import.meta.url));
  let vite, browser, socket, closeBrowser;
  let stage = 'startup';
  const profile = await mkdtemp(join(tmpdir(), 'gwc-req92-browser-'));
  try {
    vite = await createServer({ root, configFile: join(root, 'vite.config.js'), configLoader: 'runner', mode: 'req92-demo',
      cacheDir: join(profile, 'vite-cache'), logLevel: 'error',
      server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, ws: false } });
    await vite.listen();
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
    browser = spawn(process.env.REQ92_DEMO_BROWSER_PATH, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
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
    const pending = new Map(), events = new Map(), pageErrors = [];
    socket.addEventListener('message', event => {
      const response = JSON.parse(event.data);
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
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    }
    async function wait(expression) {
      for (let i = 0; i < 300; i++) { if (await evaluate(expression)) return; await sleep(100); }
      throw new Error(`Browser UI timed out: ${expression}; page: ${(await evaluate('document.body.innerText')).slice(0, 700)}; errors: ${JSON.stringify(pageErrors.slice(0, 3))}`);
    }
    async function navigation(command, params) {
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { events.delete('Page.loadEventFired'); reject(new Error('Browser page load timed out')); }, 15000);
        events.set('Page.loadEventFired', () => { clearTimeout(timer); resolve(); });
      });
      await send(command, params); await loaded;
    }
    await send('Page.enable'); await send('Runtime.enable');
    stage = 'password login';
    await navigation('Page.navigate', { url: `${origin}/login` });
    await wait('!!document.querySelector("input[type=email]")');
    await evaluate(`(() => { const set=(type,value)=>{const input=document.querySelector('input[type='+type+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));};set('email',${JSON.stringify(fixture.user.gucEmail)});set('password',${JSON.stringify(fixture.password)}); })()`);
    await evaluate('document.querySelector("button[type=submit]").click()');
    await wait('location.pathname === "/student/academic-records"');
    stage = 'Pay Later selection';
    await navigation('Page.navigate', { url: `${origin}/student/extra-hours/${requestId}/payment-choice` });
    await wait('!!document.querySelector("input[value=PAY_LATER]")');
    await evaluate('document.querySelector("input[value=PAY_LATER]").click()');
    await evaluate('document.querySelector("button[type=submit]").click()');
    await wait('document.body.innerText.includes("Confirmed: Pay Later")');
    stage = 'deferral confirmation';
    await navigation('Page.navigate', { url: `${origin}/student/extra-hours/${requestId}/deferred-payment` });
    await wait('document.body.innerText.includes("DEMO-92-FIRST") && !!document.querySelector("input[type=checkbox]")');
    assert.equal(await evaluate('document.querySelector("button[type=submit]").disabled'), true);
    assert.match(await evaluate('document.body.innerText'), /600\.25/);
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
    try { await vite?.close(); } catch (error) { throw new Error(`Demo Vite cleanup failed: ${error.message}`, { cause: error }); }
    const absolute = resolve(profile);
    if (browser?.exitCode !== null && resolve(join(absolute, '..')) === resolve(tmpdir()) && basename(absolute).startsWith('gwc-req92-browser-')) {
      await rm(absolute, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}
