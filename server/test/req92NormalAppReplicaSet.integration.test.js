import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { provisionReq92Demo } from '../src/demo/provisionReq92Demo.js';
import { req92DemoConfig } from '../src/demo/req92DemoConfig.js';
import { activateReq92Local } from '../src/services/req92LocalActivation.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { Schedule } from '../src/models/Schedule.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
test('normal GirlsWhoCode entry points with real local Pay Later', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async t => {
  // Reserve a fresh test port; never reuse or stop the user's normal app.
  const port = await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); }); });
  const origin = `http://127.0.0.1:${port}`;
  const dbName = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), CLIENT_ORIGINS: '',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: dbName,
    MONGO_URI: `mongodb://127.0.0.1:27099/${dbName}?replicaSet=req92-isolated&directConnection=true`,
    SESSION_SECRET: randomBytes(48).toString('hex') };
  delete env.NODE_OPTIONS;
  const config = req92DemoConfig(env);
  await mongoose.connect(env.MONGO_URI, { autoIndex: false, autoCreate: false });
  let child;
  async function stop() {
    if (child && child.exitCode === null) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await Promise.race([exited, sleep(5000)]); }
    child = null;
  }
  t.after(async () => {
    await stop();
    try { if (mongoose.connection.name === dbName && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  const fixture = await seedReq92DemoFixture(dbName);
  await t.test('explicit local preparation reuses existing fixture definitions and cannot overwrite data', async () => {
    const setupDb = `req92_demo_${randomUUID().replaceAll('-', '')}`;
    const directory = await mkdtemp(join(tmpdir(), 'gwc-req92-setup-'));
    const targetEnv = { ...env, REQ92_LOCAL_PAY_LATER: 'enabled', REQ92_DEMO_DATABASE: setupDb,
      MONGO_URI: `mongodb://127.0.0.1:27099/${setupDb}?replicaSet=req92-isolated&directConnection=true` };
    const prepare = path => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../src/scripts/prepareReq92LocalFixtures.mjs', import.meta.url)), path],
      { env: targetEnv, windowsHide: true });
    try {
      const path = join(directory, 'selected.json');
      const result = JSON.parse((await prepare(path)).stdout);
      assert.equal(result.studentEmail, fixture.user.gucEmail);
      const manifest = JSON.parse(await readFile(path, 'utf8'));
      assert.equal(manifest.fictional, true); assert.equal(manifest.datasetId, setupDb);
      assert.equal(JSON.stringify(manifest).includes('password'), false);
      const database = mongoose.connection.getClient().db(setupDb);
      assert.equal(await database.collection('courses').countDocuments({ courseCode: 'DEMO92' }), 1);
      assert.equal(await database.collection('installmentdeferredcharges').countDocuments({}), 0);
      const count = await database.collection('users').countDocuments({});
      await assert.rejects(prepare(join(directory, 'different.json')));
      assert.equal(await database.collection('users').countDocuments({}), count);
    } finally {
      await mongoose.connection.getClient().db(setupDb).dropDatabase();
      if (resolve(join(directory, '..')) === resolve(tmpdir()) && basename(directory).startsWith('gwc-req92-setup-')) await rm(directory, { recursive: true, force: true });
    }
  });
  async function start(enabled, changes = {}, expectedFailure = false) {
    await stop();
    let logs = '';
    child = spawn(process.execPath, ['src/index.js'], { cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...env, REQ92_LOCAL_PAY_LATER: enabled ? 'enabled' : 'disabled', ...changes }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
    let failed;
    child.once('error', error => { failed = error; });
    for (let i = 0; i < 150; i++) {
      if (failed || child.exitCode !== null) {
        if (expectedFailure && child.exitCode !== 0) return;
        // Known local-only logs; redact any URI before diagnostic output.
        throw new Error(`Normal backend exited: ${logs.replace(/mongodb[^\s"']*/g, '[database configuration]')}`);
      }
      if (!expectedFailure && logs.includes('API running at')) {
        assert.equal((await fetch(`${origin}/api/health`)).status, 200); return;
      }
      await sleep(100);
    }
    throw new Error('Normal backend did not reach its expected startup state.');
  }
  async function login(user) {
    const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.gucEmail, password: fixture.password }) });
    assert.equal(response.status, 200);
    const Cookie = response.headers.get('set-cookie').split(';')[0];
    const token = await (await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie } })).json();
    return { Cookie, Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': token.data.csrfToken };
  }
  const api = (id, suffix, body, headers) => fetch(`${origin}/api/extra-hours-payments/${id}/${suffix}`, {
    method: body === undefined ? 'GET' : 'POST', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const pending = () => fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
  await t.test('normal startup refuses activation without provisioned data and rejects remote configuration', async () => {
    await start(true, {}, true);
    await start(true, { MONGO_URI: 'mongodb://203.0.113.1/shared' }, true);
    await stop();
  });
  await provisionReq92Demo({ connection: mongoose.connection, config, manifest: fixture.manifest });
  await t.test('activation requires actual unique indexes and a working transaction', async () => {
    await InstallmentDeferredCharge.collection.dropIndex('postingKey_1');
    await assert.rejects(activateReq92Local(config), /indexes/);
    await InstallmentDeferredCharge.createIndexes();
    assert.equal(typeof (await activateReq92Local(config)).confirm, 'function');
  });
  await t.test('normal mounted route fails closed when its server flag is disabled', async () => {
    await start(false);
    const headers = await login(fixture.user), request = await pending();
    assert.equal((await api(request._id, 'deferral', {}, headers)).status, 503);
    const view = (await (await api(request._id, 'deferral-eligibility', undefined, headers)).json()).data;
    assert.equal(view.confirmationEnabled, false); assert.equal(view.readyForConfirmation, false);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
    await stop();
  });
  await start(true);
  await t.test('normal protected route posts once under concurrency and rejects forged amounts/ownership', async () => {
    const headers = await login(fixture.user), otherHeaders = await login(fixture.other), request = await pending();
    const id = String(request._id);
    const mine = (await (await fetch(`${origin}/api/student-extra-hours`, { headers })).json()).data;
    assert.ok(mine.items.some(item => item.requestId === id && item.deferralReviewAvailable));
    const others = (await (await fetch(`${origin}/api/student-extra-hours`, { headers: otherHeaders })).json()).data;
    assert.ok(others.items.every(item => item.requestId !== id && item.requestId !== String(fixture.request._id)));
    assert.equal((await fetch(`${origin}/api/student-extra-hours?studentId=other`, { headers })).status, 400);
    assert.equal((await fetch(`${origin}/api/students/${fixture.profile._id}/advising-credit-hours`, { headers })).status, 403);
    assert.equal((await api(id, 'deferral-eligibility', undefined, {})).status, 401);
    assert.equal((await api(id, 'deferral', {}, otherHeaders)).status, 404);
    assert.equal((await api(id, 'deferral', { amountPiasters: 1 }, headers)).status, 400);
    const view = (await (await api(id, 'deferral-eligibility', undefined, headers)).json()).data;
    assert.equal(view.confirmationEnabled, true); assert.equal(view.installmentReference, 'DEMO-92-FIRST');
    const responses = await Promise.all([api(id, 'deferral', {}, headers), api(id, 'deferral', {}, headers)]);
    assert.deepEqual(responses.map(result => result.status).sort(), [200, 409]);
    assert.equal((await api(id, 'deferral', {}, headers)).status, 409);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: id, amountPiasters: 60025 }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: id, amount: 600.25 }), 1);
    assert.equal((await (await api(id, 'deferral-eligibility', undefined, headers)).json()).data.postingVerified, true);
  });
  await t.test('normal route rejects inactive or unapproved requests without changing financial state', async () => {
    const headers = await login(fixture.user);
    const beforeCharges = await InstallmentDeferredCharge.countDocuments({});
    const beforeRecords = await ExtraHoursFinancialRecord.countDocuments({});
    for (const overrides of [{ requestStatus: 'CANCELLED' }, { coordinatorDecision: 'PENDING' }, { coordinatorDecision: 'REJECTED' }]) {
      const request = await fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', ...overrides });
      const before = await ExtraHoursRequest.findById(request._id).lean();
      const response = await api(request._id, 'deferral', {}, headers);
      assert.equal(response.status, 409);
      assert.equal((await response.json()).error.code, 'REQUEST_NOT_APPROVED');
      assert.deepEqual(await ExtraHoursRequest.findById(request._id).lean(), before);
    }
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), beforeCharges);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), beforeRecords);
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
  });
  await t.test('normal route rejects missing installments and conflicting immediate reservations', async () => {
    const otherHeaders = await login(fixture.other), headers = await login(fixture.user);
    await StudentInstallment.updateMany({ studentId: fixture.otherProfile._id }, { $set: { status: 'CLOSED' } });
    const missing = await fixture.newRequest({ studentId: fixture.otherProfile._id, paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    assert.equal((await api(missing._id, 'deferral', {}, otherHeaders)).status, 409);
    for (const settlementOption of ['WALLET', 'PAYMENT_GATEWAY']) {
      const reserved = await fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', settlementOption });
      assert.equal((await api(reserved._id, 'deferral', {}, headers)).status, 409);
    }
  });
  await t.test('normal frontend browser login, Pay Later confirmation and persisted refresh', { skip: !process.env.REQ92_DEMO_BROWSER_PATH }, async () => {
    const { runReq92DemoBrowser } = await import('./helpers/req92DemoBrowser.mjs');
    const request = await fixture.newRequest();
    await runReq92DemoBrowser({ fixture, requestId: String(request._id), mode: 'development', apiPort: port });
    const settled = await ExtraHoursRequest.findById(request._id).lean();
    assert.equal(settled.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: request._id }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: request._id }), 1);
    assert.equal(String(selectExtraHoursAuthorization({ requests: [settled], courseId: fixture.courseId,
      courseCreditHours: 1, selectedHours: 25, standardAllowedHours: 24 }).requestId), String(request._id));
    assert.equal(await Schedule.countDocuments({}), 0);
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ recordType: 'PAYMENT_ATTEMPT' }), 0);
  });
});
