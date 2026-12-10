import mongoose from 'mongoose';

const pathwayShareSchema = new mongoose.Schema({
  pathwayId: { type: mongoose.Schema.Types.ObjectId, ref: 'FuturePathway', required: true },
  sharedWithAdvisor: { type: Boolean, required: true, default: false },
  preparationGoal: { type: String, trim: true, maxlength: 300, default: '' },
}, { _id: false });

const studentFutureProfileSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, unique: true },
  savedPathwayIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'FuturePathway' }],
  pathwaySharing: { type: [pathwayShareSchema], default: [] },
  onboardingCompleted: { type: Boolean, default: false },
  mug: {
    name: { type: String, trim: true, maxlength: 36, default: '' },
    design: { type: String, enum: ['CLASSIC', 'SNOWMAN', 'BEAR'], default: 'CLASSIC' },
  },
  preferences: {
    industries: { type: [String], default: [] },
    locations: { type: [String], default: [] },
    workMode: { type: String, enum: ['ON_SITE', 'HYBRID', 'REMOTE', 'FLEXIBLE'], default: null },
    postgraduateInterest: { type: Boolean, default: false },
    sustainableWeeklyHours: { type: Number, min: 0, max: 80, default: null },
  },
}, { timestamps: true });

export const StudentFutureProfile = mongoose.model('StudentFutureProfile', studentFutureProfileSchema);
