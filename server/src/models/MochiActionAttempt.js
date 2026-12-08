import mongoose from 'mongoose';
import { MOCHI_ACTORS } from '../features/mochi/contracts.js';

// Separate ledger for authenticated HTTP attempts rejected before or during
// execution. Never store request bodies, prompts, private arguments or errors.
const schema = new mongoose.Schema({
    actorId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    actor: { type: String, enum: MOCHI_ACTORS, required: true, immutable: true },
    attemptedActionId: { type: mongoose.Schema.Types.ObjectId, default: null, immutable: true },
    operation: { type: String, enum: ['confirm', 'cancel'], required: true, immutable: true },
    code: { type: String, enum: ['ROLE_DENIED', 'NOT_FOUND_OR_NOT_OWNED', 'DOMAIN_FAILED',
        'ACTION_EXPIRED', 'ACTION_CONFLICT', 'EXECUTION_ERROR', 'VALIDATION_ERROR'], required: true, immutable: true },
    at: { type: Date, required: true, immutable: true },
}, { strict: 'throw' });
schema.index({ actorId: 1, at: -1 });
export const MochiActionAttempt = mongoose.model('MochiActionAttempt', schema);
