import mongoose from 'mongoose';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';

// Place this file and its JSON alongside each other in server/evaluation/.
const records = JSON.parse(await readFile(new URL('./staff-notifications.json', import.meta.url), 'utf8'));
const apply = process.argv.includes('--apply');
const uri = process.env.MONGO_URI;
if (!uri) throw new Error('MONGO_URI is required. Run from server with --env-file=.env.');
try {
  await mongoose.connect(uri);
  const dbName = mongoose.connection.name;
  console.log(`Database: ${dbName}; mode: ${apply ? 'APPLY' : 'PREVIEW'}`);
  if (apply && process.env.STAFF_NOTIFICATION_DB_CONFIRM !== dbName) {
    throw new Error('Set STAFF_NOTIFICATION_DB_CONFIRM to the exact database name printed by preview.');
  }
  const docs = [];
  // Complete preflight before any writes. Recipients resolve by email, never hardcoded user IDs.
  for (const row of records) {
    const user = await User.findOne({ normalizedEmail: row.email.toLowerCase() }).lean();
    if (!user || user.role !== row.role) throw new Error(`Missing account or unexpected role: ${row.email}. No seed writes performed.`);
    const { email, role, ...fields } = row;
    const _id = createHash('sha256').update(fields.dedupeKey).digest('hex').slice(0, 24);
    const doc = new Notification({ _id, ...fields, recipientUserId: user._id });
    await doc.validate();
    const existing = await Notification.findById(_id).lean();
    if (existing && (existing.dedupeKey !== fields.dedupeKey || String(existing.recipientUserId) !== String(user._id))) {
      throw new Error(`Conflicting record: ${email}. No seed writes performed.`);
    }
    docs.push(doc.toObject());
  }
  let added = 0;
  if (apply) {
    for (const doc of docs) {
      // Insert-only: reruns preserve read state and timestamps. Stable IDs also prevent concurrent duplicate inserts.
      const result = await Notification.collection.updateOne({ _id: doc._id }, { $setOnInsert: doc }, { upsert: true });
      added += result.upsertedCount;
    }
  }
  console.log(`${records.length} validated notifications for ${new Set(records.map(x => x.email)).size} staff accounts.`);
  console.log(apply ? `Inserted ${added}; existing ${docs.length - added}. Existing read states preserved.` : 'Preview only: no records written.');
  if (apply) {
    const count = await Notification.countDocuments({ _id: { $in: docs.map(x => x._id) } });
    if (count !== docs.length) throw new Error(`Verification failed: expected ${docs.length}, found ${count}. Rerun safely after resolving the error.`);
    console.log(`Verified ${count} saved records. No emails sent; no users or academic records changed.`);
  }
} finally {
  await mongoose.disconnect();
}
