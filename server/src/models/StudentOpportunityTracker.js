import mongoose from 'mongoose';

const studentOpportunityTrackerSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  opportunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'FutureOpportunity', required: true },
  status: { type: String, required: true, enum: ['INTERESTED', 'PREPARING', 'APPLIED_EXTERNALLY', 'INTERVIEWING', 'OFFERED', 'DECLINED', 'CLOSED'], default: 'INTERESTED' },
  reminderSentFor: { type: [String], default: [] },
}, { timestamps: true });

studentOpportunityTrackerSchema.index({ studentId: 1, opportunityId: 1 }, { unique: true });
studentOpportunityTrackerSchema.index({ opportunityId: 1, status: 1 });

export const StudentOpportunityTracker = mongoose.model('StudentOpportunityTracker', studentOpportunityTrackerSchema);
