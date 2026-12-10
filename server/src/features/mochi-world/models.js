import mongoose from 'mongoose';

// Mochi's World Phase 1 collections. All are private to one student and are
// new collections: no existing collection or evaluation record is modified.
const { Schema } = mongoose;
const options = { timestamps: true, strict: 'throw' };
const studentRef = { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true };

const goalSchema = new Schema({
    studentId: studentRef,
    title: { type: String, required: true, trim: true, maxlength: 120 },
    // null = general goal. A course goal stores the offering it was validated
    // against and a code snapshot for display.
    courseOfferingId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', default: null },
    courseCode: { type: String, default: null, maxlength: 100 },
    termId: { type: Schema.Types.ObjectId, ref: 'AcademicTerm', default: null },
    period: { type: String, enum: ['DAILY', 'WEEKLY'], required: true },
    targetMinutes: { type: Number, required: true, min: 5, max: 5040 },
}, options);
goalSchema.index({ studentId: 1, createdAt: 1 });

const focusSessionSchema = new Schema({
    studentId: studentRef,
    // Present only while the session is open. The unique partial index below
    // makes "one open session per student" atomic across tabs and devices.
    openLock: { type: Schema.Types.ObjectId },
    startRequestId: { type: String, required: true, maxlength: 64 },
    courseOfferingId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', default: null },
    courseCode: { type: String, default: null, maxlength: 100 },
    termId: { type: Schema.Types.ObjectId, ref: 'AcademicTerm', default: null },
    goalId: { type: Schema.Types.ObjectId, default: null },
    // Phase 2: links sessions started together at a cafe table. Set only by
    // the server (never accepted from the REST body).
    sharedSessionId: { type: String, default: null, maxlength: 32 },
    // The accepted plan item this session was started from, if any.
    planItemId: { type: Schema.Types.ObjectId, default: null },
    plannedMinutes: { type: Number, required: true, min: 5, max: 180 },
    state: { type: String, enum: ['ACTIVE', 'PAUSED', 'BREAK', 'COMPLETED', 'ENDED_EARLY', 'EXPIRED'], required: true },
    startedAt: { type: Date, required: true },
    focusStartedAt: { type: Date, default: null },
    interruptedAt: { type: Date, default: null },
    accumulatedFocusMs: { type: Number, default: 0, min: 0 },
    pausedMs: { type: Number, default: 0, min: 0 },
    breakMs: { type: Number, default: 0, min: 0 },
    breakPlannedMinutes: { type: Number, default: null },
    interruptionCount: { type: Number, default: 0, min: 0 },
    endedAt: { type: Date, default: null },
    creditedFocusMinutes: { type: Number, default: 0, min: 0 },
    rewardEligible: { type: Boolean, default: false },
    endReason: { type: String, default: null },
    version: { type: Number, default: 0 },
}, options);
focusSessionSchema.index({ openLock: 1 }, { unique: true, partialFilterExpression: { openLock: { $exists: true } } });
focusSessionSchema.index({ studentId: 1, startRequestId: 1 }, { unique: true });
focusSessionSchema.index({ studentId: 1, endedAt: -1 });

const planItemSchema = new Schema({
    studentId: studentRef,
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startMinute: { type: Number, required: true, min: 0, max: 1439 },
    endMinute: { type: Number, required: true, min: 1, max: 1440 },
    goalId: { type: Schema.Types.ObjectId, default: null },
    courseOfferingId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', default: null },
    courseCode: { type: String, default: null, maxlength: 100 },
    status: { type: String, enum: ['PLANNED', 'DISMISSED'], required: true },
    suggestionKey: { type: String, default: null, maxlength: 64 },
    source: { type: String, enum: ['SUGGESTION', 'MODIFIED_SUGGESTION', 'MANUAL'], required: true },
}, options);
planItemSchema.index({ studentId: 1, date: 1, startMinute: 1 });
planItemSchema.index({ studentId: 1, suggestionKey: 1 }, { unique: true, partialFilterExpression: { suggestionKey: { $type: 'string' } } });

const windowSchema = new Schema({
    day: { type: Number, required: true, min: 1, max: 7 },
    startMinute: { type: Number, required: true, min: 0, max: 1439 },
    endMinute: { type: Number, required: true, min: 1, max: 1440 },
}, { _id: false });
const preferencesSchema = new Schema({
    studentId: { ...studentRef, unique: true },
    preferredSessionMinutes: { type: Number, default: 45, min: 15, max: 120 },
    breakMinutes: { type: Number, default: 10, min: 0, max: 30 },
    bufferMinutes: { type: Number, default: 15, min: 0, max: 60 },
    availability: { type: [windowSchema], default: [] },
}, options);

// Idempotent outbox of reward-eligible study milestones (see rewards.js).
const milestoneSchema = new Schema({
    studentId: studentRef,
    idempotencyKey: { type: String, required: true, unique: true, maxlength: 160 },
    type: { type: String, enum: ['FOCUS_SESSION_COMPLETED', 'STUDY_GOAL_MET'], required: true },
    sourceId: { type: String, required: true, maxlength: 64 },
    payload: { type: Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
}, options);
milestoneSchema.index({ studentId: 1, consumedAt: 1, occurredAt: 1 });

const model = (name, schema, collection) => mongoose.models[name] ?? mongoose.model(name, schema, collection);
export const StudyGoal = model('MochiWorldStudyGoal', goalSchema, 'mochi_world_study_goals');
export const FocusSession = model('MochiWorldFocusSession', focusSessionSchema, 'mochi_world_focus_sessions');
export const StudyPlanItem = model('MochiWorldStudyPlanItem', planItemSchema, 'mochi_world_study_plan_items');
export const StudyPreferences = model('MochiWorldStudyPreferences', preferencesSchema, 'mochi_world_study_preferences');
export const StudyMilestone = model('MochiWorldStudyMilestone', milestoneSchema, 'mochi_world_study_milestones');
