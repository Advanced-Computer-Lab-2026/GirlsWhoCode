import test from 'node:test';
import assert from 'node:assert/strict';
import { req91MockIdentity } from '../src/services/req91MockIdentityPolicy.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const env = { NODE_ENV: 'test', REQ91_MOCK_WEBSITE: 'enabled', REQ91_LOCAL_PAY_NOW: 'enabled', REQ92_DEMO_MODE: 'fictional-only',
  REQ92_DEMO_DATABASE: 'req92_demo_identity', MONGO_URI: 'mongodb://127.0.0.1:27099/req92_demo_identity?replicaSet=req92-isolated&directConnection=true' };
const local = { readyState: 1, host: '127.0.0.1', port: 27099, name: env.REQ92_DEMO_DATABASE };
test('only exact role-matched fictional identities are allowed in explicit isolated mock mode', () => {
  for (const [role, email] of [['ADVISOR', 'req91.advisor@test.local'], ['COORDINATOR', 'req91.coordinator@test.local'], ['STUDENT', 'req91.student@test.local']]) {
    assert.equal(req91MockIdentity(email, role, env, local), true);
    assert.equal(req91MockIdentity(email, 'ADMINISTRATOR', env, local), false);
  }
  assert.equal(req91MockIdentity('someone@test.local', 'STUDENT', env, local), false);
});
test('fictional identities are rejected in production, ordinary mode and every non-isolated target', () => {
  for (const change of [{ NODE_ENV: 'production' }, { NODE_ENV: 'development' }, { REQ91_MOCK_WEBSITE: '' },
    { REQ91_LOCAL_PAY_NOW: 'disabled' }, { REQ92_DEMO_MODE: '' }, { REQ92_DEMO_DATABASE: 'shared' },
    { MONGO_URI: 'mongodb+srv://forbidden.invalid/shared' }, { MONGO_URI: 'mongodb://127.0.0.1:27017/shared' },
    { MONGO_URI: env.MONGO_URI + '&other=1' }]) assert.equal(req91MockIdentity('req91.student@test.local', 'STUDENT', { ...env, ...change }, local), false);
  assert.equal(req91MockIdentity('req91.student@test.local', 'STUDENT', {}), false);
});
test('local-looking configuration cannot authorize fictional logins on a different live connection', () => {
  for (const change of [{ readyState: 0 }, { readyState: 2 }, { host: 'shared.mongodb.net' }, { host: 'localhost' },
    { port: 27017 }, { name: 'shared' }]) assert.equal(req91MockIdentity('req91.student@test.local', 'STUDENT', env, { ...local, ...change }), false);
  assert.equal(req91MockIdentity('req91.student@test.local', 'STUDENT', env), false);
});
test('mock server refuses production and remote targets before constructing the normal app', async () => {
  const script = fileURLToPath(new URL('./helpers/req91TestServer.mjs', import.meta.url));
  for (const change of [{ NODE_ENV: 'production' }, { MONGO_URI: 'mongodb+srv://forbidden.invalid/shared' }, { REQ92_RUN_DISPOSABLE_TESTS: 'no' }]) {
    await assert.rejects(promisify(execFile)(process.execPath, [script], { windowsHide: true,
      env: { ...process.env, ...env, REQ92_RUN_DISPOSABLE_TESTS: 'yes', ...change } }), error => {
      assert.doesNotMatch(error.stdout, /Connected to MongoDB|API running/);
      assert.doesNotMatch(error.stderr, /forbidden\.invalid/); return error.code === 1;
    });
  }
});
test('manual mock launcher refuses production before reading local credentials or connecting', async () => {
  const script = fileURLToPath(new URL('./req91MockWebsite.mjs', import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath, [script, 'backend'], {
    windowsHide: true, env: { ...process.env, NODE_ENV: 'production', MONGO_URI: 'mongodb+srv://forbidden.invalid/shared' },
  }), error => {
    assert.match(error.stderr, /unavailable in production/);
    assert.doesNotMatch(error.stdout, /Connected to MongoDB|API running/);
    assert.doesNotMatch(error.stderr, /forbidden\.invalid/); return error.code === 1;
  });
});
