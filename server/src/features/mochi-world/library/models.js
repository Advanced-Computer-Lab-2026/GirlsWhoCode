import mongoose from 'mongoose';

// Phase 3 collections. Study material is private to the student who created it.
const { Schema } = mongoose;
const options = { timestamps: true, strict: 'throw' };
const studentRef = { type: Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true };

const materialSchema = new Schema({
    studentId: studentRef,
    title: { type: String, required: true, trim: true, maxlength: 120 },
    courseOfferingId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', default: null },
    courseCode: { type: String, default: null, maxlength: 100 },
    source: {
        type: { type: String, enum: ['FILE', 'PASTE'], required: true },
        fileName: { type: String, default: null, maxlength: 120 },
        charCount: { type: Number, required: true },
        sha256: { type: String, required: true, maxlength: 64 },
    },
    // The student's own text, kept so outputs can be regenerated and verified.
    sourceText: { type: String, required: true, maxlength: 40_000 },
    outputs: {
        summary: { type: Schema.Types.Mixed, default: null },
        flashcards: { type: Schema.Types.Mixed, default: null },
        questions: { type: Schema.Types.Mixed, default: null },
    },
}, options);
materialSchema.index({ studentId: 1, updatedAt: -1 });

// One row per generation attempt; used for rate limiting and auditing.
const generationSchema = new Schema({
    studentId: studentRef,
    materialId: { type: Schema.Types.ObjectId, required: true },
    kind: { type: String, enum: ['SUMMARY', 'FLASHCARDS', 'QUESTIONS'], required: true },
    status: { type: String, enum: ['STARTED', 'SUCCEEDED', 'FAILED', 'NOT_GROUNDED'], required: true },
    // Why a failed attempt failed (stable reason code, never provider text).
    failureCode: { type: String, default: null, maxlength: 60 },
    // PRIVATE: the student's own material; COMMUNITY: a shared community resource.
    source: { type: String, enum: ['PRIVATE', 'COMMUNITY'], default: 'PRIVATE' },
}, options);
generationSchema.index({ studentId: 1, createdAt: -1 });

const model = (name, schema, collection) => mongoose.models[name] ?? mongoose.model(name, schema, collection);
export const StudyMaterial = model('MochiWorldStudyMaterial', materialSchema, 'mochi_world_study_materials');
export const StudyGeneration = model('MochiWorldStudyGeneration', generationSchema, 'mochi_world_study_generations');
