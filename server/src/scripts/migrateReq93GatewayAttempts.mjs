// Explicit, non-destructive gateway-attempt index migration for fictional final_eval.
// Run without --apply to inspect. Requires a verified backup before --apply.
import mongoose from 'mongoose';
import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';

const apply = process.argv.includes('--apply');
if (process.argv.some(arg => arg.startsWith('--') && arg !== '--apply')) throw new Error('Unexpected argument');
const conn = await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
try {
  if (conn.connection.name !== 'final_eval' || process.env.REQ91_STRIPE_MODE !== 'test') throw new Error('Only the final_eval Stripe sandbox may be migrated');
  const c = ExtraHoursGatewayAttempt.collection;
  const statuses = ['CREATING', 'PENDING', 'UNKNOWN'];
  const duplicates = await c.aggregate([
    { $match: { status: { $in: statuses } } },
    { $group: { _id: '$requestId', count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 },
  ]).toArray();
  if (duplicates.length) throw new Error('Multiple unresolved attempts for a request: manual reconciliation required');
  const indexes = await c.listIndexes().toArray();
  const old = indexes.find(i => i.name === 'requestId_1');
  if (old && (!old.unique || JSON.stringify(old.key) !== JSON.stringify({ requestId: 1 }) || old.partialFilterExpression)) throw new Error('Unexpected legacy request index');
  const active = indexes.find(i => i.name === 'requestId_1_active');
  if (active && (!active.unique || JSON.stringify(active.key) !== JSON.stringify({ requestId: 1 })
    || JSON.stringify(active.partialFilterExpression) !== JSON.stringify({ status: { $in: statuses } }))) throw new Error('Unexpected active attempt index');
  if (!indexes.some(i => i.unique && i.key?.providerOrderId === 1
    && JSON.stringify(i.partialFilterExpression) === JSON.stringify({ providerOrderId: { $type: 'string' } }))) throw new Error('Unique Stripe Session index missing');
  console.log(JSON.stringify({ database: conn.connection.name, attempts: await c.countDocuments(),
    oldUniqueRequestIndex: !!old, activeUniqueIndex: !!active, duplicates: duplicates.length, apply }, null, 2));
  if (apply) {
    if (!active) await c.createIndex({ requestId: 1 }, { name: 'requestId_1_active', unique: true,
      partialFilterExpression: { status: { $in: statuses } } });
    if (old) await c.dropIndex('requestId_1');
    console.log('Migration complete; original gateway attempt documents preserved.');
  }
} finally { await mongoose.disconnect(); }
