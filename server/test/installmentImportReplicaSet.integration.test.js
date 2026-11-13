import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { InstallmentImportAudit } from '../src/models/InstallmentImportAudit.js';
import { createInstallmentImportService } from '../src/services/installmentImportService.js';
import express from 'express';
import { activateReq92SharedProject } from '../src/services/req92SharedProjectRuntime.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { createExtraHoursConfirmationService } from '../src/services/extraHoursConfirmationService.js';
import { extraHoursConfirmationDocument } from '../src/services/extraHoursConfirmationDocument.js';
import { createInstallmentImportRouter } from '../src/routes/installmentImportRoutes.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

test('controlled installment imports on an isolated replica set', {
  skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes',
}, async t => {
  // No dotenv, configurable URI, shared connection or existing database reuse.
  const name = `req92_import_test_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(`mongodb://127.0.0.1:27099/${name}?replicaSet=req92-isolated&directConnection=true`,
    { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 3000 });
  const admin = mongoose.connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  const options = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(hello.setName, 'req92-isolated');
  assert.equal(options.parsed.net.bindIp, '127.0.0.1');
  assert.equal(mongoose.connection.name, name);
  t.after(async () => { try { if (mongoose.connection.name === name && mongoose.connection.host === '127.0.0.1') await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); } });
  await StudentInstallment.createCollection(); await StudentInstallment.createIndexes();
  await InstallmentImportAudit.createCollection(); await InstallmentImportAudit.createIndexes();
  const actor = { actor: 'administrator', id: String(new mongoose.Types.ObjectId()) };
  const studentId = String(new mongoose.Types.ObjectId()), academicTermId = String(new mongoose.Types.ObjectId());
  await mongoose.connection.db.collection('users').insertOne({ _id: new mongoose.Types.ObjectId(actor.id), role: 'ADMINISTRATOR', accountStatus: 'ACTIVE' });
  await mongoose.connection.db.collection('students').insertOne({ _id: new mongoose.Types.ObjectId(studentId), studentType: 'ADVISING' });
  await mongoose.connection.db.collection('academicterms').insertOne({ _id: new mongoose.Types.ObjectId(academicTermId) });
  const row = { studentId, academicTermId, reference: 'TEST-INSTALLMENT', dueAt: '2099-01-15T12:00:00Z',
    currency: 'EGP', acceptsExtraHours: true, sourceReference: 'TEST-SOURCE-1' };
  const manifest = { importKey: 'TEST-BATCH', sourceSystem: 'ISOLATED-TEST', verificationReference: 'TEST-EVIDENCE', installments: [row] };
  const service = createInstallmentImportService({ approvedSources: ['ISOLATED-TEST'] });
  const run = (data = manifest, dryRun = false, user = actor) => service.run({ actor: user, manifest: data, dryRun });
  await t.test('disabled source and forged/inactive administrator cannot import', async () => {
    await assert.rejects(createInstallmentImportService().run({ actor, manifest }), { code: 'SOURCE_NOT_APPROVED' });
    await assert.rejects(run(manifest, false, { ...actor, actor: 'coordinator' }), { code: 'FORBIDDEN' });
    await assert.rejects(run(manifest, false, { ...actor, id: String(new mongoose.Types.ObjectId()) }), { code: 'FORBIDDEN' });
    await mongoose.connection.db.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(actor.id) }, { $set: { accountStatus: 'INACTIVE' } });
    await assert.rejects(run(), { code: 'FORBIDDEN' });
    await mongoose.connection.db.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(actor.id) }, { $set: { accountStatus: 'ACTIVE' } });
  });
  await t.test('strict validation, future dates, ownership context and duplicate input', async () => {
    for (const override of [{ studentId: 'bad' }, { dueAt: 'yesterday' }, { currency: 'USD' }, { dueAt: '2020-01-01T00:00:00Z' },
      { studentId: String(new mongoose.Types.ObjectId()) }, { academicTermId: String(new mongoose.Types.ObjectId()) }, { demo: { datasetId: 'bad' } }]) {
      await assert.rejects(run({ ...manifest, installments: [{ ...row, ...override }] }));
    }
    await assert.rejects(run({ ...manifest, installments: [row, row] }), { code: 'DUPLICATE_INPUT' });
    assert.equal(await StudentInstallment.countDocuments(), 0);
  });
  await t.test('dry run validates without creating installments or audit records', async () => {
    const result = await run(manifest, true); assert.equal(result.createdCount, 1);
    assert.equal(await StudentInstallment.countDocuments(), 0); assert.equal(await InstallmentImportAudit.countDocuments(), 0);
  });
  await t.test('apply provisions exact supplied facts and audit atomically', async () => {
    const result = await run(); assert.equal(result.createdCount, 1);
    const stored = await StudentInstallment.findOne().lean();
    assert.equal(stored.dueAt.toISOString(), '2099-01-15T12:00:00.000Z');
    assert.equal(stored.sourceSystem, manifest.sourceSystem); assert.equal(String(stored.provisionedByUserId), actor.id);
    const audit = await InstallmentImportAudit.findById(result.auditId).lean();
    assert.equal(audit.verificationReference, manifest.verificationReference);
    assert.equal(String(audit.installmentIds[0]), String(stored._id));
  });
  await t.test('same batch replays and new batch preserves identical existing facts', async () => {
    assert.equal((await run()).replayed, true);
    assert.equal((await run({ ...manifest, importKey: 'TEST-BATCH-2' })).unchangedCount, 1);
    assert.equal(await StudentInstallment.countDocuments(), 1);
  });
  await t.test('changed batch key payload and either conflicting unique identity reject', async () => {
    await assert.rejects(run({ ...manifest, verificationReference: 'OTHER' }), { code: 'IMPORT_KEY_CONFLICT' });
    for (const override of [{ dueAt: '2099-02-01T00:00:00Z' }, { reference: 'OTHER' }, { sourceReference: 'OTHER' }, { acceptsExtraHours: false }]) {
      await assert.rejects(run({ ...manifest, importKey: 'CONFLICT', installments: [{ ...row, ...override }] }), { code: 'INSTALLMENT_CONFLICT' });
    }
  });
  await t.test('batch validation failure leaves all new rows and audit absent', async () => {
    const fresh = { ...row, reference: 'NEW', sourceReference: 'NEW' };
    await assert.rejects(run({ ...manifest, importKey: 'ATOMIC', installments: [fresh, { ...row, acceptsExtraHours: false }] }));
    assert.equal(await StudentInstallment.countDocuments({ reference: 'NEW' }), 0);
    assert.equal(await InstallmentImportAudit.countDocuments({ importKey: 'ATOMIC' }), 0);
  });
  await t.test('audit insertion failure rolls back provisioning', async () => {
    const create = InstallmentImportAudit.create;
    InstallmentImportAudit.create = async () => { throw new Error('injected audit failure'); };
    try { await assert.rejects(run({ ...manifest, importKey: 'ROLLBACK', installments: [{ ...row, reference: 'ROLLBACK', sourceReference: 'ROLLBACK' }] }), /injected audit failure/); }
    finally { InstallmentImportAudit.create = create; }
    assert.equal(await StudentInstallment.countDocuments({ reference: 'ROLLBACK' }), 0);
  });
  await t.test('concurrent identical apply cannot duplicate installments or audit', async () => {
    const batch = { ...manifest, importKey: 'CONCURRENT', installments: [{ ...row, reference: 'CONCURRENT', sourceReference: 'CONCURRENT' }] };
    const results = await Promise.allSettled([run(batch), run(batch)]);
    assert.ok(results.some(result => result.status === 'fulfilled'));
    assert.equal(await StudentInstallment.countDocuments({ reference: 'CONCURRENT' }), 1);
    assert.equal(await InstallmentImportAudit.countDocuments({ importKey: 'CONCURRENT' }), 1);
    assert.equal((await run(batch)).replayed, true);
  });
  await t.test('shared runtime gates, normal student deferral, persistent Req94 and duplicate prevention', async () => {
    await InstallmentDeferredCharge.createCollection(); await InstallmentDeferredCharge.createIndexes();
    await ExtraHoursFinancialRecord.createCollection(); await ExtraHoursFinancialRecord.createIndexes();
    const config = { host: '127.0.0.1', database: name, sources: ['ISOLATED-TEST'], imports: true, apply: false, payLater: false };
    await assert.rejects(activateReq92SharedProject({ ...config, database: 'wrong' }), /identity/);
    const preview = await activateReq92SharedProject(config);
    await assert.rejects(preview.import({ actor, manifest, dryRun: false }), { code: 'IMPORT_DISABLED' });
    assert.equal((await preview.import({ actor, manifest, dryRun: true })).replayed, true);
    await assert.rejects(preview.confirm({}), { code: 'DEFERRAL_DISABLED' });
    await assert.rejects(activateReq92SharedProject({ ...config, payLater: true, sources: ['UNPROVISIONED'] }), /eligible installment/);
    const runtime = await activateReq92SharedProject({ ...config, payLater: true });
    const studentActor = { actor: 'advising_student', studentType: 'ADVISING', studentId, id: String(new mongoose.Types.ObjectId()) };
    const request = await ExtraHoursRequest.create({ studentId, academicTermId, requestedByUserId: actor.id,
      requestedHours: 1, requestedCourses: [{ courseId: new mongoose.Types.ObjectId(), requestedHours: 1, courseCategory: 'NEW', costPerHour: 800, calculatedCost: 800 }],
      eligibilitySnapshot: { eligible: true, checks: { isolatedFixture: true } }, approvedTotalCost: 800,
      coordinatorDecision: 'APPROVED', paymentChoice: 'PAY_LATER', paymentChoiceConfirmedAt: new Date(), settlementStatus: 'PAYMENT_PENDING' });
    const args = { requestId: String(request._id), studentId };
    assert.equal((await runtime.get(args)).readyForConfirmation, true);
    await ExtraHoursRequest.updateOne({ _id: request._id }, { $set: { paymentReviewRequired: true } });
    assert.equal((await runtime.get(args)).readyForConfirmation, false);
    await ExtraHoursRequest.updateOne({ _id: request._id }, { $set: { paymentReviewRequired: false } });
    await runtime.confirm({ requestId: args.requestId, actor: studentActor });
    assert.equal((await runtime.get(args)).postingVerified, true);
    const settled = await ExtraHoursRequest.findById(request._id).lean();
    assert.equal(String(selectExtraHoursAuthorization({ requests: [settled], courseId: settled.requestedCourses[0].courseId,
      courseCreditHours: 1, selectedHours: 31, standardAllowedHours: 30 }).requestId), args.requestId);
    const confirmation = createExtraHoursConfirmationService();
    const first = await confirmation.get(args), refreshed = await confirmation.get(args);
    assert.equal(first.status, 'AVAILABLE'); assert.deepEqual(first, refreshed);
    assert.ok(extraHoursConfirmationDocument(first).text.includes(first.document.installmentReference));
    assert.equal(await InstallmentDeferredCharge.countDocuments({ extraHoursRequestId: request._id }), 1);
    assert.equal(await ExtraHoursFinancialRecord.countDocuments({ extraHoursRequestId: request._id }), 1);
    await assert.rejects(runtime.confirm({ requestId: args.requestId, actor: studentActor }), { code: 'SETTLEMENT_CONFLICT' });
    await InstallmentDeferredCharge.collection.dropIndex('postingKey_1');
    await assert.rejects(activateReq92SharedProject({ ...config, payLater: true }), /indexes/);
    await InstallmentDeferredCharge.createIndexes();
    await ExtraHoursFinancialRecord.collection.dropIndex('reversesRecordId_1');
    await assert.rejects(activateReq92SharedProject({ ...config, payLater: true }), /reversal uniqueness index/);
    await ExtraHoursFinancialRecord.createIndexes();
  });
  await t.test('administrator import HTTP enforces session role, CSRF, strict body and disabled runtime', async () => {
    const config = { host: '127.0.0.1', database: name, sources: ['ISOLATED-TEST'], imports: true, apply: true, payLater: false };
    const runtime = await activateReq92SharedProject(config);
    const app = express(); app.use(express.json());
    const nonAdmin = String(new mongoose.Types.ObjectId());
    await mongoose.connection.db.collection('users').insertOne({ _id: new mongoose.Types.ObjectId(nonAdmin), role: 'COORDINATOR', accountStatus: 'ACTIVE' });
    app.use((req, res, next) => { req.session = { userId: req.get('test-user'), csrfToken: 'isolated-test-token' }; next(); });
    let enabled = true; const events = [];
    app.use('/imports', createInstallmentImportRouter({ runtime: () => enabled ? runtime : null, securityLog: event => events.push(event) }));
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const oldOrigins = process.env.CLIENT_ORIGINS; process.env.CLIENT_ORIGINS = origin;
    const call = (body, headers = {}, query = '') => fetch(origin + '/imports' + query, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin, 'test-user': actor.id, 'X-CSRF-Token': 'isolated-test-token', ...headers }, body: JSON.stringify(body) });
    try {
      assert.equal((await call({ manifest }, { 'test-user': '' })).status, 401);
      assert.equal((await call({ manifest }, { 'test-user': nonAdmin })).status, 403);
      assert.equal((await call({ manifest }, { 'X-CSRF-Token': '' })).status, 403);
      assert.equal((await call({ manifest }, { Origin: 'https://untrusted.invalid' })).status, 403);
      assert.equal((await call({ manifest, actor })).status, 400);
      assert.equal((await call({ manifest }, {}, '?forged=1')).status, 400);
      enabled = false; assert.equal((await call({ manifest })).status, 503); enabled = true;
      assert.equal((await call({ manifest })).status, 200);
      const httpManifest = { ...manifest, importKey: 'HTTP-APPLY', installments: [{ ...row, reference: 'HTTP', sourceReference: 'HTTP' }] };
      assert.equal((await call({ manifest: httpManifest, dryRun: false })).status, 200);
      assert.equal(await StudentInstallment.countDocuments({ reference: 'HTTP' }), 1);
      assert.equal((await call({ manifest: { ...manifest, sourceSystem: 'FORGED' } })).status, 403);
      assert.equal(events.at(-1).outcome, 'REJECTED'); assert.ok(!JSON.stringify(events).includes('TEST-EVIDENCE'));
    } finally { if (oldOrigins === undefined) delete process.env.CLIENT_ORIGINS; else process.env.CLIENT_ORIGINS = oldOrigins;
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
  await t.test('missing uniqueness index refuses even dry-run', async () => {
    await InstallmentImportAudit.collection.dropIndex('importKey_1');
    await assert.rejects(run(manifest, true), { code: 'IMPORT_INDEXES_REQUIRED' });
  });
});
