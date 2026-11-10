import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
test('91 explicit fixture CLI starts with zero requests and refuses existing data', { skip: process.env.REQ92_RUN_DISPOSABLE_TESTS !== 'yes' }, async () => {
  const dbName = `req92_demo_${randomUUID().replaceAll('-', '')}`;
  const uri = `mongodb://127.0.0.1:27099/${dbName}?replicaSet=req92-isolated&directConnection=true`;
  const client = new mongoose.mongo.MongoClient(uri); await client.connect();
  const env = { ...process.env, NODE_ENV: 'test', REQ91_LOCAL_PAY_NOW: 'enabled', REQ92_LOCAL_PAY_LATER: 'disabled',
    REQ92_DEMO_MODE: 'fictional-only', REQ92_DEMO_DATABASE: dbName, MONGO_URI: uri };
  delete env.NODE_OPTIONS;
  const script = fileURLToPath(new URL('../src/scripts/prepareReq91LocalFixtures.mjs', import.meta.url));
  try {
    const result = await promisify(execFile)(process.execPath, [script], { env, windowsHide: true });
    const output = JSON.parse(result.stdout); assert.equal(output.requestsCreated, 0);
    const db = client.db(dbName); assert.equal(await db.collection('extrahoursrequests').countDocuments(), 0);
    const users = await db.collection('users').countDocuments(); assert.equal(users, 5);
    await assert.rejects(promisify(execFile)(process.execPath, [script], { env, windowsHide: true }));
    assert.equal(await db.collection('users').countDocuments(), users);
  } finally { await client.db(dbName).dropDatabase(); await client.close(); }
});
