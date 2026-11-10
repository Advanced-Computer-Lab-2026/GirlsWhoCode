import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { req92DemoConfig } from '../demo/req92DemoConfig.js';
import { createReq92DemoApp } from '../demo/req92DemoApp.js';

// Separate explicit entry point. Normal index.js remains unchanged/unmounted.
// Never load application .env or accept an Atlas/other database URI.
let server;
try {
  const config = req92DemoConfig();
  await mongoose.connect('mongodb://127.0.0.1:27099/?replicaSet=req92-isolated&directConnection=true', {
    dbName: config.database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000,
  });
  const app = await createReq92DemoApp({ sessionSecret: randomBytes(48).toString('hex') });
  server = app.listen(5012, '127.0.0.1', () => console.log('Fictional Requirement 92 demo ready on loopback port 5012. No production routes were activated.'));
  server.once('error', async () => { console.error('Demo listener unavailable.'); await mongoose.disconnect(); process.exitCode = 1; });
} catch {
  console.error('Demo activation refused. Verify isolated database, explicit fictional provisioning and required indexes.');
  await mongoose.disconnect(); process.exitCode = 1;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
});
