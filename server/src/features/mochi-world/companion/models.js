import mongoose from 'mongoose';

// Phase 2 collections (new, prefixed mochi_world_). Private per student.
const { Schema } = mongoose;
const options = { timestamps: true, strict: 'throw' };
const studentRef = { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true };

const companionSchema = new Schema({
    studentId: { ...studentRef, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 24 },
    appearance: { type: Map, of: String, default: {} },
    equipped: { type: Map, of: String, default: {} },
    // Food portions eaten so far, per item. Owned quantity = granted (ledger) - consumed.
    consumedFood: { type: Map, of: Number, default: {} },
    timesFed: { type: Number, default: 0, min: 0 },
    lastFed: { itemId: { type: String, default: null, maxlength: 40 }, at: { type: Date, default: null } },
    version: { type: Number, default: 0 },
}, options);

// Reward ledger. idempotencyKey equals the milestone idempotency key and is
// unique, so a milestone can be granted at most once no matter how many
// concurrent claims run. Inventory and points are derived from this ledger.
const grantSchema = new Schema({
    studentId: studentRef,
    idempotencyKey: { type: String, required: true, unique: true, maxlength: 160 },
    milestoneType: { type: String, required: true, maxlength: 60 },
    points: { type: Number, required: true, min: 0 },
    catalogueVersion: { type: Number, required: true },
    // Food portions granted with this milestone (itemId -> quantity).
    food: { type: Map, of: Number, default: {} },
    grantedAt: { type: Date, required: true },
}, options);
grantSchema.index({ studentId: 1, grantedAt: -1 });

const blockSchema = new Schema({
    blockerStudentId: studentRef,
    blockedStudentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true },
    // Display-name snapshot so the blocker can recognise the entry later.
    blockedName: { type: String, required: true, maxlength: 24 },
}, options);
blockSchema.index({ blockerStudentId: 1, blockedStudentId: 1 }, { unique: true });
blockSchema.index({ blockedStudentId: 1 });

const reportSchema = new Schema({
    reporterStudentId: studentRef,
    reportedStudentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true },
    reason: { type: String, enum: ['HARASSMENT', 'SPAM', 'INAPPROPRIATE_NAME', 'DISRUPTIVE', 'OTHER'], required: true },
    details: { type: String, default: '', maxlength: 500 },
    context: { tableId: { type: String, default: null, maxlength: 40 } },
    status: { type: String, enum: ['OPEN', 'REVIEWED'], default: 'OPEN' },
}, options);
reportSchema.index({ reporterStudentId: 1, createdAt: -1 });
reportSchema.index({ status: 1, createdAt: 1 });

const model = (name, schema, collection) => mongoose.models[name] ?? mongoose.model(name, schema, collection);
export const Companion = model('MochiWorldCompanion', companionSchema, 'mochi_world_companions');
export const RewardGrant = model('MochiWorldRewardGrant', grantSchema, 'mochi_world_reward_grants');
export const StudentBlock = model('MochiWorldStudentBlock', blockSchema, 'mochi_world_student_blocks');
export const ParticipantReport = model('MochiWorldParticipantReport', reportSchema, 'mochi_world_participant_reports');
