import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { req92DemoConfig } from '../demo/req92DemoConfig.js';
import { provisionReq92Demo } from '../demo/provisionReq92Demo.js';

// No dotenv, Atlas URI, startup hook, account creation or automatic schedules.
try {
  const config = req92DemoConfig();
  if (!process.argv[2]) throw new Error('Supply an explicit fictional installment manifest JSON path.');
  const manifest = JSON.parse(await readFile(process.argv[2], 'utf8'));
  await mongoose.connect('mongodb://127.0.0.1:27099/?replicaSet=req92-isolated&directConnection=true', {
    dbName: config.database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 3000,
  });
  console.log(await provisionReq92Demo({ connection: mongoose.connection, config, manifest }));
} catch {
  console.error('Demo provisioning refused or failed. Check explicit mode, isolated replica set and manifest; existing records were not overwritten.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
