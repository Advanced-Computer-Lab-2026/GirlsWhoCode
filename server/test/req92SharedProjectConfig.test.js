import test from 'node:test';
import assert from 'node:assert/strict';
import { req92SharedProjectConfig } from '../src/services/req92SharedProjectRuntime.js';

const env = { REQ92_SHARED_IMPORTS: 'enabled', REQ92_SHARED_PROJECT: 'acl-fictional-project',
  REQ92_SHARED_APPROVAL_REFERENCE: 'ACL-REVIEW-1', REQ92_SHARED_EXPECTED_HOST: 'example.mongodb.net',
  REQ92_SHARED_EXPECTED_DATABASE: 'acl_project', REQ92_SHARED_SOURCES: '["ACL-APPROVED"]',
  MONGO_URI: 'mongodb+srv://example.mongodb.net/acl_project' };
test('shared project defaults off and imports, apply and posting are independent gates', () => {
  assert.equal(req92SharedProjectConfig({}), null);
  const config = req92SharedProjectConfig(env);
  assert.equal(config.imports, true); assert.equal(config.apply, false); assert.equal(config.payLater, false);
  assert.equal(req92SharedProjectConfig({ ...env, REQ92_SHARED_IMPORT_APPLY: 'enabled' }).apply, true);
  assert.equal(req92SharedProjectConfig({ ...env, REQ92_SHARED_PAY_LATER: 'enabled' }).payLater, true);
});
test('shared config refuses mismatched database, sources, local flags and unsafe TLS', () => {
  for (const change of [{ REQ92_SHARED_IMPORTS: 'true' }, { REQ92_SHARED_PROJECT: '' }, { REQ92_SHARED_APPROVAL_REFERENCE: '' },
    { REQ92_SHARED_EXPECTED_HOST: 'other.mongodb.net' }, { REQ92_SHARED_EXPECTED_DATABASE: 'other' },
    { REQ92_SHARED_SOURCES: '[]' }, { REQ92_SHARED_SOURCES: '["REQ92-DEMO"]' }, { REQ92_SHARED_SOURCES: '["A","A"]' },
    { REQ92_LOCAL_PAY_LATER: 'enabled' }, { REQ91_LOCAL_PAY_NOW: 'enabled' },
    { MONGO_URI: 'mongodb://127.0.0.1/acl_project' }, { MONGO_URI: env.MONGO_URI + '?tls=false' },
    { MONGO_URI: env.MONGO_URI + '?tlsAllowInvalidCertificates=true' }]) assert.throws(() => req92SharedProjectConfig({ ...env, ...change }));
});
