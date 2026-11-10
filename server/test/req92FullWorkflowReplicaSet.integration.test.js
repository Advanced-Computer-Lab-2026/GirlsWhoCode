import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { Schedule } from '../src/models/Schedule.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
test('normal UI Advisor creation -> Coordinator approval -> student installment deferral', {
  skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' || !process.env.REQ92_DEMO_BROWSER_PATH,
}, async t => {
  const dbName = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const port = await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); }); });
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), CLIENT_ORIGINS: '', REQ92_LOCAL_PAY_LATER: 'disabled',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: dbName,
    MONGO_URI: `mongodb://127.0.0.1:27099/${dbName}?replicaSet=req92-isolated&directConnection=true`, SESSION_SECRET: randomBytes(48).toString('hex') };
  delete env.NODE_OPTIONS;
  await mongoose.connect(env.MONGO_URI, { autoCreate: false, autoIndex: false });
  let child;
  const directory = await mkdtemp(join(tmpdir(), 'gwc-req92-workflow-'));
  async function stop() {
    if (child && child.exitCode === null) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await Promise.race([exited, sleep(5000)]); }
    child = null;
  }
  t.after(async () => {
    await stop();
    try { if (mongoose.connection.name === dbName && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
    if (resolve(join(directory, '..')) === resolve(tmpdir()) && basename(directory).startsWith('gwc-req92-workflow-')) await rm(directory, { recursive: true, force: true });
  });
  async function start(enabled) {
    await stop(); let logs = '';
    child = spawn(process.execPath, ['src/index.js'], { cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...env, REQ92_LOCAL_PAY_LATER: enabled ? 'enabled' : 'disabled' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
    let failed; child.once('error', error => { failed = error; });
    for (let i = 0; i < 150; i++) {
      if (failed || child.exitCode !== null) throw new Error(`Normal server failed: ${logs.replace(/mongodb[^\s"']*/g, '[database configuration]')}`);
      if (logs.includes('API running at')) { assert.equal((await fetch(`${origin}/api/health`)).status, 200); return; }
      await sleep(100);
    }
    throw new Error('Normal server startup timeout');
  }
  const fixture = await seedReq92DemoFixture(dbName, { workflow: true });
  assert.equal(fixture.request, null);
  assert.equal(await ExtraHoursRequest.countDocuments({}), 0);
  assert.equal(await StudentInstallment.countDocuments({}), 0);
  const beforeSchedule = await Schedule.findOne({ studentId: fixture.profile._id }).lean();
  assert.ok(beforeSchedule.courseAssignments.every(item => item.assignedSlotIds.length === 0));
  const authorization = request => selectExtraHoursAuthorization({ requests: [request], courseId: fixture.courseId,
    courseCreditHours: 1, selectedHours: 31, standardAllowedHours: 30 });
  await start(false);
  async function login(user) {
    const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.gucEmail, password: fixture.password }) });
    assert.equal(response.status, 200);
    const Cookie = response.headers.get('set-cookie').split(';')[0];
    const token = await (await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie } })).json();
    return { Cookie, Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': token.data.csrfToken };
  }
  const { runReq92DemoBrowser } = await import('./helpers/req92DemoBrowser.mjs');
  const result = await runReq92DemoBrowser({ fixture, apiPort: port, mode: 'development', expectedAmount: '800', confirmationDocument: true, staffWorkflow: {
    async onCreated(requestId) {
      const request = await ExtraHoursRequest.findById(requestId).lean();
      assert.equal(String(request.requestedByUserId), String(fixture.advisor._id));
      assert.equal(String(request.studentId), String(fixture.profile._id));
      assert.equal(request.coordinatorDecision, 'PENDING'); assert.equal(request.approvedTotalCost, null);
      assert.equal(request.settlementStatus, 'NOT_STARTED'); assert.equal(authorization(request), null);
      assert.equal(await ExtraHoursRequest.countDocuments({}), 1);
      assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
      const studentHeaders = await login(fixture.user), advisorHeaders = await login(fixture.advisor);
      for (const headers of [studentHeaders, advisorHeaders]) {
        assert.equal((await fetch(`${origin}/api/extra-hours-requests/${requestId}/decision`, { method: 'POST', headers,
          body: JSON.stringify({ decision: 'approved', responseNote: 'Must not authorize this actor', expectedUpdatedAt: request.updatedAt.toISOString() }) })).status, 403);
      }
      assert.equal((await fetch(`${origin}/api/extra-hours-requests`, { method: 'POST', headers: studentHeaders,
        body: JSON.stringify({ studentId: String(fixture.profile._id), termId: String(fixture.term._id), requestedCourses: [{ courseId: String(fixture.courseId), requestedHours: 1 }] }) })).status, 403);
    },
    async onApproved(requestId) {
      const approved = await ExtraHoursRequest.findById(requestId).lean();
      assert.equal(String(approved.respondedByUserId), String(fixture.coordinator._id));
      assert.equal(approved.coordinatorDecision, 'APPROVED'); assert.equal(approved.approvedTotalCost, 800);
      assert.equal(approved.settlementStatus, 'AWAITING_PAYMENT_CHOICE'); assert.equal(authorization(approved), null);
      assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
      assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 0);
      assert.equal(await StudentInstallment.countDocuments({}), 0);
      const path = join(directory, 'selected-installments.json'); await writeFile(path, JSON.stringify(fixture.manifest));
      await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../src/scripts/provisionReq92Demo.mjs', import.meta.url)), path],
        { env, windowsHide: true });
      assert.equal(await StudentInstallment.countDocuments({}), 3);
      await start(true); // Explicit activation only after real provisioning.
    },
  } });
  const settled = await ExtraHoursRequest.findById(result.requestId).lean();
  assert.equal(settled.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
  assert.equal(settled.paymentChoice, 'PAY_LATER');
  assert.ok(settled.paymentChoiceConfirmedAt instanceof Date);
  assert.equal(String(authorization(settled).requestId), result.requestId);
  assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: settled._id, amountPiasters: 80000 }), 1);
  const charge = await InstallmentDeferredCharge.findOne({ extraHoursRequestId: settled._id }).lean();
  const installment = await StudentInstallment.findById(charge.installmentId).lean();
  assert.equal(charge.status, 'OUTSTANDING');
  assert.equal(String(charge.studentId), String(fixture.profile._id));
  assert.equal(String(installment.studentId), String(fixture.profile._id));
  assert.equal(String(installment.academicTermId), String(fixture.term._id));
  assert.equal(installment.reference, 'DEMO-92-FIRST');
  assert.equal(installment.dueAt.toISOString(), '2099-01-15T12:00:00.000Z');
  assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: settled._id, recordType: 'DEFERRED_CHARGE', status: 'SUCCEEDED', amount: 800 }), 1);
  assert.equal(settled.statusHistory.filter(item => item.value === 'DEFERRED_TO_NEXT_INSTALLMENT').length, 1);
  assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
  assert.equal(await ExtraHoursFinancialRecord.countDocuments({ recordType: 'PAYMENT_ATTEMPT' }), 0);
  const afterSchedule = await Schedule.findOne({ studentId: fixture.profile._id }).lean();
  assert.deepEqual(afterSchedule, beforeSchedule); // No course/slot assignment at approval or deferral.
  const ownerHeaders = await login(fixture.user), otherHeaders = await login(fixture.other);
  const documentUrl = `${origin}/api/extra-hours-payments/${result.requestId}/confirmation`;
  await t.test('94 genuine deferral view and repeat downloads are owned, stable and read-only', async () => {
    const view = await fetch(documentUrl, { headers: ownerHeaders });
    assert.equal(view.status, 200);
    const data = (await view.json()).data;
    assert.equal(data.documentType, 'DEFERRED_CONFIRMATION'); assert.equal(data.downloadAvailable, true);
    assert.equal(data.document.amountDue, 800); assert.equal(data.document.currency, 'EGP');
    assert.equal(data.document.deferredChargeReference, String(charge._id));
    const first = await fetch(`${documentUrl}/download`, { headers: ownerHeaders });
    assert.equal(first.status, 200); assert.match(first.headers.get('content-type'), /text\/plain; charset=utf-8/i);
    assert.match(first.headers.get('content-disposition'), /attachment; filename="extra-hours-deferral-/);
    assert.equal(first.headers.get('cache-control'), 'no-store');
    const text = await first.text();
    assert.match(text, /DEFERRED \/ UNPAID/); assert.match(text, /Amount due: 800.00 EGP/);
    assert.ok(text.includes(data.document.confirmationDate));
    assert.equal(await (await fetch(`${documentUrl}/download`, { headers: ownerHeaders })).text(), text);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({}), 1);
    assert.deepEqual(await ExtraHoursRequest.findById(settled._id).lean(), settled);
  });
  await t.test('94 protects both view and download from anonymous, foreign owners and staff', async () => {
    const advisorHeaders = await login(fixture.advisor);
    for (const suffix of ['', '/download']) {
      assert.equal((await fetch(documentUrl + suffix)).status, 401);
      assert.equal((await fetch(documentUrl + suffix, { headers: otherHeaders })).status, 404);
      assert.equal((await fetch(documentUrl + suffix, { headers: advisorHeaders })).status, 403);
      assert.equal((await fetch(documentUrl.replace(result.requestId, 'invalid') + suffix, { headers: ownerHeaders })).status, 400);
      assert.equal((await fetch(documentUrl + suffix + '?amount=1', { headers: ownerHeaders })).status, 400);
    }
  });
  await t.test('94 blocks tampered billing evidence, incorrect states, reversals and duplicate records', async () => {
    async function blocked() {
      assert.equal((await (await fetch(documentUrl, { headers: ownerHeaders })).json()).data.downloadAvailable, false);
      assert.equal((await fetch(`${documentUrl}/download`, { headers: ownerHeaders })).status, 409);
    }
    // Deliberately bypass the model's immutable amount to simulate corrupt stored
    // evidence in this owned disposable fixture; normal app writers cannot do so.
    assert.equal((await InstallmentDeferredCharge.collection.updateOne({ _id: charge._id }, { $set: { amountPiasters: 1 } })).modifiedCount, 1);
    await blocked();
    await InstallmentDeferredCharge.collection.updateOne({ _id: charge._id }, { $set: { amountPiasters: 80000 } });
    await ExtraHoursRequest.updateOne({ _id: settled._id }, { $set: { requestStatus: 'CANCELLED' } }); await blocked();
    await ExtraHoursRequest.updateOne({ _id: settled._id }, { $set: { requestStatus: 'SUBMITTED' } });
    const ledger = await ExtraHoursFinancialRecord.findOne({ extraHoursRequestId: settled._id }).lean();
    const { _id, ...copy } = ledger;
    const duplicate = await ExtraHoursFinancialRecord.create(copy); await blocked(); await ExtraHoursFinancialRecord.deleteOne({ _id: duplicate._id });
    const reversal = await ExtraHoursFinancialRecord.create({ ...copy, recordType: 'DEFERRED_CHARGE_CANCELLATION', status: 'PENDING', reversesRecordId: _id });
    await blocked(); await ExtraHoursFinancialRecord.updateOne({ _id: reversal._id }, { $set: { status: 'SUCCEEDED' } }); await blocked();
    await ExtraHoursFinancialRecord.deleteOne({ _id: reversal._id });
    await ExtraHoursFinancialRecord.updateOne({ _id }, { $set: { status: 'FAILED' } }); await blocked();
    await ExtraHoursFinancialRecord.updateOne({ _id }, { $set: { status: 'SUCCEEDED' } });
    assert.equal((await (await fetch(documentUrl, { headers: ownerHeaders })).json()).data.downloadAvailable, true);
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
  });
});
