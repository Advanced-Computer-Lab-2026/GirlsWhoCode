import mongoose from 'mongoose';
import { StudentInstallment } from '../models/StudentInstallment.js';
import { InstallmentDeferredCharge } from '../models/InstallmentDeferredCharge.js';
import { InstallmentImportAudit } from '../models/InstallmentImportAudit.js';
import { ExtraHoursFinancialRecord } from '../models/ExtraHoursFinancialRecord.js';
import { createInstallmentImportService } from './installmentImportService.js';
import { createInstallmentBillingService } from './installmentBillingService.js';
import { createExtraHoursDeferralEligibilityService } from './extraHoursDeferralEligibilityService.js';
import { createExtraHoursDeferralService } from './extraHoursDeferralService.js';

const fail = message => { throw new Error(message); };
export function req92SharedProjectConfig(env = process.env) {
  const flag = key => {
    if (!env[key] || env[key] === 'disabled') return false;
    if (env[key] !== 'enabled') fail(`${key} must be enabled or disabled.`);
    return true;
  };
  const imports = flag('REQ92_SHARED_IMPORTS'), payLater = flag('REQ92_SHARED_PAY_LATER');
  if (!imports && !payLater) return null;
  if (env.REQ92_LOCAL_PAY_LATER === 'enabled' || env.REQ91_LOCAL_PAY_NOW === 'enabled') fail('Shared and isolated payment modes cannot be combined.');
  if (env.REQ92_SHARED_PROJECT !== 'acl-fictional-project' || !/^[A-Za-z0-9_.:-]{1,200}$/.test(env.REQ92_SHARED_APPROVAL_REFERENCE || '')) fail('Explicit fictional-project approval reference required.');
  let uri, sources;
  try { uri = new URL(env.MONGO_URI); sources = JSON.parse(env.REQ92_SHARED_SOURCES); } catch { fail('Explicit shared database identity and source allowlist required.'); }
  if (uri.protocol !== 'mongodb+srv:' || !env.REQ92_SHARED_EXPECTED_HOST?.endsWith('.mongodb.net')
    || uri.hostname !== env.REQ92_SHARED_EXPECTED_HOST || !/^[A-Za-z0-9_-]{1,100}$/.test(env.REQ92_SHARED_EXPECTED_DATABASE || '')
    || uri.pathname !== `/${env.REQ92_SHARED_EXPECTED_DATABASE}` || uri.hash
    || uri.searchParams.has('replicaSet') || uri.searchParams.has('directConnection')
    || uri.searchParams.get('tls') === 'false' || uri.searchParams.get('ssl') === 'false'
    || [...uri.searchParams.keys()].some(key => /invalid|insecure/i.test(key))) fail('Shared database identity or TLS configuration refused.');
  if (!Array.isArray(sources) || !sources.length || sources.length > 20 || new Set(sources).size !== sources.length
    || sources.some(source => typeof source !== 'string' || !/^[\x21-\x7e]{1,100}$/.test(source) || source === 'REQ92-DEMO')) fail('Explicit approved non-demo sources required.');
  return Object.freeze({ imports, payLater, apply: imports && flag('REQ92_SHARED_IMPORT_APPLY'),
    host: uri.hostname, database: env.REQ92_SHARED_EXPECTED_DATABASE, sources: Object.freeze(sources), approvalReference: env.REQ92_SHARED_APPROVAL_REFERENCE });
}

export async function activateReq92SharedProject(config, connection = mongoose.connection) {
  const options = connection.getClient().options;
  const host = options.srvHost || options.hosts?.[0]?.host;
  if (connection !== mongoose.connection || connection.name !== config.database || host !== config.host) fail('Shared project connection identity mismatch.');
  for (const [model, keys] of [[StudentInstallment, [{ studentId: 1, reference: 1 }, { sourceSystem: 1, sourceReference: 1 }]],
    [InstallmentImportAudit, [{ importKey: 1 }]],
    ...(config.payLater ? [[InstallmentDeferredCharge, [{ postingKey: 1 }, { extraHoursRequestId: 1 }]]] : [])]) {
    const indexes = await model.collection.listIndexes().toArray();
    if (keys.some(key => !indexes.some(index => index.unique && !index.sparse && !index.partialFilterExpression
      && JSON.stringify(index.key) === JSON.stringify(key)))) fail('Shared project required unique indexes are missing.');
  }
  if (config.payLater) {
    const indexes = await ExtraHoursFinancialRecord.collection.listIndexes().toArray();
    if (!indexes.some(index => index.unique && !index.sparse
      && JSON.stringify(index.key) === JSON.stringify({ reversesRecordId: 1 })
      && index.partialFilterExpression?.status === 'SUCCEEDED'
      && index.partialFilterExpression?.reversesRecordId?.$type === 'objectId'
      && JSON.stringify([...(index.partialFilterExpression?.recordType?.$in || [])].sort())
        === JSON.stringify(['DEFERRED_CHARGE_CANCELLATION', 'REFUND'])
      && Object.keys(index.partialFilterExpression).length === 3)) fail('Shared project successful reversal uniqueness index is required.');
  }
  // A committed read-only snapshot transaction probes actual transaction support.
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => { await InstallmentImportAudit.findOne().session(session).lean(); },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
  } finally { await session.endSession(); }
  const rawBilling = createInstallmentBillingService({ approvedSourceSystems: config.sources });
  // Only installments linked to a committed controlled import can be posted.
  const billing = { ...rawBilling, async nextInstallment(args) {
    const row = await rawBilling.nextInstallment(args);
    if (!row) return null;
    const stored = await StudentInstallment.findOne({ studentId: args.studentId, reference: row.reference }).session(args.session || null).lean();
    const audit = await InstallmentImportAudit.exists({ sourceSystem: { $in: config.sources }, installmentIds: stored._id }).session(args.session || null);
    return audit ? row : null;
  } };
  if (config.payLater) {
    const eligible = await StudentInstallment.find({ sourceSystem: { $in: config.sources }, demo: { $exists: false }, status: 'OPEN',
      acceptsExtraHours: true, currency: 'EGP', dueAt: { $gte: new Date() } }).select('_id').lean();
    if (!eligible.length || !await InstallmentImportAudit.exists({ sourceSystem: { $in: config.sources }, installmentIds: { $in: eligible.map(row => row._id) } })) fail('A controlled imported eligible installment is required before shared Pay Later activation.');
  }
  const read = createExtraHoursDeferralEligibilityService({ billing });
  const execution = createExtraHoursDeferralService({ billing });
  const importer = createInstallmentImportService({ approvedSources: config.sources });
  return {
    async import(args) {
      if (!config.imports || (args.dryRun === false && !config.apply)) throw Object.assign(new Error('Shared installment import is disabled for this operation.'), { status: 503, code: 'IMPORT_DISABLED' });
      return importer.run(args);
    },
    async get(args) {
      const data = await read.get(args);
      const remaining = data.blockingReasons.filter(reason => reason.code !== 'DEFERRAL_EXECUTION_NOT_ENABLED');
      const ready = config.payLater && data.status === 'BLOCKED' && data.installmentAvailable && remaining.length === 0;
      return { ...data, confirmationEnabled: config.payLater, readyForConfirmation: ready,
        ...(ready ? { status: 'READY', blockingReasons: [] } : {}) };
    },
    async confirm(args) {
      if (!config.payLater) throw Object.assign(new Error('Shared Pay Later is disabled.'), { status: 503, code: 'DEFERRAL_DISABLED' });
      return execution.confirm(args);
    },
  };
}
