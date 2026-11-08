import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, immutable: true },
  academicTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true, immutable: true },
  reference: { type: String, required: true, immutable: true, maxlength: 200 },
  dueAt: { type: Date, required: true, immutable: true },
  currency: { type: String, enum: ['EGP'], required: true, immutable: true },
  status: { type: String, enum: ['OPEN', 'CLOSED'], required: true },
  acceptsExtraHours: { type: Boolean, required: true },
  sourceSystem: { type: String, required: true, immutable: true, maxlength: 100 },
  sourceReference: { type: String, required: true, immutable: true, maxlength: 200 },
  provisionedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  postingVersion: { type: Number, default: 0, min: 0 },
  demo: { type: new mongoose.Schema({
    datasetId: { type: String, required: true, immutable: true },
    scheduledAmountPiasters: { type: Number, required: true, immutable: true,
      validate: value => Number.isSafeInteger(value) && value > 0 },
  }, { _id: false }), default: undefined, immutable: true },
}, { timestamps: true, autoCreate: false, autoIndex: false });
schema.index({ studentId: 1, reference: 1 }, { unique: true });
schema.index({ sourceSystem: 1, sourceReference: 1 }, { unique: true });
schema.index({ studentId: 1, academicTermId: 1, status: 1, dueAt: 1, reference: 1 });
export const StudentInstallment = mongoose.model('StudentInstallment', schema);
