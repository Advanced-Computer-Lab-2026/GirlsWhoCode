// Local operator launcher. Never imported by production entry points.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { req91LocalConfig } from '../src/services/req91PaymentRuntime.js';
import { verifyReq92DemoDatabase } from '../src/demo/req92DemoConfig.js';
import { provisionReq92Demo } from '../src/demo/provisionReq92Demo.js';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { ExtraHoursGatewayAttempt } from '../src/models/ExtraHoursGatewayAttempt.js';
import { ExtraHoursPaymentEvidence } from '../src/models/ExtraHoursPaymentEvidence.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = join(root, '.req91-local');
const profile = process.argv[3] || 'website';
if (!/^[a-z][a-z0-9-]{0,24}$/.test(profile)) throw new Error('Safe local profile name required.');
const path = join(directory, `${profile}.json`);
const command = process.argv[2];
if (process.env.NODE_ENV === 'production') throw new Error('Mock website launcher is unavailable in production.');
function environment(config) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^PAYMOB_|^REQ91_PAYMOB_|^STRIPE_|^REQ91_STRIPE_|^NODE_OPTIONS$|^VITE_/.test(key)) delete env[key];
  return { ...env, NODE_ENV: 'test', REQ91_MOCK_WEBSITE: 'enabled', REQ92_RUN_DISPOSABLE_TESTS: 'yes',
    REQ91_LOCAL_PAY_NOW: 'enabled', REQ92_LOCAL_PAY_LATER: 'enabled', REQ92_DEMO_MODE: 'fictional-only',
    REQ92_DEMO_DATABASE: config.database, MONGO_URI: `mongodb://127.0.0.1:27099/${config.database}?replicaSet=req92-isolated&directConnection=true`,
    HOST: '127.0.0.1', PORT: '5000', SESSION_SECRET: config.sessionSecret,
    CLIENT_ORIGINS: 'http://localhost:5173,http://127.0.0.1:5173', GWC_LOCAL_API_PORT: '5000',
    REQ91_MOCK_RETURN_ORIGIN: 'http://localhost:5173', DOTENV_CONFIG_PATH: join(directory, 'no-dotenv-file') };
}
try {
  if (command === 'prepare') {
    try { await access(path); throw new Error('EXISTS'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const database = `req92_demo_mock91_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
    const credentials = [
      { key: 'req92-demo-advisor', role: 'Advisor', email: 'req91.advisor@test.local' },
      { key: 'req92-demo-coordinator', role: 'Coordinator', email: 'req91.coordinator@test.local' },
      { key: 'req92-demo-student', role: 'Advising Student', email: 'req91.student@test.local' },
      { key: 'req92-demo-admin', role: 'Fixture administrator', email: 'req91.mock.admin@guc.edu.eg' },
      { key: 'req92-demo-other', role: 'Other fictional student', email: 'req91.mock.other@student.guc.edu.eg' },
    ].map(account => ({ ...account, password: randomBytes(24).toString('base64url') }));
    const config = { fictional: true, database, sessionSecret: randomBytes(48).toString('hex'), credentials };
    Object.assign(process.env, environment(config));
    const isolation = req91LocalConfig();
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000 });
    await verifyReq92DemoDatabase(mongoose.connection, isolation);
    if ((await mongoose.connection.db.listCollections().toArray()).length) throw new Error('NONEMPTY');
    // Reserve an ignored credential file before writing accounts. Never overwrite.
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(path, JSON.stringify(config, null, 2), { flag: 'wx', mode: 0o600 });
    const fixture = await seedReq92DemoFixture(database, { workflow: true,
      identities: Object.fromEntries(credentials.map(account => [account.key, account])) });
    for (const model of [ExtraHoursGatewayAttempt, ExtraHoursPaymentEvidence]) { await model.createCollection(); await model.createIndexes(); }
    await mongoose.connection.db.collection('req91_payment_scope').insertOne({ _id: database, fictional: true,
      studentIds: [String(fixture.profile._id), String(fixture.otherProfile._id)], academicTermIds: [String(fixture.term._id)] });
    await provisionReq92Demo({ connection: mongoose.connection, config: isolation, manifest: fixture.manifest });
    await writeFile(path, JSON.stringify({ ...config, profileId: String(fixture.profile._id), termId: String(fixture.term._id), courseId: String(fixture.courseId) }, null, 2), { mode: 0o600 });
    console.log(`Prepared isolated fictional accounts, catalogue and installments. ZERO requests created. Credentials are only in ignored .req91-local/${profile}.json.`);
  } else {
    if (!['backend', 'frontend', 'browser-ready', 'browser-pay', 'browser-checkout', 'status'].includes(command)) throw new Error('COMMAND');
    const config = JSON.parse(await readFile(path, 'utf8'));
    if (config.fictional !== true || !config.profileId || !/^[a-f\d]{24}$/.test(config.profileId)
        || !/^[a-f\d]{96}$/.test(config.sessionSecret)) throw new Error('CONFIG');
    const env = environment(config); req91LocalConfig(env);
    if (command === 'status') {
      Object.assign(process.env, env);
      await mongoose.connect(env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000 });
      await verifyReq92DemoDatabase(mongoose.connection, req91LocalConfig(env));
      const rows = await mongoose.connection.db.collection('extrahoursrequests').find({ studentId: new mongoose.Types.ObjectId(config.profileId) },
        { projection: { _id: 1, coordinatorDecision: 1, settlementStatus: 1, paymentChoice: 1, approvedTotalCost: 1 } }).toArray();
      console.log(JSON.stringify({ fictional: true, requests: rows,
        verifiedEvidenceRecords: await ExtraHoursPaymentEvidence.countDocuments({ studentId: config.profileId }),
        gatewayAttempts: await ExtraHoursGatewayAttempt.countDocuments({ studentId: config.profileId }) }, null, 2));
    } else if (command === 'backend') {
      Object.assign(process.env, env);
      await import('./helpers/req91TestServer.mjs');
    } else if (command === 'frontend') {
      const requireClient = createRequire(join(root, 'client/package.json'));
      const vite = join(dirname(requireClient.resolve('vite/package.json')), 'bin/vite.js');
      const child = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
        { cwd: join(root, 'client'), env, stdio: 'inherit', windowsHide: true });
      child.on('exit', code => { process.exitCode = code ?? 1; });
      process.once('SIGINT', () => child.kill()); process.once('SIGTERM', () => child.kill());
    } else {
      Object.assign(process.env, env);
      const { runReq92DemoBrowser } = await import('./helpers/req92DemoBrowser.mjs');
      const account = key => ({ gucEmail: config.credentials.find(item => item.key === key).email });
      const passwords = Object.fromEntries(config.credentials.map(item => [item.email, item.password]));
      let existingAttempt;
      if (command === 'browser-checkout') {
        await mongoose.connect(env.MONGO_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000 });
        await verifyReq92DemoDatabase(mongoose.connection, req91LocalConfig(env));
        existingAttempt = await ExtraHoursGatewayAttempt.findOne({ studentId: config.profileId, status: 'PENDING' }).select('+checkoutUrl').lean();
        if (!existingAttempt || existingAttempt.amountPiasters !== 80000) throw new Error('PENDING_CHECKOUT_REQUIRED');
      }
      const outcome = process.argv[4] || 'SUCCEEDED';
      if (!['SUCCEEDED', 'FAILED', 'PENDING', 'CANCELLED'].includes(outcome)) throw new Error('OUTCOME');
      const result = await runReq92DemoBrowser({ websiteOrigin: 'http://localhost:5173', stopAfterApproval: command === 'browser-ready',
        requestId: existingAttempt && String(existingAttempt.requestId), existingCheckoutUrl: existingAttempt?.checkoutUrl,
        payNow: command === 'browser-pay' ? 'gateway' : null, gatewayOutcome: outcome,
        fixture: { advisor: account('req92-demo-advisor'), coordinator: account('req92-demo-coordinator'), user: account('req92-demo-student'),
          passwords, profile: { _id: config.profileId, studentNumber: 'DEMO-92' }, term: { _id: config.termId } },
        mode: 'development', expectedAmount: '800', staffWorkflow: existingAttempt ? null : { onCreated: async () => {}, onApproved: async () => {} } });
      if (existingAttempt) {
        const after = await ExtraHoursGatewayAttempt.findById(existingAttempt._id).select('+checkoutUrl').lean();
        if (JSON.stringify(after) !== JSON.stringify(existingAttempt)) throw new Error('CHECKOUT_CHANGED');
        console.log('Exact persisted checkout link opened successfully; Complete fictional sandbox payment displayed; existing pending attempt unchanged.');
      }
      if (!existingAttempt) console.log(`Normal role browser workflow ${command === 'browser-pay' ? outcome : 'AWAITING_PAYMENT_CHOICE'}: http://localhost:5173/student/extra-hours/${result.requestId}/${command === 'browser-pay' ? 'pay-now' : 'payment-choice'}`);
    }
  }
} catch {
  console.error('Local mock website command refused or failed. Check local ports, empty disposable database, browser path and ignored configuration. No shared database or real payment is used. Existing setup is never reset.');
  process.exitCode = 1;
} finally { if (['prepare', 'status', 'browser-checkout'].includes(command)) await mongoose.disconnect(); }
