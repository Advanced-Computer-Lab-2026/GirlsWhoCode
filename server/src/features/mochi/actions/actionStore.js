import { MochiPendingAction } from '../../../models/MochiPendingAction.js';
import { auditEvent } from './auditService.js';

export function createActionStore({ model = MochiPendingAction } = {}) {
    return Object.freeze({
        async create(record, now = new Date()) {
            return (await model.create({ ...record, auditEvents: [auditEvent('PENDING', 'PROPOSED', now)] })).toObject();
        },
        async findOwned(scope) {
            return model.findOne(scope).lean();
        },
        async claim(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'PENDING', expiresAt: { $gt: now } },
                { $set: { status: 'REVALIDATING', 'execution.claimedAt': now },
                    $push: { auditEvents: auditEvent('REVALIDATING', 'CONFIRMED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        async begin(scope, now) {
            return model.findOneAndUpdate(
                { ...scope, status: 'REVALIDATING', expiresAt: { $gt: now } },
                { $set: { status: 'EXECUTING', 'execution.startedAt': now },
                    $push: { auditEvents: auditEvent('EXECUTING', 'EXECUTION_STARTED', now) } },
                { new: true, runValidators: true },
            ).lean();
        },
        async finish(scope, expected, status, execution) {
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
                { new: true, runValidators: true },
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
