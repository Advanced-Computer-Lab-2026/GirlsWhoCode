import test from 'node:test';
import assert from 'node:assert/strict';
import { req91SharedWalletConfig } from '../src/services/req91SharedWalletRuntime.js';
const env = { REQ91_SHARED_WALLET: 'enabled', REQ91_SHARED_PROJECT: 'acl-fictional-project',
  REQ91_SHARED_WALLET_DATA: 'fictional-project-wallets', REQ91_SHARED_APPROVAL_REFERENCE: 'ACL-WALLET-REVIEW',
  REQ91_SHARED_EXPECTED_HOST: 'example.mongodb.net', REQ91_SHARED_EXPECTED_DATABASE: 'acl_project',
  MONGO_URI: 'mongodb+srv://example.mongodb.net/acl_project' };
test('shared wallet defaults disabled and requires separate dataset approval and exact target', () => {
  assert.equal(req91SharedWalletConfig({}), null);
  assert.equal(req91SharedWalletConfig({ REQ91_SHARED_WALLET: 'disabled' }), null);
  assert.equal(req91SharedWalletConfig(env).database, 'acl_project');
  for (const change of [{ REQ91_SHARED_WALLET: 'true' }, { REQ91_SHARED_PROJECT: '' }, { REQ91_SHARED_WALLET_DATA: '' },
    { REQ91_SHARED_APPROVAL_REFERENCE: '' }, { REQ91_SHARED_EXPECTED_HOST: 'other.mongodb.net' },
    { REQ91_SHARED_EXPECTED_DATABASE: 'other' }, { REQ91_LOCAL_PAY_NOW: 'enabled' }, { REQ92_LOCAL_PAY_LATER: 'enabled' },
    { MONGO_URI: 'mongodb://127.0.0.1/acl_project' }, { MONGO_URI: env.MONGO_URI + '?tls=false' },
    { MONGO_URI: env.MONGO_URI + '?tlsAllowInvalidCertificates=true' }]) assert.throws(() => req91SharedWalletConfig({ ...env, ...change }));
});
