import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function verifyWalletLocalBrowser({ executable, origin, email, password, requestId, expectedBalance }) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/); assert.match(requestId, /^[a-f\d]{24}$/);
  const profile = await mkdtemp(join(tmpdir(), 'gwc-wallet-browser-'));
  const browser = spawn(executable, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-sync', '--disable-component-update', '--no-proxy-server', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let socket, send, failure; browser.once('error', error => { failure = error; });
  try {
    let debuggingPort;
    for (let i = 0; i < 100; i++) {
      assert.ok(!failure && browser.exitCode === null, 'Isolated browser failed to start');
      try { debuggingPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); if (debuggingPort) break; } catch { /* startup */ }
      await sleep(100);
    }
    assert.ok(debuggingPort, 'Browser debugging unavailable');
    const pages = await (await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)).json();
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let sequence = 0; const pending = new Map(), walletPosts = [], gatewayPosts = [];
    socket.addEventListener('message', event => {
      const response = JSON.parse(event.data);
      if (response.id) {
        const operation = pending.get(response.id); if (!operation) return;
        pending.delete(response.id); clearTimeout(operation.timer);
        response.error ? operation.reject(Error('Browser protocol error')) : operation.resolve(response.result);
      } else if (response.method === 'Network.requestWillBeSent') {
        const { request } = response.params;
        if (request.method === 'POST' && request.url.includes('/wallet-payment')) walletPosts.push(request.url);
        if (request.method === 'POST' && /gateway-payment|gateway-reconcile|stripe\/webhook/.test(request.url)) gatewayPosts.push(request.url);
      }
    });
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(Error('Browser command timeout')); }, 15000);
      pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw Error('Browser page evaluation failed'); return result.result.value;
    };
    const wait = async expression => {
      for (let i = 0; i < 150; i++) { if (await evaluate(`!!document.body && (${expression})`)) return; await sleep(200); }
      throw Error(`Wallet browser wait failed: ${expression}`);
    };
    const navigate = async path => { await send('Page.navigate', { url: origin + path }); await wait(`location.pathname === ${JSON.stringify(path)}`); };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await navigate('/login'); await wait('!!document.querySelector("input[type=email]")');
    await evaluate(`(()=>{const set=(type,value)=>{const input=document.querySelector('input[type='+type+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));};set('email',${JSON.stringify(email)});set('password',${JSON.stringify(password)});})()`);
    await evaluate('document.querySelector("button[type=submit]").click()'); await wait('location.pathname.startsWith("/student/")');
    await navigate(`/student/extra-hours/${requestId}`); await wait('document.body.innerText.includes("800")');
    await navigate(`/student/extra-hours/${requestId}/payment-choice`); await wait('!!document.querySelector("input[value=PAY_NOW]")');
    await evaluate('document.querySelector("input[value=PAY_NOW]").click()');
    await wait('!document.querySelector("button[type=submit]").disabled');
    await evaluate('document.querySelector("button[type=submit]").click()');
    await wait(`!!document.querySelector('a[href="/student/extra-hours/${requestId}/pay-now"]')`);
    await evaluate(`document.querySelector('a[href="/student/extra-hours/${requestId}/pay-now"]').click()`);
    await wait('!!document.querySelector("input[value=WALLET]") && document.body.innerText.includes("2,000")');
    await evaluate('document.querySelector("input[value=WALLET]").click()');
    assert.equal(await evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Pay with Wallet").disabled'), false);
    await evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Pay with Wallet").click()');
    await wait('document.body.innerText.includes("Payment verified. Approved hours are active.")');
    await send('Page.reload'); await wait('document.body.innerText.includes("Payment verified. Approved hours are active.")');
    const confirmation = await evaluate(`(async()=>{const r=await fetch('/api/extra-hours-payments/${requestId}/confirmation');return {status:r.status,data:(await r.json()).data};})()`);
    assert.equal(confirmation.status, 200); assert.equal(confirmation.data.documentType, 'PAID_RECEIPT');
    assert.equal(confirmation.data.document.amount, 800); assert.equal(confirmation.data.document.paymentMethod, 'WALLET');
    await evaluate(`document.querySelector('a[href="/student/extra-hours/${requestId}/confirmation"]').click()`);
    await wait('document.body.innerText.includes("WALLET") && document.body.innerText.includes("800")');
    const download = await evaluate(`(async()=>{const r=await fetch('/api/extra-hours-payments/${requestId}/confirmation/download');const bytes=new Uint8Array(await r.arrayBuffer());return {status:r.status,type:r.headers.get('content-type'),header:String.fromCharCode(...bytes.slice(0,5)),bytes:bytes.length};})()`);
    assert.equal(download.status, 200); assert.match(download.type, /application\/pdf/); assert.equal(download.header, '%PDF-'); assert.ok(download.bytes > 1000);
    await navigate('/student/wallet'); await wait(`document.body.innerText.includes(${JSON.stringify(expectedBalance.toLocaleString('en-US'))})`);
    const wallet = await evaluate('(async()=> (await (await fetch("/api/wallets/me")).json()).data)()');
    assert.equal(wallet.balance, expectedBalance); assert.equal(wallet.transactions[0].amount, 800); assert.equal(wallet.transactions[0].type, 'PAYMENT_DEBIT');
    assert.equal(walletPosts.length, 1); assert.equal(gatewayPosts.length, 0);
    return { requestId, login: 'PASS', payNowChoice: 'PASS', walletSelection: 'PASS', paidAfterRefresh: 'PASS',
      walletHistory: 'PASS', receiptView: 'PASS', authenticatedReceiptDownload: 'PASS', walletPostCount: walletPosts.length, gatewayPostCount: gatewayPosts.length };
  } finally {
    if (browser.exitCode === null) { await send?.('Browser.close').catch(() => {}); await sleep(300); }
    socket?.close(); if (browser.exitCode === null) browser.kill();
    // Retain this newly created synthetic profile; do not delete existing data.
  }
}
