import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  academicTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true },
  mode: { type: String, enum: ['test', 'live', 'evaluation-student'], required: true },
  status: { type: String, enum: ['sending', 'sent', 'failed', 'retry'], required: true },
  sentAt: Date,
  attempts: { type: Number, default: 1 },
  retryAt: Date,
  lastErrorCode: String,
  messageId: String,
}, { timestamps: true });
schema.index({ studentId: 1, academicTermId: 1, mode: 1 }, { unique: true });
export const ProbationWarning = mongoose.model('ProbationWarning', schema);
