import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import express from 'express';
import session from 'express-session';
import authRoutes from '../src/routes/auth.routes.js';
import { User } from '../src/models/User.js';
import { req91LocalConfig } from '../src/services/req91PaymentRuntime.js';
import { verifyReq92DemoDatabase } from '../src/demo/req92DemoConfig.js';
import { seedReq92DemoFixture } from './fixtures/req92DemoFixture.js';

test('Req91 normal authentication with real fictional account hashes and isolated MongoDB', {
  skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes',
}, async t => {
  const database = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const env = { NODE_ENV: 'test', REQ91_MOCK_WEBSITE: 'enabled', REQ91_LOCAL_PAY_NOW: 'enabled',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: database,
    MONGO_URI: `mongodb://127.0.0.1:27099/${database}?replicaSet=req92-isolated&directConnection=true` };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  const config = req91LocalConfig();
  let server;
  try {
    await mongoose.connect(env.MONGO_URI, { autoIndex: false, autoCreate: false });
    await verifyReq92DemoDatabase(mongoose.connection, config);
    const password = 'FICTIONAL-ONLY-auth-regression-91!';
    const identities = Object.fromEntries(['advisor', 'coordinator', 'student'].map(role =>
      [`req92-demo-${role}`, { email: `req91.${role}@test.local`, password }]));
    const fixture = await seedReq92DemoFixture(database, { workflow: true, identities });
    const app = express(); app.use(express.json());
    app.use(session({ secret: 'FICTIONAL-ONLY-session-regression-91', resave: false, saveUninitialized: false }));
    app.use('/api/auth', authRoutes);
    server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const login = (email, supplied = password) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: supplied }) });
    await t.test('all three exact identities log in normally with correct passwords', async () => {
      for (const [role, expected] of [['advisor', 'ADVISOR'], ['coordinator', 'COORDINATOR'], ['student', 'ADVISING_STUDENT']]) {
        const response = await login(`req91.${role}@test.local`); assert.equal(response.status, 200);
        assert.equal((await response.json()).data.role, expected);
      }
    });
    await t.test('wrong password and inactive account are rejected', async () => {
      assert.equal((await login(fixture.user.gucEmail, 'wrong-fictional-password')).status, 401);
      await User.updateOne({ _id: fixture.user._id }, { $set: { accountStatus: 'INACTIVE' } });
      assert.equal((await login(fixture.user.gucEmail)).status, 403);
      await User.updateOne({ _id: fixture.user._id }, { $set: { accountStatus: 'ACTIVE' } });
    });
    for (const [description, change] of [['production', { NODE_ENV: 'production' }], ['mock disabled', { REQ91_MOCK_WEBSITE: '' }],
      ['shared URI configuration (never connected)', { MONGO_URI: 'mongodb+srv://forbidden.invalid/shared' }]]) {
      await t.test(`fictional login/model validation denied with ${description}`, async () => {
        Object.assign(process.env, change);
        try {
          for (const [role, email] of [['STUDENT', fixture.user.gucEmail], ['ADVISOR', fixture.advisor.gucEmail], ['COORDINATOR', fixture.coordinator.gucEmail]]) {
            const response = await login(email); assert.equal(response.status, 401);
            assert.equal((await response.json()).error.code, 'INVALID_DOMAIN');
            const account = new User({ fullName: 'Fictional validation', gucEmail: email, passwordHash: 'FICTIONAL', role,
              accountStatus: 'ACTIVE', ...(role === 'ADVISOR' ? { advisorMembership: { isActive: true } } : {}) });
            await assert.rejects(account.validate());
          }
        } finally { Object.assign(process.env, env); }
      });
    }
    await t.test('ordinary GUC-domain login still works without mock mode', async () => {
      process.env.REQ91_MOCK_WEBSITE = '';
      const response = await login(fixture.other.gucEmail, fixture.password);
      assert.equal(response.status, 200); Object.assign(process.env, env);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState === 1 && mongoose.connection.host === '127.0.0.1'
        && mongoose.connection.port === 27099 && mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
