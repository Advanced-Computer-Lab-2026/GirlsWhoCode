import mongoose from 'mongoose';

// Community learning library. A resource is a voluntary, explicit contribution
// of one of the contributor's own private study materials. The text is not
// copied: the resource references the private material, which is immutable
// once created. Votes, bookmarks, reports and personal AI outputs live in their
// own collections so no document grows without bound.
const { Schema } = mongoose;
const options = { timestamps: true, strict: 'throw' };
const objectId = Schema.Types.ObjectId;

export const MATERIAL_TYPES = Object.freeze(['LECTURE_NOTES', 'SUMMARY', 'REVISION_SHEET', 'WORKED_EXAMPLES', 'PRACTICE_QUESTIONS', 'OTHER']);
export const SEASONS = Object.freeze(['WINTER', 'SPRING', 'SUMMER']);
export const RESOURCE_STATUS = Object.freeze(['PUBLISHED', 'HIDDEN', 'WITHDRAWN', 'REMOVED']);
export const REPORT_REASONS = Object.freeze(['INAPPROPRIATE', 'MISLEADING', 'COPYRIGHT', 'CONFIDENTIAL', 'OTHER']);
export const MODERATION_ACTIONS = Object.freeze(['HIDE', 'RESTORE', 'REMOVE', 'DISMISS']);

const resourceSchema = new Schema({
    contributorId: { type: objectId, ref: 'Student', required: true, immutable: true },
    materialId: { type: objectId, required: true, immutable: true },
    // Catalogue course (not a term offering), so every generation finds it.
    courseId: { type: objectId, ref: 'Course', required: true },
    courseCode: { type: String, required: true, maxlength: 30 },
    courseName: { type: String, required: true, maxlength: 200 },
    academicYear: { type: String, required: true, match: /^\d{4}\/\d{4}$/ },
    season: { type: String, enum: SEASONS, required: true },
    materialType: { type: String, enum: MATERIAL_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    charCount: { type: Number, required: true, min: 0 },
    permission: {
        basis: { type: String, enum: ['OWN_WORK', 'PERMISSION'], required: true },
        confirmedAt: { type: Date, required: true },
    },
    status: { type: String, enum: RESOURCE_STATUS, required: true, default: 'PUBLISHED' },
    // True while PUBLISHED or HIDDEN: one live contribution per private material.
    active: { type: Boolean, required: true, default: true },
    helpfulCount: { type: Number, default: 0, min: 0 },
    openReports: { type: Number, default: 0, min: 0 },
    moderation: {
        type: new Schema({
            action: { type: String, enum: MODERATION_ACTIONS, required: true },
            at: { type: Date, required: true },
            by: { type: objectId, ref: 'User', required: true },
            note: { type: String, default: '', maxlength: 500 },
        }, { _id: false }),
        default: null,
    },
    publishedAt: { type: Date, required: true },
}, options);
resourceSchema.index({ status: 1, courseId: 1, helpfulCount: -1 });
resourceSchema.index({ status: 1, publishedAt: -1 });
resourceSchema.index({ contributorId: 1, createdAt: -1 });
resourceSchema.index({ openReports: -1, status: 1 });
resourceSchema.index({ materialId: 1 }, { unique: true, partialFilterExpression: { active: true } });

const pair = field => ({ type: objectId, required: true, immutable: true, ref: field });
const voteSchema = new Schema({ resourceId: pair('MochiWorldCommunityResource'), studentId: pair('Student') }, options);
voteSchema.index({ resourceId: 1, studentId: 1 }, { unique: true });
const bookmarkSchema = new Schema({ resourceId: pair('MochiWorldCommunityResource'), studentId: pair('Student') }, options);
bookmarkSchema.index({ studentId: 1, resourceId: 1 }, { unique: true });
bookmarkSchema.index({ resourceId: 1 });

const reportSchema = new Schema({
    resourceId: pair('MochiWorldCommunityResource'),
    reporterId: pair('Student'),
    reason: { type: String, enum: REPORT_REASONS, required: true },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    status: { type: String, enum: ['OPEN', 'RESOLVED'], required: true, default: 'OPEN' },
    resolution: { type: String, default: null, maxlength: 20 },
    resolvedAt: { type: Date, default: null },
}, options);
reportSchema.index({ resourceId: 1, reporterId: 1 }, { unique: true, partialFilterExpression: { status: 'OPEN' } });
reportSchema.index({ resourceId: 1, status: 1, createdAt: -1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });

// A student's own AI study aids generated from a community resource (private).
const outputSchema = new Schema({
    studentId: pair('Student'),
    resourceId: pair('MochiWorldCommunityResource'),
    outputs: {
        summary: { type: Schema.Types.Mixed, default: null },
        flashcards: { type: Schema.Types.Mixed, default: null },
        questions: { type: Schema.Types.Mixed, default: null },
    },
}, options);
outputSchema.index({ studentId: 1, resourceId: 1 }, { unique: true });
outputSchema.index({ resourceId: 1 });

const model = (name, schema, collection) => mongoose.models[name] ?? mongoose.model(name, schema, collection);
export const CommunityResource = model('MochiWorldCommunityResource', resourceSchema, 'mochi_world_community_resources');
export const CommunityVote = model('MochiWorldCommunityVote', voteSchema, 'mochi_world_community_votes');
export const CommunityBookmark = model('MochiWorldCommunityBookmark', bookmarkSchema, 'mochi_world_community_bookmarks');
export const CommunityReport = model('MochiWorldCommunityReport', reportSchema, 'mochi_world_community_reports');
export const CommunityOutput = model('MochiWorldCommunityOutput', outputSchema, 'mochi_world_community_outputs');
