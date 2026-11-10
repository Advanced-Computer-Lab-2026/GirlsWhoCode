import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { req92DemoConfig } from '../src/demo/req92DemoConfig.js';
import { provisionReq92Demo } from '../src/demo/provisionReq92Demo.js';
import { createReq92DemoApp } from '../src/demo/req92DemoApp.js';
import { createInstallmentBillingService } from '../src/services/installmentBillingService.js';
import { createExtraHoursDeferralService, deferralStore } from '../src/services/extraHoursDeferralService.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentWallet } from '../src/models/StudentWallet.js';

test('real isolated fictional demo integration', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async t => {
  const dbName = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const env = { NODE_ENV: 'test', REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: dbName };
  const config = req92DemoConfig(env);
  await mongoose.connect('mongodb://127.0.0.1:27099/?replicaSet=req92-isolated&directConnection=true', {
    dbName, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000,
  });
  t.after(async () => {
    try { if (mongoose.connection.name === dbName && mongoose.connection.host === '127.0.0.1' && mongoose.connection.port === 27099) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  const fixture = await seedReq92DemoFixture(dbName);
  const provision = manifest => provisionReq92Demo({ connection: mongoose.connection, config, manifest });
  await t.test('repeatable explicit provisioning uses existing accounts and preserves non-demo rows', async () => {
    await assert.rejects(createReq92DemoApp({ env, sessionSecret: randomBytes(48).toString('hex') }), /provisioning/);
    const directory = await mkdtemp(join(tmpdir(), 'gwc-req92-manifest-'));
    try {
      const manifestPath = join(directory, 'fictional.json');
      await writeFile(manifestPath, JSON.stringify(fixture.manifest));
      const run = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../src/scripts/provisionReq92Demo.mjs', import.meta.url)), manifestPath],
        { env: { ...process.env, ...env }, windowsHide: true });
      assert.match((await run()).stdout, /created: 3/);
      assert.match((await run()).stdout, /unchanged: 3/);
    } finally {
      if (resolve(join(directory, '..')) === resolve(tmpdir()) && basename(directory).startsWith('gwc-req92-manifest-')) await rm(directory, { recursive: true, force: true });
    }
    assert.deepEqual(await provision(fixture.manifest), { created: 0, unchanged: 3, fictional: true });
    const nonDemoFields = { ...fixture.manifest.installments[0] };
    delete nonDemoFields.scheduledAmountPiasters;
    const nonDemo = await createInstallmentBillingService().provision({ actor: { actor: 'administrator', id: fixture.manifest.administratorUserId },
      installment: { ...nonDemoFields, reference: 'DEMO-COLLISION',
        sourceSystem: 'UNRELATED', sourceReference: 'untouched' } });
    const before = await StudentInstallment.findById(nonDemo._id).lean();
    await assert.rejects(provision({ ...fixture.manifest, installments: [{ ...fixture.manifest.installments[0], reference: 'DEMO-COLLISION' }] }), /no overwrite/);
    assert.deepEqual(await StudentInstallment.findById(nonDemo._id).lean(), before);
    await assert.rejects(provision({ ...fixture.manifest, installments: [{ ...fixture.manifest.installments[0], dueAt: '2000-01-01T00:00:00Z' }] }), /future/);
    assert.equal(await StudentInstallment.countDocuments({ 'demo.datasetId': dbName }), 3);
  });
  const billing = createInstallmentBillingService({ demoDatasetId: dbName });
  await t.test('demo billing selects only eligible explicitly marked student/term installments', async () => {
    const next = await billing.nextInstallment({ studentId: String(fixture.profile._id), academicTermId: String(fixture.term._id) });
    assert.equal(next.reference, 'DEMO-92-FIRST');
    const demoRows = await StudentInstallment.find({ 'demo.datasetId': dbName }).lean();
    assert.ok(demoRows.every(row => row.currency === 'EGP' && row.demo.scheduledAmountPiasters === 200000));
  });
  const app = await createReq92DemoApp({ env, sessionSecret: randomBytes(48).toString('hex') });
  const server = app.listen(process.env.REQ92_DEMO_BROWSER_PATH ? 5012 : 0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function login(user) {
    const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.gucEmail, password: fixture.password }) });
    assert.equal(response.status, 200);
    const Cookie = response.headers.get('set-cookie').split(';')[0];
    const token = await (await fetch(`${origin}/api/auth/csrf-token`, { headers: { Cookie } })).json();
    return { Cookie, Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': token.data.csrfToken };
  }
  const headers = await login(fixture.user);
  const api = (id, suffix, body, auth = headers) => fetch(`${origin}/api/extra-hours-payments/${id}/${suffix}`, {
    method: body === undefined ? 'GET' : 'POST', headers: auth, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const authorize = request => selectExtraHoursAuthorization({ requests: [request], courseId: fixture.courseId,
    courseCreditHours: 1, selectedHours: 25, standardAllowedHours: 24 });
  await t.test('password login, Pay Later choice, protected confirmation, authorization and persistent refresh', async () => {
    const id = String(fixture.request._id);
    assert.equal((await fetch(`${origin}/api/auth/forgot-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 404);
    assert.equal(authorize(fixture.request.toObject()), null);
    assert.equal((await api(id, 'choice', { choice: 'PAY_LATER' })).status, 200);
    const before = (await (await api(id, 'deferral-eligibility')).json()).data;
    assert.equal(before.status, 'READY'); assert.equal(before.readyForConfirmation, true);
    assert.equal(before.approvedAmountPiasters, 60025); assert.equal(before.installmentReference, 'DEMO-92-FIRST');
    assert.equal((await api(id, 'deferral', { amountPiasters: 1 })).status, 400);
    assert.equal((await api(id, 'deferral', {}, await login(fixture.other))).status, 404);
    assert.equal((await api(id, 'deferral', {}, { Cookie: headers.Cookie })).status, 403);
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
    assert.equal((await api(id, 'deferral', {})).status, 200);
    const settled = await ExtraHoursRequest.findById(id).lean();
    assert.equal(settled.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
    assert.equal(String(authorize(settled).requestId), id);
    assert.equal(settled.statusHistory.filter(row => row.value === 'DEFERRED_TO_NEXT_INSTALLMENT').length, 1);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: id, amountPiasters: 60025 }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: id, amount: 600.25, recordType: 'DEFERRED_CHARGE', status: 'SUCCEEDED' }), 1);
    assert.equal((await (await api(id, 'deferral-eligibility')).json()).data.postingVerified, true);
    assert.equal((await api(id, 'deferral', {})).status, 409);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: id }), 1);
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ recordType: 'PAYMENT_ATTEMPT' }), 0);
  });
  await t.test('missing demo installments and invalid approved precision fail without authorization', async () => {
    const missing = await fixture.newRequest({ studentId: fixture.otherProfile._id, paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    await StudentInstallment.updateMany({ studentId: fixture.otherProfile._id }, { $set: { status: 'CLOSED' } });
    assert.equal((await api(String(missing._id), 'deferral', {}, await login(fixture.other))).status, 409);
    const invalid = await fixture.newRequest({ approvedTotalCost: 600.254, paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    assert.equal((await api(String(invalid._id), 'deferral', {})).status, 409);
    assert.equal(authorize(await ExtraHoursRequest.findById(invalid._id).lean()), null);
  });
  await t.test('concurrent demo HTTP confirmations post once and immediate reservations cannot defer', async () => {
    const request = await fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    const id = String(request._id);
    const results = await Promise.all([api(id, 'deferral', {}), api(id, 'deferral', {})]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: id }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: id }), 1);
    for (const settlementOption of ['WALLET', 'PAYMENT_GATEWAY']) {
      const reserved = await fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING', settlementOption });
      assert.equal((await api(String(reserved._id), 'deferral', {})).status, 409);
      assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: reserved._id }), 0);
    }
    assert.equal((await StudentWallet.findOne({ studentId: fixture.profile._id }).lean()).balance, 1000);
  });
  await t.test('demo transaction rollback leaves no charge, history, ledger or authorization', async () => {
    const request = await fixture.newRequest({ paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    const service = createExtraHoursDeferralService({ billing, runTransaction: async work => {
      const session = await mongoose.startSession();
      try { return await session.withTransaction(() => work({ ...deferralStore(session), async record() { throw new Error('demo rollback'); } })); }
      finally { await session.endSession(); }
    } });
    await assert.rejects(service.confirm({ requestId: String(request._id), actor: { id: String(fixture.user._id),
      studentId: String(fixture.profile._id), actor: 'advising_student', studentType: 'ADVISING' } }), /demo rollback/);
    const after = await ExtraHoursRequest.findById(request._id).lean();
    assert.equal(after.settlementStatus, 'PAYMENT_PENDING'); assert.equal(after.statusHistory.length, 0);
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: request._id }), 0);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: request._id }), 0);
    assert.equal(authorize(after), null);
  });
  await t.test('browser login, payment choice, confirmation and refresh against actual demo server', {
    skip: !process.env.REQ92_DEMO_BROWSER_PATH,
  }, async () => {
    const { runReq92DemoBrowser } = await import('./helpers/req92DemoBrowser.mjs');
    const request = await fixture.newRequest();
    await runReq92DemoBrowser({ fixture, requestId: String(request._id) });
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: request._id }), 1);
    assert.equal((await ExtraHoursRequest.findById(request._id).lean()).settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
  });
});
