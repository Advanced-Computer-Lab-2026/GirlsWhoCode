import mongoose from 'mongoose';
import { FocusSession, StudyGoal, StudyMilestone, StudyPlanItem, StudyPreferences } from './models.js';

// MongoDB persistence for Mochi's World. Every query is scoped by studentId.
// Concurrency relies on single-document atomic operations (conditional
// updates with a version check plus unique indexes), not on transactions.
export const MAX_GOALS = 30;
export const MAX_PLAN_ITEMS_PER_WEEK = 80;

export class StoreConflict extends Error {
    constructor(code) {
        super(code);
        this.code = code;
    }
}

const duplicateField = error => error?.code === 11000
    ? Object.keys(error.keyPattern ?? error.keyValue ?? {})[0] ?? 'unknown' : null;
const oid = value => new mongoose.Types.ObjectId(String(value));

export function createMongoStore() {
    let indexes = null;
    const ensureIndexes = () => {
        // Phase 1 correctness depends on these unique indexes, and some runtime
        // configurations disable autoIndex, so build them once before writes.
        indexes ??= Promise.all([FocusSession.createIndexes(), StudyPlanItem.createIndexes(),
            StudyMilestone.createIndexes(), StudyPreferences.createIndexes(), StudyGoal.createIndexes()])
            .catch(error => { indexes = null; throw error; });
        return indexes;
    };

    return {
        ensureIndexes,
        goals: {
            list: studentId => StudyGoal.find({ studentId: oid(studentId) }).sort({ createdAt: 1 }).limit(MAX_GOALS).lean(),
            get: (studentId, id) => StudyGoal.findOne({ _id: oid(id), studentId: oid(studentId) }).lean(),
            count: studentId => StudyGoal.countDocuments({ studentId: oid(studentId) }),
            async create(doc) { return (await StudyGoal.create(doc)).toObject(); },
            update: (studentId, id, patch) => StudyGoal.findOneAndUpdate({ _id: oid(id), studentId: oid(studentId) },
                { $set: patch }, { new: true, runValidators: true }).lean(),
            async remove(studentId, id) {
                return (await StudyGoal.deleteOne({ _id: oid(id), studentId: oid(studentId) })).deletedCount === 1;
            },
        },
        sessions: {
            async insertOpen(doc) {
                await ensureIndexes();
                try {
                    return (await FocusSession.create({ ...doc, openLock: oid(doc.studentId) })).toObject();
                } catch (error) {
                    const field = duplicateField(error);
                    if (field === 'openLock') throw new StoreConflict('OPEN_SESSION_EXISTS');
                    if (field === 'studentId' || field === 'startRequestId') throw new StoreConflict('DUPLICATE_START');
                    throw error;
                }
            },
            findOpen: studentId => FocusSession.findOne({ openLock: oid(studentId), studentId: oid(studentId) }).lean(),
            findByStartRequest: (studentId, startRequestId) =>
                FocusSession.findOne({ studentId: oid(studentId), startRequestId }).lean(),
            get: (studentId, id) => FocusSession.findOne({ _id: oid(id), studentId: oid(studentId) }).lean(),
            // Compare-and-set: succeeds only if nobody changed the session since
            // it was read. Closing a session releases the open lock.
            async replace(studentId, id, expectedVersion, next) {
                const { _id, studentId: _s, openLock: _l, createdAt: _c, updatedAt: _u, ...fields } = next;
                const closing = ['COMPLETED', 'ENDED_EARLY', 'EXPIRED'].includes(fields.state);
                return FocusSession.findOneAndUpdate(
                    { _id: oid(id), studentId: oid(studentId), version: expectedVersion },
                    { $set: { ...fields, version: expectedVersion + 1 }, ...(closing ? { $unset: { openLock: 1 } } : {}) },
                    { new: true, runValidators: true },
                ).lean();
            },
            // Stable keyset pagination on (endedAt, _id), both descending, so
            // sessions that ended in the same millisecond are never skipped.
            history: (studentId, { after, limit }) => FocusSession.find({
                studentId: oid(studentId), endedAt: { $ne: null },
                ...(after ? { $or: [{ endedAt: { $lt: after.endedAt } },
                    { endedAt: after.endedAt, _id: { $lt: oid(after.id) } }] } : {}),
            }).sort({ endedAt: -1, _id: -1 }).limit(limit).lean(),
            closedBetween: (studentId, from, to) => FocusSession.find({
                studentId: oid(studentId), endedAt: { $gte: from, $lt: to }, creditedFocusMinutes: { $gt: 0 },
            }).select('courseOfferingId courseCode goalId creditedFocusMinutes rewardEligible endedAt state').limit(2000).lean(),
            completedPlanIds: (studentId, ids) => FocusSession.distinct('planItemId', {
                studentId: oid(studentId), state: 'COMPLETED', planItemId: { $in: ids.map(oid) },
            }),
            async lifetime(studentId) {
                const [row] = await FocusSession.aggregate([
                    { $match: { studentId: oid(studentId), endedAt: { $ne: null } } },
                    { $group: { _id: null, recorded: { $sum: '$creditedFocusMinutes' },
                        eligible: { $sum: { $cond: ['$rewardEligible', '$creditedFocusMinutes', 0] } },
                        completed: { $sum: { $cond: [{ $eq: ['$state', 'COMPLETED'] }, 1, 0] } } } },
                ]);
                return { recordedMinutes: row?.recorded ?? 0, eligibleMinutes: row?.eligible ?? 0, completedCount: row?.completed ?? 0 };
            },
        },
        plans: {
            between: (studentId, fromKey, toKey) => StudyPlanItem.find({
                studentId: oid(studentId), date: { $gte: fromKey, $lt: toKey },
            }).sort({ date: 1, startMinute: 1 }).limit(MAX_PLAN_ITEMS_PER_WEEK * 2).lean(),
            async create(doc) {
                await ensureIndexes();
                try {
                    return (await StudyPlanItem.create(doc)).toObject();
                } catch (error) {
                    if (duplicateField(error)) throw new StoreConflict('SUGGESTION_ALREADY_HANDLED');
                    throw error;
                }
            },
            get: (studentId, id) => StudyPlanItem.findOne({ _id: oid(id), studentId: oid(studentId) }).lean(),
            async remove(studentId, id) {
                return (await StudyPlanItem.deleteOne({ _id: oid(id), studentId: oid(studentId) })).deletedCount === 1;
            },
        },
        preferences: {
            get: studentId => StudyPreferences.findOne({ studentId: oid(studentId) }).lean(),
            async save(studentId, values) {
                await ensureIndexes();
                return StudyPreferences.findOneAndUpdate({ studentId: oid(studentId) }, { $set: values },
                    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }).lean();
            },
        },
        milestones: {
            // Insert-once by idempotency key; a duplicate returns created: false.
            async record(doc) {
                await ensureIndexes();
                try {
                    await StudyMilestone.create(doc);
                    return { created: true };
                } catch (error) {
                    if (duplicateField(error) === 'idempotencyKey') return { created: false };
                    throw error;
                }
            },
        },
    };
}
