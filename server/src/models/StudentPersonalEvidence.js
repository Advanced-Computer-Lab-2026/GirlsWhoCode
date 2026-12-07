import mongoose from 'mongoose';

const studentPersonalEvidenceSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  type: { type: String, required: true, enum: ['PROJECT', 'CERTIFICATION', 'EXTERNAL_EXPERIENCE'] },
  title: { type: String, required: true, trim: true },
  completedOn: { type: Date, default: null },
  sourceUrl: { type: String, trim: true, default: null },
  competencyKeys: { type: [String], default: [] },
  verificationStatus: { type: String, required: true, enum: ['SELF_REPORTED'], default: 'SELF_REPORTED' },
  retiredAt: { type: Date, default: null },
}, { timestamps: true });

studentPersonalEvidenceSchema.index({ studentId: 1, retiredAt: 1, createdAt: -1 });

export const StudentPersonalEvidence = mongoose.model('StudentPersonalEvidence', studentPersonalEvidenceSchema);
