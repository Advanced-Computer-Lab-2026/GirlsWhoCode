import { MochiPendingAction } from '../../../models/MochiPendingAction.js';
import { auditEvent } from './auditService.js';

export function createActionStore({ model = MochiPendingAction } = {}) {
    return Object.freeze({
        async transaction(work) {
            return model.db.transaction(work, { readPreference: 'primary', readConcern: { level: 'snapshot' },
                writeConcern: { w: 'majority' } });
        },
        async create(record, now = new Date()) {
            return (await model.create({ ...record, auditEvents: [auditEvent('PENDING', 'PROPOSED', now)] })).toObject();
        },
        async findOwned(scope, session) {
            const query = model.findOne(scope);
            return (session ? query.session(session) : query.read('primary').readConcern('majority')).lean();
        },
        async claim(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'PENDING', expiresAt: { $gt: now } },
                { $set: { status: 'REVALIDATING', 'execution.claimedAt': now },
                    $push: { auditEvents: auditEvent('REVALIDATING', 'CONFIRMED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        async begin(scope, now, atomic = false) {
            return model.findOneAndUpdate(
                { ...scope, status: 'REVALIDATING', expiresAt: { $gt: now } },
                { $set: { status: 'EXECUTING', 'execution.startedAt': now, ...(atomic ? { 'execution.atomic': true } : {}) },
                    $push: { auditEvents: auditEvent('EXECUTING', 'EXECUTION_STARTED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        async finish(scope, expected, status, execution, session) {
            if (!['REVALIDATING', 'EXECUTING'].includes(expected) ||
                !['SUCCEEDED', 'FAILED', 'EXPIRED'].includes(status) ||
                (status === 'SUCCEEDED' && expected !== 'EXECUTING')) {
                throw new TypeError('Invalid action transition.');
            }
            const updates = { status };
            for (const [key, value] of Object.entries(execution)) updates[`execution.${key}`] = value;
            return model.findOneAndUpdate(
                { ...scope, status: expected }, { $set: updates,
                    $push: { auditEvents: auditEvent(status, execution.outcomeCode, execution.finishedAt, execution.affectedRecordIds) } },
                { new: true, runValidators: true, ...(session ? { session } : {}) },
            ).lean();
        },
        async markUncertain(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'EXECUTING', 'execution.uncertainAt': { $exists: false } },
                { $set: { 'execution.uncertainAt': now },
                    $push: { auditEvents: auditEvent('EXECUTING', 'OUTCOME_UNCERTAIN', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        // An interrupted preflight has not started any domain writes. The CAS
        // prevents expiration from racing a successful execution start.
        async expireRevalidating(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'REVALIDATING', expiresAt: { $lte: now } },
                { $set: { status: 'EXPIRED', 'execution.finishedAt': now, 'execution.outcomeCode': 'ACTION_EXPIRED' },
                    $push: { auditEvents: auditEvent('EXPIRED', 'ACTION_EXPIRED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        // Only new atomic executions can be resolved this way. A concurrent
        // transaction must update this same document to commit its domain writes.
        // Winning this CAS therefore fences out any later successful commit.
        async reconcileInterrupted(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'EXECUTING', 'execution.atomic': true,
                    'execution.startedAt': { $lte: new Date(now.getTime() - 5 * 60000) } },
                { $set: { status: 'FAILED', 'execution.finishedAt': now,
                    'execution.outcomeCode': 'EXECUTION_INTERRUPTED' },
                    $push: { auditEvents: auditEvent('FAILED', 'EXECUTION_INTERRUPTED', now) } },
                { new: true, runValidators: true, writeConcern: { w: 'majority' } },
            ).lean();
        },
        async expire(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'PENDING', expiresAt: { $lte: now } },
                { $set: { status: 'EXPIRED' }, $push: { auditEvents: auditEvent('EXPIRED', 'ACTION_EXPIRED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        async cancel(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'PENDING', expiresAt: { $gt: now } },
                { $set: { status: 'CANCELLED' }, $push: { auditEvents: auditEvent('CANCELLED', 'USER_CANCELLED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
    });
}
