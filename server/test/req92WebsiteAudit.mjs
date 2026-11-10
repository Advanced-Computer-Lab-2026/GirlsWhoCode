// Read credentials only from an ignored fictional profile prepared by the existing
// launcher. All request creation/approval/choice/deferral uses the real browser UI.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { req92LocalConfig } from '../src/services/req92LocalActivation.js';
import { verifyReq92DemoDatabase } from '../src/demo/req92DemoConfig.js';
import { runReq92DemoBrowser } from './helpers/req92DemoBrowser.mjs';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { ExtraHoursFinancialRecord } from '../src/models/ExtraHoursFinancialRecord.js';
import { InstallmentDeferredCharge } from '../src/models/InstallmentDeferredCharge.js';
import { StudentInstallment } from '../src/models/StudentInstallment.js';
import { StudentWallet } from '../src/models/StudentWallet.js';
import { Schedule } from '../src/models/Schedule.js';
import { selectExtraHoursAuthorization } from '../src/services/advisingExtraHoursAuthorizationPolicy.js';

let localSecrets = [];
try {
  if (process.env.NODE_ENV === 'production') throw new Error('PRODUCTION_REFUSED');
  const profile = process.argv[2], readyOnly = process.argv[3] === 'ready';
  if (!/^[a-z][a-z0-9-]{0,24}$/.test(profile || '')) throw new Error('PROFILE_REQUIRED');
  const config = JSON.parse(await readFile(new URL(`../../.req91-local/${profile}.json`, import.meta.url), 'utf8'));
  localSecrets = [config.sessionSecret, ...config.credentials.map(item => item.password)].filter(Boolean);
  assert.equal(config.fictional, true);
  Object.assign(process.env, { NODE_ENV: 'test', REQ92_LOCAL_PAY_LATER: 'enabled', REQ92_DEMO_MODE: 'fictional-only',
    REQ92_DEMO_DATABASE: config.database,
    MONGO_URI: `mongodb://127.0.0.1:27099/${config.database}?replicaSet=req92-isolated&directConnection=true` });
  const isolation = req92LocalConfig();
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  await verifyReq92DemoDatabase(mongoose.connection, isolation);
  assert.equal(await ExtraHoursRequest.countDocuments({}), 0, 'A fresh profile with ZERO requests is required');
  const account = key => ({ gucEmail: config.credentials.find(item => item.key === key).email });
  const fixture = { advisor: account('req92-demo-advisor'), coordinator: account('req92-demo-coordinator'), user: account('req92-demo-student'),
    profile: { _id: config.profileId, studentNumber: 'DEMO-92' }, term: { _id: config.termId },
    passwords: Object.fromEntries(config.credentials.map(item => [item.email, item.password])) };
  const before = await Schedule.findOne({ studentId: config.profileId }).lean();
  const result = await runReq92DemoBrowser({ fixture, mode: 'development', websiteOrigin: 'http://localhost:5173', expectedAmount: '800',
    stopAfterApproval: readyOnly, staffWorkflow: {
      async onCreated(requestId) {
        const request = await ExtraHoursRequest.findById(requestId).lean();
        assert.equal(request.coordinatorDecision, 'PENDING'); assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
      },
      async onApproved(requestId) {
        const request = await ExtraHoursRequest.findById(requestId).lean();
        assert.equal(request.coordinatorDecision, 'APPROVED'); assert.equal(request.approvedTotalCost, 800);
        assert.equal(request.settlementStatus, 'AWAITING_PAYMENT_CHOICE');
      },
    } });
  const request = await ExtraHoursRequest.findById(result.requestId).lean();
  if (readyOnly) {
    assert.equal(request.settlementStatus, 'AWAITING_PAYMENT_CHOICE');
    assert.equal(await InstallmentDeferredCharge.countDocuments({}), 0);
  } else {
    assert.equal(request.settlementStatus, 'DEFERRED_TO_NEXT_INSTALLMENT');
    assert.equal(request.statusHistory.filter(item => item.value === 'DEFERRED_TO_NEXT_INSTALLMENT').length, 1);
    const charges = await InstallmentDeferredCharge.find({ extraHoursRequestId: request._id }).lean(); assert.equal(charges.length, 1);
    assert.equal(charges[0].amountPiasters, 80000); assert.equal(charges[0].status, 'OUTSTANDING');
    const installment = await StudentInstallment.findById(charges[0].installmentId).lean();
    assert.equal(String(installment.studentId), config.profileId); assert.equal(String(installment.academicTermId), config.termId);
    assert.equal(installment.reference, 'DEMO-92-FIRST'); assert.equal(installment.dueAt.toISOString(), '2099-01-15T12:00:00.000Z');
    const records = await ExtraHoursFinancialRecord.find({ extraHoursRequestId: request._id }).lean(); assert.equal(records.length, 1);
    assert.equal(records[0].recordType, 'DEFERRED_CHARGE'); assert.equal(records[0].currency, 'EGP'); assert.equal(records[0].amount, 800);
    assert.equal(records[0].deferredChargeReference, String(charges[0]._id));
    assert.equal(String(selectExtraHoursAuthorization({ requests: [request], courseId: config.courseId, courseCreditHours: 1,
      selectedHours: 31, standardAllowedHours: 30 }).requestId), result.requestId);
  }
  assert.equal((await StudentWallet.findOne({ studentId: config.profileId }).lean()).balance, 1000);
  assert.equal(await ExtraHoursFinancialRecord.countDocuments({ recordType: 'PAYMENT_ATTEMPT' }), 0);
  assert.equal(await mongoose.connection.db.collection('extrahoursgatewayattempts').countDocuments({}), 0);
  assert.deepEqual(await Schedule.findOne({ studentId: config.profileId }).lean(), before);
  console.log(JSON.stringify({ fictional: true, requestId: result.requestId, amount: 800, currency: 'EGP',
    settlementStatus: request.settlementStatus, walletBalance: 1000, gatewayAttempts: 0, noAutomaticSlots: true,
    url: `http://localhost:5173/student/extra-hours/${result.requestId}/${readyOnly ? 'payment-choice' : 'deferred-payment'}` }, null, 2));
} catch (error) {
  let message = localSecrets.length ? String(error.message) : 'Local configuration or isolation validation failed.';
  for (const secret of localSecrets) message = message.replaceAll(secret, '[redacted]');
  console.error(`Req92 local website audit failed (${error.code || error.name}): ${message}`);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
