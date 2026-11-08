import test from 'node:test';
import assert from 'node:assert/strict';
import { req92DemoConfig, verifyReq92DemoDatabase } from '../src/demo/req92DemoConfig.js';

test('demo activation requires explicit fictional mode, isolated name and non-production runtime', () => {
  const good = { NODE_ENV: 'development', REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: 'req92_demo_classroom' };
  assert.equal(req92DemoConfig(good).database, good.REQ92_DEMO_DATABASE);
  for (const change of [{ NODE_ENV: 'production' }, { NODE_ENV: undefined }, { REQ92_DEMO_MODE: undefined },
    { REQ92_DEMO_DATABASE: 'acl' }, { REQ92_DEMO_DATABASE: 'req92_demo_a?host=atlas' }]) {
    assert.throws(() => req92DemoConfig({ ...good, ...change }));
  }
});
test('isolation rejects non-loopback connections before any database command', async () => {
  await assert.rejects(verifyReq92DemoDatabase({ host: 'shared.example', port: 27099, name: 'req92_demo_classroom' },
    { database: 'req92_demo_classroom', datasetId: 'req92_demo_classroom' }), /isolation/);
});
