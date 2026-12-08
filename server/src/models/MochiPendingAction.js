import mongoose from 'mongoose';
import { MOCHI_ACTION_TYPES, MOCHI_ACTION_STATUSES, MOCHI_ACTORS } from '../features/mochi/contracts.js';

const detailSchema = new mongoose.Schema({
    label: { type: String, required: true },
    value: { type: String, default: '' },
}, { _id: false, strict: 'throw' });

const auditEventSchema = new mongoose.Schema({
    status: { type: String, enum: MOCHI_ACTION_STATUSES, required: true },
    code: { type: String, required: true },
    at: { type: Date, required: true },
    affectedRecordIds: { type: [String], default: [] },
}, { _id: false, strict: 'throw' });

const schema = new mongoose.Schema({
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    actor: { type: String, enum: MOCHI_ACTORS, required: true, immutable: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, default: null, immutable: true },
    type: { type: String, enum: MOCHI_ACTION_TYPES, required: true, immutable: true },
    args: { type: mongoose.Schema.Types.Mixed, required: true, immutable: true },
    title: { type: String, required: true, immutable: true },
    summary: { type: String, required: true, immutable: true },
    details: { type: [detailSchema], required: true, immutable: true },
    status: { type: String, enum: MOCHI_ACTION_STATUSES, required: true },
    expiresAt: { type: Date, required: true, immutable: true },
    auditEvents: { type: [auditEventSchema], default: [] },
    execution: {
        claimedAt: Date,
        startedAt: Date,
        atomic: Boolean,
        finishedAt: Date,
        uncertainAt: Date,
        outcomeCode: String,
        affectedRecordIds: [String],
    },
}, { timestamps: true, strict: 'throw' });
schema.index({ ownerId: 1, conversationId: 1 });
// No TTL: historical action status and duplicate-execution evidence must survive expiry.
export const MochiPendingAction = mongoose.model('MochiPendingAction', schema);
