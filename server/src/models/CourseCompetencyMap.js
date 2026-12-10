import mongoose from 'mongoose';

const courseCompetencyMapSchema = new mongoose.Schema({
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  competencyKey: { type: String, required: true, trim: true, uppercase: true },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  retiredAt: { type: Date, default: null },
}, { timestamps: true });

courseCompetencyMapSchema.index({ courseId: 1, competencyKey: 1 }, { unique: true });
courseCompetencyMapSchema.index({ competencyKey: 1, retiredAt: 1 });

export const CourseCompetencyMap = mongoose.model('CourseCompetencyMap', courseCompetencyMapSchema);
