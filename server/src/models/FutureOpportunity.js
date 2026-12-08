import mongoose from 'mongoose';

const eligibilityRuleSchema = new mongoose.Schema({
  minimumSemester: { type: Number, min: 1, default: null },
  maximumSemester: { type: Number, min: 1, default: null },
  minimumGpa: { type: Number, min: 0, max: 4, default: null },
  studentTypes: { type: [String], enum: ['NORMAL', 'ADVISING'], default: [] },
  eligibleMajors: { type: [String], default: [] },
  requiredCompetencyKeys: { type: [String], default: [] },
  languageRequirement: { type: String, trim: true, default: null },
}, { _id: false });

const futureOpportunitySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  summary: { type: String, required: true, trim: true },
  type: {
    type: String,
    required: true,
    enum: ['INTERNSHIP', 'PART_TIME_JOB', 'WORKSHOP', 'RESEARCH', 'EXCHANGE', 'SCHOLARSHIP', 'MASTERS', 'PHD', 'COMPETITION'],
  },
  gucRelationship: { type: String, required: true, enum: ['GUC_OWNED', 'FACULTY_SPONSORED', 'GUC_PARTNER', 'OFFICIALLY_VERIFIED'] },
  sourceUrl: { type: String, required: true, trim: true },
  country: { type: String, required: true, trim: true },
  city: { type: String, trim: true, default: null },
  workMode: { type: String, enum: ['ON_SITE', 'HYBRID', 'REMOTE', 'FLEXIBLE', null], default: null },
  stage: { type: String, enum: ['DURING_STUDY', 'FINAL_YEAR', 'AFTER_GRADUATION', 'ANY'], default: 'ANY' },
  fundingType: {
    type: String,
    enum: ['PAID', 'UNPAID', 'STIPEND', 'FULL_SCHOLARSHIP', 'PARTIAL_SCHOLARSHIP', 'SELF_FUNDED', 'UNSPECIFIED'],
    default: 'UNSPECIFIED',
  },
  entryExpectations: { type: String, trim: true, default: null },
  industries: { type: [String], default: [] },
  scheduleDays: { type: [Number], default: [] },
  scheduleStartTime: { type: String, trim: true, default: null },
  scheduleEndTime: { type: String, trim: true, default: null },
  applicationDeadline: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  estimatedWeeklyHours: { type: Number, min: 0, max: 80, default: null },
  durationWeeks: { type: Number, min: 1, max: 52, default: null },
  scadSource: { type: String, trim: true, default: null },
  applicationInstructions: { type: String, trim: true, default: null },
  pathwayIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'FuturePathway' }],
  eligibilityRules: { type: eligibilityRuleSchema, required: true, default: () => ({}) },
  status: { type: String, required: true, enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'], default: 'DRAFT' },
  publishedAt: { type: Date, default: null },
  lastVerifiedAt: { type: Date, default: null },
  lastVerifiedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

futureOpportunitySchema.index({ status: 1, expiresAt: 1, applicationDeadline: 1 });
futureOpportunitySchema.index({ pathwayIds: 1, status: 1 });

export const FutureOpportunity = mongoose.model('FutureOpportunity', futureOpportunitySchema);
