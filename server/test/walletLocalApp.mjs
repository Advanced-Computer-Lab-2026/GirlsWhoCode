import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import net from 'node:net';
import mongoose from 'mongoose';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';
import { req91LocalConfig } from '../src/services/req91PaymentRuntime.js';
import { verifyReq92DemoDatabase } from '../src/demo/req92DemoConfig.js';

// Separate operator launcher: no dotenv, shared configuration or existing server reuse.
const root = fileURLToPath(new URL('../../', import.meta.url));
const arg = name => process.argv.find(value => value.startsWith(`${name}=`))?.slice(name.length + 1);
const executable = arg('--mongod-path'), apiPort = Number(arg('--api-port') || 5057), webPort = Number(arg('--web-port') || 5178);
const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));
const children = []; let adminClient;
async function freePort(port) {
  assert.ok(Number.isInteger(port) && port > 1024 && port < 65536);
  await new Promise((resolvePort, reject) => { const probe = net.createServer(); probe.once('error', reject); probe.listen(port, '127.0.0.1', () => probe.close(resolvePort)); });
}
async function healthy(url) {
  for (let i = 0; i < 150; i++) {
    assert.ok(children.every(child => child.exitCode === null), 'Owned service stopped unexpectedly');
    try { if ((await fetch(url)).ok) return; } catch { /* startup */ }
    await sleep(200);
  }
  throw Error('LOCAL_APP_HEALTH_TIMEOUT');
}
function start(args, options) {
  const child = spawn(process.execPath, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  // Do not forward arbitrary service exceptions or environment data to reports.
  child.on('error', () => console.error('An owned local app process could not start.'));
  for (const stream of [child.stdout, child.stderr]) stream.on('data', () => {});
  return child;
}
try {
  assert.ok(executable, 'Use --mongod-path=<existing approved executable>');
  assert.notEqual(apiPort, webPort); assert.ok(![apiPort, webPort].includes(27099));
  assert.equal(spawnSync(executable, ['--version'], { stdio: 'ignore', windowsHide: true, timeout: 10000 }).status, 0);
  // Never stop or reuse someone else's database or app process.
  await freePort(27099); await freePort(apiPort); await freePort(webPort);
  const directory = await mkdtemp(join(tmpdir(), 'gwc-wallet-app-'));
  const mongod = spawn(executable, ['--replSet', 'req92-isolated', '--bind_ip', '127.0.0.1', '--port', '27099',
    '--dbpath', directory, '--logpath', join(directory, 'mongod.log')], { stdio: 'ignore', windowsHide: true });
  children.push(mongod); let startupFailed = false; mongod.once('error', () => { startupFailed = true; });
  for (let i = 0; i < 50; i++) {
    assert.ok(!startupFailed && mongod.exitCode === null, 'Owned database startup failed');
    const candidate = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27099/?directConnection=true', { serverSelectionTimeoutMS: 500 });
    try { await candidate.connect(); adminClient = candidate; break; } catch { await candidate.close(); await sleep(100); }
  }
  assert.ok(adminClient, 'Owned database unavailable');
  const admin = adminClient.db('admin'), status = await admin.command({ serverStatus: 1 }), options = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(Number(status.pid), mongod.pid);
  assert.equal(resolve(options.parsed.storage.dbPath).toLowerCase(), resolve(directory).toLowerCase());
  assert.equal(options.parsed.net.bindIp, '127.0.0.1');
  await admin.command({ replSetInitiate: { _id: 'req92-isolated', members: [{ _id: 0, host: '127.0.0.1:27099' }] } });
  let primary = false;
  for (let i = 0; i < 100; i++) { if ((await admin.command({ hello: 1 })).isWritablePrimary) { primary = true; break; } await sleep(100); }
  assert.ok(primary, 'Owned replica set did not elect a primary');
  const database = `req92_demo_wallet_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const origin = `http://127.0.0.1:${webPort}`;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(MONGO_URI|SESSION_SECRET|NODE_OPTIONS|NODE_ENV|PORT|HOST|CLIENT_ORIGINS|GWC_LOCAL_API_PORT)$|^(STRIPE_|REQ91_|REQ92_|PAYMOB_|VITE_|DOTENV_)/.test(key)));
  Object.assign(env, { NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(apiPort),
    MONGO_URI: `mongodb://127.0.0.1:27099/${database}?replicaSet=req92-isolated&directConnection=true`,
    SESSION_SECRET: randomBytes(48).toString('hex'), REQ91_LOCAL_PAY_NOW: 'enabled', REQ92_LOCAL_PAY_LATER: 'disabled',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: database, CLIENT_ORIGINS: origin,
    GWC_LOCAL_API_PORT: String(apiPort), DOTENV_CONFIG_PATH: join(directory, 'no-dotenv-file'), DOTENV_CONFIG_QUIET: 'true' });
  const config = req91LocalConfig(env); // Validate target before either application client exists.
  await mongoose.connect(env.MONGO_URI, { autoCreate: false, autoIndex: false });
  await verifyReq92DemoDatabase(mongoose.connection, config);
  assert.equal((await mongoose.connection.db.listCollections().toArray()).length, 0);
  // Writes begin only after PID, dbpath, bind address, replica and exact database verification.
  for (const model of Object.values(mongoose.models)) { await model.createCollection(); await model.createIndexes(); }
  const fixture = await seedReq92DemoFixture(database, { workflow: true });
  await mongoose.connection.db.collection('studentwallets').updateOne({ studentId: fixture.profile._id }, { $set: { balance: 2000 } });
  const makeRequest = amount => fixture.newRequest({ requestedByUserId: fixture.advisor._id, respondedByUserId: fixture.coordinator._id,
    respondedAt: new Date(), approvedTotalCost: amount, requestedCourses: [{ courseId: fixture.courseId, requestedHours: 1,
      courseCategory: 'NEW', costPerHour: amount, calculatedCost: amount }] });
  const browserRequest = await makeRequest(800), manualRequest = await makeRequest(800), insufficientRequest = await makeRequest(3000);
  await mongoose.connection.db.collection('req91_payment_scope').insertOne({ _id: database, fictional: true,
    studentIds: [String(fixture.profile._id), String(fixture.otherProfile._id)], academicTermIds: [String(fixture.term._id)] });
  const manifest = { fictional: true, database, replicaSet: 'req92-isolated', mongoPort: 27099, mongoPid: mongod.pid,
    apiPort, webPort, studentEmail: fixture.user.gucEmail, studentNumber: fixture.profile.studentNumber,
    browserRequestId: String(browserRequest._id), manualRequestId: String(manualRequest._id), insufficientRequestId: String(insufficientRequest._id),
    manualUrl: `${origin}/student/extra-hours/${manualRequest._id}/payment-choice` };
  const privateDirectory = join(root, '.req91-local'); await mkdir(privateDirectory, { recursive: true });
  const manifestPath = join(privateDirectory, `${database}.json`);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  start(['src/index.js'], { cwd: join(root, 'server'), env });
  await healthy(`http://127.0.0.1:${apiPort}/api/health`);
  const requireClient = createRequire(join(root, 'client/package.json'));
  const vite = join(dirname(requireClient.resolve('vite/package.json')), 'bin/vite.js');
  start([vite, '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], { cwd: join(root, 'client'), env });
  await healthy(`${origin}/api/health`);
  console.log(JSON.stringify({ isolatedWalletAppReady: true, manifest, manifestPath, credentialsSource: 'Existing synthetic fixture; password is not saved in the manifest.' }));
  if (process.argv.includes('--verify-browser')) {
    assert.ok(arg('--browser-path'), 'Use --browser-path=<installed Chromium executable>');
    const { verifyWalletLocalBrowser } = await import('./helpers/walletLocalBrowser.mjs');
    const result = await verifyWalletLocalBrowser({ executable: arg('--browser-path'), origin, email: fixture.user.gucEmail,
      password: fixture.password, requestId: String(browserRequest._id), expectedBalance: 1200 });
    const db = mongoose.connection.db;
    const paid = await db.collection('extrahoursrequests').findOne({ _id: browserRequest._id });
    const wallet = await db.collection('studentwallets').findOne({ studentId: fixture.profile._id });
    assert.equal(paid.settlementStatus, 'PAID'); assert.equal(paid.settlementOption, 'WALLET'); assert.equal(wallet.balance, 1200);
    assert.equal(await db.collection('extrahoursfinancialrecords').countDocuments({ extraHoursRequestId: browserRequest._id, status: 'SUCCEEDED' }), 1);
    assert.equal(await db.collection('extrahourspaymentevidences').countDocuments({ requestId: browserRequest._id, provider: 'INTERNAL_WALLET', amountPiasters: 80000 }), 1);
    assert.equal(await db.collection('extrahoursgatewayattempts').countDocuments({}), 0);
    console.log(JSON.stringify({ browserWalletVerification: 'PASS', ...result, finalWalletBalance: wallet.balance,
      successfulLedgerRecords: 1, paymentEvidenceRecords: 1, gatewayAttempts: 0, manualUrl: manifest.manualUrl }));
  }
  console.log('Isolated wallet app remains running. Type stop and Enter to stop only its owned services; data/logs are retained.');
  await new Promise(resolveStop => {
    process.once('SIGINT', resolveStop); process.once('SIGTERM', resolveStop);
    process.stdin.setEncoding('utf8'); process.stdin.on('data', text => { if (text.trim() === 'stop') resolveStop(); }); process.stdin.resume();
  });
  process.stdin.pause();
} catch (error) {
  console.error(JSON.stringify({ isolatedWalletAppFailed: true, type: error.name,
    reason: error.code || 'LOCAL_ISOLATION_OR_VERIFICATION_FAILED', message: error.name === 'AssertionError' ? error.message.slice(0, 180) : undefined }));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect(); await adminClient?.close();
  for (const child of children.reverse()) if (child.exitCode === null) {
    child.kill(); await Promise.race([new Promise(resolveChild => child.once('exit', resolveChild)), sleep(3000)]);
  }
  // No directory/database deletion and no modification of existing shared services.
}
