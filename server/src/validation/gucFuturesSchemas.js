import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId.');
const emptyParams = z.object({}).strict();
const emptyQuery = z.object({}).strict();

export const listFuturePathwaysSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({}).strict(),
}).strict();

export const advisorCourseRelevanceSchema = z.object({
  params: emptyParams,
  query: z.object({ studentId: objectId, pathwayId: objectId, termId: objectId }).strict(),
  body: z.object({}).strict(),
}).strict();

export const saveFuturePathwaySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    pathwayId: objectId,
    saved: z.boolean(),
  }).strict(),
}).strict();

export const createFuturePathwaySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    title: z.string().trim().min(3).max(120),
    summary: z.string().trim().min(10).max(1000),
    category: z.enum(['CAREER', 'POSTGRADUATE', 'RESEARCH', 'ENTREPRENEURSHIP', 'EXPLORATION']),
    competencyKeys: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
    suggestedExperiences: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
    futureRoutes: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
    status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  }).strict(),
}).strict();

export const updateFutureCompetencySchema = z.object({
  params: z.object({ key: z.string().trim().min(1).max(80) }).strict(),
  query: emptyQuery,
  body: z.object({
    label: z.string().trim().min(2).max(120),
    description: z.string().trim().min(2).max(500),
    category: z.string().trim().min(2).max(120),
    retired: z.boolean().default(false),
  }).strict(),
}).strict();

const eligibilityRulesSchema = z.object({
  minimumSemester: z.number().int().min(1).nullable().optional(),
  maximumSemester: z.number().int().min(1).nullable().optional(),
  minimumGpa: z.number().min(0).max(4).nullable().optional(),
  studentTypes: z.array(z.enum(['NORMAL', 'ADVISING'])).max(2).default([]),
  eligibleMajors: z.array(z.string().trim().min(2).max(120)).max(30).default([]),
  requiredCompetencyKeys: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
  languageRequirement: z.string().trim().min(2).max(120).nullable().optional(),
}).strict().superRefine((rules, ctx) => {
  if (rules.minimumSemester && rules.maximumSemester && rules.minimumSemester > rules.maximumSemester) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['maximumSemester'], message: 'Maximum semester must not be below minimum semester.' });
  }
});

export const createFutureOpportunitySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    title: z.string().trim().min(3).max(160),
    summary: z.string().trim().min(10).max(1200),
    type: z.enum(['INTERNSHIP', 'PART_TIME_JOB', 'RESEARCH', 'EXCHANGE', 'SCHOLARSHIP', 'MASTERS', 'PHD', 'COMPETITION']),
    gucRelationship: z.enum(['GUC_OWNED', 'FACULTY_SPONSORED', 'GUC_PARTNER', 'OFFICIALLY_VERIFIED']),
    sourceUrl: z.url(),
    country: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(80).nullable().optional(),
    applicationDeadline: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
    estimatedWeeklyHours: z.number().min(0).max(80).nullable().optional(),
    pathwayIds: z.array(objectId).max(12).default([]),
    eligibilityRules: eligibilityRulesSchema.default({}),
    status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  }).strict(),
}).strict();

const personalEvidenceBody = z.object({
  type: z.enum(['PROJECT', 'CERTIFICATION', 'EXTERNAL_EXPERIENCE']),
  title: z.string().trim().min(3).max(160),
  completedOn: z.coerce.date().nullable().optional(),
  sourceUrl: z.url().nullable().optional(),
  competencyKeys: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
}).strict();

export const createPersonalEvidenceSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: personalEvidenceBody,
}).strict();

export const updatePersonalEvidenceSchema = z.object({
  params: z.object({ evidenceId: objectId }).strict(),
  query: emptyQuery,
  body: personalEvidenceBody.partial().extend({ retired: z.boolean().optional() }).refine(
    (body) => Object.keys(body).length > 0,
    'Submit at least one field to update.',
  ),
}).strict();

export const updateFutureStatusSchema = z.object({
  params: z.object({ resourceId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({ status: z.enum(['DRAFT', 'PUBLISHED', 'RETIRED', 'ARCHIVED']) }).strict(),
}).strict();

export const reverifyFutureOpportunitySchema = z.object({
  params: z.object({ resourceId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({}).strict(),
}).strict();

export const createCourseCompetencyMapSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({ courseId: objectId, competencyKey: z.string().trim().min(2).max(80) }).strict(),
}).strict();

export const createFutureCompetencySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    key: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,79}$/i, 'Use letters, numbers, and underscores only.'),
    label: z.string().trim().min(2).max(120),
    description: z.string().trim().min(5).max(500),
    category: z.string().trim().min(2).max(80),
  }).strict(),
}).strict();

export const updateOpportunityTrackerSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    opportunityId: objectId,
    status: z.enum(['INTERESTED', 'PREPARING', 'APPLIED_EXTERNALLY', 'INTERVIEWING', 'OFFERED', 'DECLINED', 'CLOSED']),
  }).strict(),
}).strict();

export const updatePathwaySharingSchema = z.object({
  params: z.object({ pathwayId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({ sharedWithAdvisor: z.boolean() }).strict(),
}).strict();

export const updateFuturePreferencesSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    industries: z.array(z.string().trim().min(2).max(80)).max(12).default([]),
    locations: z.array(z.string().trim().min(2).max(80)).max(12).default([]),
    workMode: z.enum(['ON_SITE', 'HYBRID', 'REMOTE', 'FLEXIBLE']).nullable(),
    postgraduateInterest: z.boolean(),
    sustainableWeeklyHours: z.number().int().min(0).max(80).nullable(),
  }).strict(),
}).strict();
