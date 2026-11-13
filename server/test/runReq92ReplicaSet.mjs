import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import mongoose from 'mongoose';

// Own-process loopback runner. No dotenv, application URI, download, installer,
// cloud resource, shared server reuse or production route activation.
const binary = process.env.REQ92_MONGOD_PATH || 'mongod';
const available = spawnSync(binary, ['--version'], { stdio: 'ignore', windowsHide: true, timeout: 10000 });
if (available.error || available.status !== 0) {
  process.stderr.write('MongoDB server binary unavailable. Set REQ92_MONGOD_PATH to an approved portable mongod executable, then rerun this command. Nothing was started or installed.\n');
  process.exit(2);
}
// Stripe-only tests use an independent port so an open demo remains untouched.
const testPort = process.argv.includes('--stripe-only') ? await new Promise((resolve, reject) => {
  const probe = net.createServer(); probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); });
}) : 27099;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child, client;
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.once(signal, () => { if (child?.pid && child.exitCode === null) child.kill(); process.exit(code); });
}
try {
  // Refuse to reuse any listener, even a purported test server.
  await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(testPort, '127.0.0.1', () => probe.close(resolve));
  });
  const dataPath = await mkdtemp(join(tmpdir(), 'gwc-req92-'));
  process.stdout.write(`Disposable test log directory: ${dataPath}\n`);
  child = spawn(binary, ['--replSet', 'req92-isolated', '--bind_ip', '127.0.0.1', '--port', String(testPort),
    '--dbpath', dataPath, '--logpath', join(dataPath, 'mongod.log')], { stdio: 'ignore', windowsHide: true });
  let startupError = false;
  child.once('error', () => { startupError = true; });
  for (let i = 0; i < 40; i++) {
    if (startupError || child.exitCode !== null) throw new Error('STARTUP_FAILED');
    const candidate = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${testPort}/?directConnection=true`, { serverSelectionTimeoutMS: 500 });
    try { await candidate.connect(); client = candidate; break; }
    catch { await candidate.close(); await sleep(250); }
  }
  if (!client) throw new Error('STARTUP_TIMEOUT');
  const admin = client.db('admin');
  const status = await admin.command({ serverStatus: 1 });
  const options = await admin.command({ getCmdLineOpts: 1 });
  const normalize = path => resolve(path).toLowerCase();
  if (Number(status.pid) !== child.pid || normalize(options.parsed?.storage?.dbPath || '') !== normalize(dataPath)) {
    throw new Error('SERVER_OWNERSHIP_MISMATCH');
  }
  // Initialization is a write, so verify process identity and owned dbpath first.
  await admin.command({ replSetInitiate: { _id: 'req92-isolated', members: [{ _id: 0, host: `127.0.0.1:${testPort}` }] } });
  let primary = false;
  for (let i = 0; i < 80; i++) {
    const hello = await admin.command({ hello: 1 });
    if (hello.setName === 'req92-isolated' && hello.isWritablePrimary) { primary = true; break; }
    await sleep(250);
  }
  if (!primary) throw new Error('PRIMARY_TIMEOUT');
  await client.close(); client = null;
  if (process.argv.includes('--serve-local')) {
    process.stdout.write('Owned local replica set ready on loopback port 27099. Leave this terminal open while running normal app setup/backend/frontend. Type stop then Enter, or Ctrl+C, to stop only this MongoDB child. Temporary storage is retained.\n');
    process.stdin.setEncoding('utf8');
    await new Promise(resolve => {
      process.stdin.on('data', text => { if (text.trim() === 'stop') resolve(); });
      process.stdin.once('end', resolve);
      process.stdin.resume();
    });
    process.stdin.pause();
  } else {
  const env = { ...process.env, REQ92_RUN_DISPOSABLE_TESTS: 'yes', NODE_ENV: 'test', REQ91_STRIPE_TEST_PORT: String(testPort) };
  delete env.NODE_OPTIONS; // Do not inherit preload hooks that could load .env.
  delete env.CLIENT_ORIGINS; // Test app uses its own loopback origin, not production configuration.
  process.stdout.write('Owned disposable replica set ready. Running real transaction tests with synthetic data.\n');
  const result = await new Promise(resolve => {
    const args = ['--test', fileURLToPath(new URL('./stripeReplicaSet.integration.test.js', import.meta.url)), fileURLToPath(new URL('./installmentBillingReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req92DemoReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req92NormalAppReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req91FullWorkflowReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req91LocalSetupReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req91MockAuthReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./req92FullWorkflowReplicaSet.integration.test.js', import.meta.url)),
      fileURLToPath(new URL('./installmentImportReplicaSet.integration.test.js', import.meta.url))];
    const tests = spawn(process.execPath, process.argv.includes('--stripe-only') ? args.slice(0, 2)
      : process.argv.includes('--req92-shared-only') ? ['--test', args.at(-1)] : args,
      { cwd: fileURLToPath(new URL('../../', import.meta.url)), env, stdio: 'inherit', windowsHide: true });
    tests.once('error', () => resolve(1)); tests.once('exit', code => resolve(code ?? 1));
  });
  process.exitCode = result;
  }
} catch {
  process.stderr.write('Disposable replica-set validation could not complete. No shared database was used; financial submission must remain disabled. Check local tool/port availability and the dedicated mongod log.\n');
  process.exitCode = 1;
} finally {
  await client?.close();
  if (child && child.exitCode === null) {
    child.kill(); // Stop only the child created by this runner.
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(5000)]);
  }
  // Retain the newly created temporary directory/log for inspection; never
  // recursively delete any existing directory or user data.
}
