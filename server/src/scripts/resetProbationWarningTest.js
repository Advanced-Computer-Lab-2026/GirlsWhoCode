import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { connectToDatabase } from '../config/db.js';
import { ProbationWarning } from '../models/ProbationWarning.js';
import { probationWarningConfig, evaluationWarningFilter } from '../services/probationWarningRuntimePolicy.js';

try {
  const config = probationWarningConfig();
  if (config.mode !== 'dual' || !process.argv.includes('--confirm')) throw new Error('Requires dual evaluation mode and --confirm');
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  await connectToDatabase();
  if (mongoose.connection.name !== config.database) throw new Error('Evaluation database mismatch');
  const result = await ProbationWarning.deleteMany(evaluationWarningFilter);
  console.info('[probation-warning] Evaluation records reset:', result.deletedCount);
  console.info('[probation-warning] Live and in-flight records preserved');
} catch (error) {
  console.error('[probation-warning] Reset failed:', error.code || error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
