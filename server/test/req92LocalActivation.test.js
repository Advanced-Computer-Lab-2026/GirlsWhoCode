import test from 'node:test';
import assert from 'node:assert/strict';
import { req92LocalConfig, req92Disabled } from '../src/services/req92LocalActivation.js';

const local = { NODE_ENV: 'development', REQ92_LOCAL_PAY_LATER: 'enabled', REQ92_DEMO_MODE: 'fictional-only',
  REQ92_DEMO_DATABASE: 'req92_demo_classroom',
  MONGO_URI: 'mongodb://127.0.0.1:27099/req92_demo_classroom?replicaSet=req92-isolated&directConnection=true' };
test('normal application Pay Later defaults disabled and refuses unsafe activation before connection', () => {
  assert.equal(req92LocalConfig({}), null);
  assert.equal(req92LocalConfig({ REQ92_LOCAL_PAY_LATER: 'disabled' }), null);
  assert.equal(req92LocalConfig(local).database, local.REQ92_DEMO_DATABASE);
  for (const change of [{ NODE_ENV: 'production' }, { MONGO_URI: undefined }, { MONGO_URI: 'mongodb://203.0.113.1/shared' },
    { MONGO_URI: local.MONGO_URI.replace('27099', '27017') }, { MONGO_URI: local.MONGO_URI.replace('/req92_demo_classroom?', '/other?') },
    { REQ92_DEMO_MODE: undefined }, { REQ92_LOCAL_PAY_LATER: 'true' }]) assert.throws(() => req92LocalConfig({ ...local, ...change }));
  assert.throws(req92Disabled, { status: 503, code: 'DEFERRAL_DISABLED' });
});
