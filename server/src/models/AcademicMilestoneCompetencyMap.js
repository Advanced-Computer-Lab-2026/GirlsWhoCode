import mongoose from 'mongoose';

const academicMilestoneCompetencyMapSchema = new mongoose.Schema({
  milestoneType: {
    type: String,
    required: true,
    enum: ['BACHELOR_PROJECT', 'ACCEPTED_GRADUATION_PLAN', 'EXIT_EXAM_APPROVED', 'SEMESTER_STANDING'],
  },
  label: { type: String, required: true, trim: true },
  faculty: { type: String, trim: true, default: 'ALL' },
  competencyKey: { type: String, required: true, trim: true, uppercase: true },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  retiredAt: { type: Date, default: null },
}, { timestamps: true });

academicMilestoneCompetencyMapSchema.index({ milestoneType: 1, faculty: 1, competencyKey: 1 }, { unique: true });
academicMilestoneCompetencyMapSchema.index({ competencyKey: 1, retiredAt: 1 });

export const AcademicMilestoneCompetencyMap = mongoose.model(
  'AcademicMilestoneCompetencyMap',
  academicMilestoneCompetencyMapSchema,
);
