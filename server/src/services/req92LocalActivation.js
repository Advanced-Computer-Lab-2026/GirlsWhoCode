import mongoose from 'mongoose';
import { req92DemoConfig, verifyReq92DemoDatabase } from '../demo/req92DemoConfig.js';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { createInstallmentBillingService } from './installmentBillingService.js';
import { createExtraHoursDeferralEligibilityService } from './extraHoursDeferralEligibilityService.js';
import { createExtraHoursDeferralService } from './extraHoursDeferralService.js';

const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

// Called before either Mongoose or the session store can connect. No URI is
// included in errors. No fallback to application .env/Atlas is permitted when on.
export function req92LocalConfig(env = process.env) {
  if (!env.REQ92_LOCAL_PAY_LATER || env.REQ92_LOCAL_PAY_LATER === 'disabled') return null;
  if (env.REQ92_LOCAL_PAY_LATER !== 'enabled') throw new Error('REQ92_LOCAL_PAY_LATER must be enabled or disabled.');
  const config = req92DemoConfig(env);
  let uri;
  try { uri = new URL(env.MONGO_URI); } catch { throw new Error('An explicit isolated local database configuration is required.'); }
  if (uri.protocol !== 'mongodb:' || uri.hostname !== '127.0.0.1' || uri.port !== '27099'
      || uri.username || uri.password || uri.pathname !== `/${config.database}`
      || uri.searchParams.get('replicaSet') !== 'req92-isolated' || uri.searchParams.get('directConnection') !== 'true'
      || uri.searchParams.size !== 2
      || [...uri.searchParams.keys()].some(key => !['replicaSet', 'directConnection'].includes(key)) || uri.hash) {
    throw new Error('Requirement 92 activation requires the explicit isolated loopback database; remote/shared targets are refused.');
  }
  return config;
}

export async function activateReq92Local(config, connection = mongoose.connection) {
  await verifyReq92DemoDatabase(connection, config);
  const settings = connection.db.collection('req92_demo_settings');
  const marker = await settings.findOne({ _id: 'fictional-only', datasetId: config.datasetId, fictional: true });
  if (!marker?.studentIds?.length || !marker.academicTermIds?.length
      || !await StudentInstallment.exists({ sourceSystem: 'REQ92-DEMO', 'demo.datasetId': config.datasetId,
        studentId: { $in: marker.studentIds }, academicTermId: { $in: marker.academicTermIds },
        status: 'OPEN', currency: 'EGP', acceptsExtraHours: true, dueAt: { $gte: new Date() } })) {
    throw new Error('Requirement 92 requires explicit valid fictional installment provisioning before activation.');
  }
  for (const [model, keys] of [[StudentInstallment, [{ studentId: 1, reference: 1 }, { sourceSystem: 1, sourceReference: 1 }]],
    [InstallmentDeferredCharge, [{ postingKey: 1 }, { extraHoursRequestId: 1 }]]]) {
    const indexes = await model.collection.listIndexes().toArray();
    if (keys.some(key => !indexes.some(index => index.unique && !index.partialFilterExpression && !index.sparse
        && JSON.stringify(index.key) === JSON.stringify(key)))) throw new Error('Requirement 92 required unique indexes are missing or incomplete.');
  }
  // A real snapshot transaction, not merely a replica-set name check. This probe
  // reads/commits only the fictional marker; it creates no financial obligation.
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      if (!await settings.findOne({ _id: 'fictional-only', datasetId: config.datasetId, fictional: true }, { session })) throw new Error('Provisioning marker changed.');
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
  } finally { await session.endSession(); }
  const billing = createInstallmentBillingService({ demoDatasetId: config.datasetId });
  const read = createExtraHoursDeferralEligibilityService({ billing });
  const execution = createExtraHoursDeferralService({ billing });
  async function check({ requestId, studentId }) {
    const current = await settings.findOne({ _id: 'fictional-only', datasetId: config.datasetId, fictional: true });
    if (!current?.studentIds?.includes(studentId)) fail(403, 'FICTIONAL_STUDENT_REQUIRED', 'This local feature requires an explicitly provisioned fictional student.');
    const request = await ExtraHoursRequest.findOne({ _id: requestId, studentId }).select('academicTermId').lean();
    if (!request || !current.academicTermIds.includes(String(request.academicTermId))) fail(404, 'REQUEST_NOT_FOUND', 'Extra-hours request unavailable.');
  }
  return {
    async get(args) {
      await check(args);
      const data = await read.get(args);
      return data.status === 'BLOCKED' && data.installmentAvailable
        ? { ...data, status: 'READY', confirmationEnabled: true, readyForConfirmation: true, blockingReasons: [] }
        : { ...data, confirmationEnabled: true };
    },
    async confirm(args) {
      await check({ requestId: args.requestId, studentId: args.actor.studentId });
      return execution.confirm(args);
    },
  };
}

// Router authorization/CSRF/strict schemas still execute before this service.
export function req92Disabled() {
  fail(503, 'DEFERRAL_DISABLED', 'Pay Later confirmation is disabled. An explicitly activated isolated local environment is required.');
}
