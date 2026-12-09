import mongoose from 'mongoose';

const futurePathwaySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  summary: { type: String, required: true, trim: true },
  category: {
    type: String,
    required: true,
    enum: ['CAREER', 'POSTGRADUATE', 'RESEARCH', 'ENTREPRENEURSHIP', 'EXPLORATION'],
  },
  competencyKeys: [{ type: String, trim: true, uppercase: true }],
  suggestedExperiences: [{ type: String, trim: true }],
  futureRoutes: [{ type: String, trim: true }],
  status: { type: String, required: true, enum: ['DRAFT', 'PUBLISHED', 'RETIRED'], default: 'DRAFT' },
  publishedAt: { type: Date, default: null },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

futurePathwaySchema.index({ status: 1, category: 1, title: 1 });

export const FuturePathway = mongoose.model('FuturePathway', futurePathwaySchema);
