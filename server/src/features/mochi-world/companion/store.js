import mongoose from 'mongoose';
import { StudyMilestone } from '../models.js';
import { Companion, ParticipantReport, RewardGrant, StudentBlock } from './models.js';

// MongoDB persistence for companions, rewards and safety. Every query is
// scoped by the authenticated student. No transactions are required: grants
// are insert-once by unique key and balances are derived from the ledger.
const oid = value => new mongoose.Types.ObjectId(String(value));
const isDuplicate = error => error?.code === 11000;
const plain = doc => doc && {
    ...doc,
    appearance: Object.fromEntries(doc.appearance instanceof Map ? doc.appearance : Object.entries(doc.appearance ?? {})),
    equipped: Object.fromEntries(doc.equipped instanceof Map ? doc.equipped : Object.entries(doc.equipped ?? {})),
    consumedFood: Object.fromEntries(doc.consumedFood instanceof Map ? doc.consumedFood : Object.entries(doc.consumedFood ?? {})),
};

export function createCompanionStore() {
    let indexes = null;
    const ensureIndexes = () => {
        indexes ??= Promise.all([Companion.createIndexes(), RewardGrant.createIndexes(), StudentBlock.createIndexes(),
            ParticipantReport.createIndexes(), StudyMilestone.createIndexes()])
            .catch(error => { indexes = null; throw error; });
        return indexes;
    };

    return {
        companions: {
            // Atomic get-or-create: concurrent first visits create one companion.
            async getOrCreate(studentId, defaults) {
                await ensureIndexes();
                try {
                    return plain(await Companion.findOneAndUpdate({ studentId: oid(studentId) },
                        { $setOnInsert: { name: defaults.name, appearance: defaults.appearance, equipped: {}, version: 0 } },
                        { new: true, upsert: true }).lean());
                } catch (error) {
                    if (!isDuplicate(error)) throw error;
                    return plain(await Companion.findOne({ studentId: oid(studentId) }).lean());
                }
            },
            async replace(studentId, expectedVersion, values) {
                return plain(await Companion.findOneAndUpdate({ studentId: oid(studentId), version: expectedVersion },
                    { $set: { ...values, version: expectedVersion + 1 } }, { new: true, runValidators: true }).lean());
            },
            async findMany(studentIds) {
                return (await Companion.find({ studentId: { $in: studentIds.map(oid) } }).lean()).map(plain);
            },
        },
        milestones: {
            unconsumed: (studentId, limit) => StudyMilestone.find({ studentId: oid(studentId), consumedAt: null })
                .sort({ occurredAt: 1, _id: 1 }).limit(limit).lean(),
            // Totals over every milestone strictly before this one (consumed or not),
            // ordered by (occurredAt, _id). Milestones are immutable, so this is the
            // same no matter which concurrent claim asks.
            async totalsBefore(studentId, milestone) {
                const [row] = await StudyMilestone.aggregate([
                    { $match: { studentId: oid(studentId), $or: [{ occurredAt: { $lt: milestone.occurredAt } },
                        { occurredAt: milestone.occurredAt, _id: { $lt: milestone._id } }] } },
                    { $group: { _id: null, focusMinutes: { $sum: { $floor: { $max: [0, { $ifNull: ['$payload.focusMinutes', 0] }] } } },
                        count: { $sum: 1 } } },
                ]);
                return { focusMinutes: row?.focusMinutes ?? 0, count: row?.count ?? 0 };
            },
            async markConsumed(studentId, id, at) {
                await StudyMilestone.updateOne({ _id: id, studentId: oid(studentId), consumedAt: null }, { $set: { consumedAt: at } });
            },
        },
        grants: {
            async insertOnce(doc) {
                await ensureIndexes();
                try {
                    await RewardGrant.create(doc);
                    return true;
                } catch (error) {
                    if (isDuplicate(error)) return false;
                    throw error;
                }
            },
            // Food portions granted across the whole ledger, per item.
            async foodGranted(studentId) {
                const rows = await RewardGrant.aggregate([{ $match: { studentId: oid(studentId) } },
                    { $project: { food: { $objectToArray: { $ifNull: ['$food', {}] } } } }, { $unwind: '$food' },
                    { $group: { _id: '$food.k', quantity: { $sum: '$food.v' } } }]);
                return Object.fromEntries(rows.map(r => [r._id, r.quantity]));
            },
            async totalPoints(studentId) {
                const [row] = await RewardGrant.aggregate([{ $match: { studentId: oid(studentId) } },
                    { $group: { _id: null, points: { $sum: '$points' }, count: { $sum: 1 } } }]);
                return { points: row?.points ?? 0, count: row?.count ?? 0 };
            },
        },
        blocks: {
            async add(blockerStudentId, blockedStudentId, blockedName) {
                await ensureIndexes();
                try {
                    await StudentBlock.create({ blockerStudentId, blockedStudentId, blockedName });
                } catch (error) {
                    if (!isDuplicate(error)) throw error;
                }
            },
            async remove(blockerStudentId, blockId) {
                return (await StudentBlock.deleteOne({ _id: oid(blockId), blockerStudentId: oid(blockerStudentId) })).deletedCount === 1;
            },
            list: blockerStudentId => StudentBlock.find({ blockerStudentId: oid(blockerStudentId) })
                .sort({ createdAt: -1 }).limit(500).lean(),
            // Every student either side of a block involving this student.
            async related(studentId) {
                const rows = await StudentBlock.find({ $or: [{ blockerStudentId: oid(studentId) }, { blockedStudentId: oid(studentId) }] })
                    .select('blockerStudentId blockedStudentId').limit(1000).lean();
                return rows.map(r => String(String(r.blockerStudentId) === String(studentId) ? r.blockedStudentId : r.blockerStudentId));
            },
        },
        reports: {
            async create(doc) {
                await ensureIndexes();
                return (await ParticipantReport.create(doc)).toObject();
            },
            countSince: (reporterStudentId, since) =>
                ParticipantReport.countDocuments({ reporterStudentId: oid(reporterStudentId), createdAt: { $gte: since } }),
        },
    };
}
