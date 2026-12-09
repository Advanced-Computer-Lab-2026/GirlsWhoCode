import mongoose from 'mongoose';

const futureCompetencySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true, uppercase: true },
  label: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  retiredAt: { type: Date, default: null },
}, { timestamps: true });

futureCompetencySchema.index({ category: 1, retiredAt: 1 });

export const FutureCompetency = mongoose.model('FutureCompetency', futureCompetencySchema);
