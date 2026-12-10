import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId.');
const emptyParams = z.object({}).strict();
const emptyQuery = z.object({}).strict();
const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM format.').nullable().optional();
const httpUrl = z.url('Enter a valid URL.').refine(
  (value) => /^https?:\/\//i.test(value),
  'URL must begin with http:// or https://.',
);

export const listFuturePathwaysSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({}).strict(),
}).strict();

export const updateFutureMugSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    mug: z.object({
      name: z.string().trim().max(36),
      design: z.enum(['CLASSIC', 'SNOWMAN', 'BEAR']),
    }).strict().optional(),
    onboardingCompleted: z.literal(true).optional(),
  }).strict().refine((body) => body.mug || body.onboardingCompleted, 'Provide a mug or complete onboarding.'),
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

export const simulateFuturePathwaysSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    pathwayIds: z.array(objectId).min(1).max(3),
  }).strict(),
}).strict();

const pathwayFields = z.object({
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(10).max(1000),
  category: z.enum(['CAREER', 'POSTGRADUATE', 'RESEARCH', 'ENTREPRENEURSHIP', 'EXPLORATION']),
  competencyKeys: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
  suggestedExperiences: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  futureRoutes: z.array(z.string().trim().min(1).max(240)).max(12).default([]),
  status: z.enum(['DRAFT', 'PUBLISHED', 'RETIRED']).default('DRAFT'),
}).strict();

export const createFuturePathwaySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: pathwayFields.extend({
    status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  }).strict(),
}).strict();

export const updateFuturePathwaySchema = z.object({
  params: z.object({ resourceId: objectId }).strict(),
  query: emptyQuery,
  body: pathwayFields.partial().refine(
    (body) => Object.keys(body).length > 0,
    'Submit at least one pathway field to update.',
  ),
}).strict();

export const updateFutureCompetencySchema = z.object({
  params: z.object({ key: z.string().trim().min(1).max(80) }).strict(),
  query: emptyQuery,
  body: z.object({
    label: z.string().trim().min(2).max(120),
    description: z.string().trim().min(5).max(500),
    category: z.string().trim().min(2).max(80),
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

function validateOpportunityTemporalRules(body, ctx) {
  if (body.applicationDeadline && body.expiresAt && body.expiresAt < body.applicationDeadline) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expiresAt'],
      message: 'Expiry date must not be earlier than the application deadline.',
    });
  }
  const hasStart = Boolean(body.scheduleStartTime);
  const hasEnd = Boolean(body.scheduleEndTime);
  if (hasStart !== hasEnd) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [hasStart ? 'scheduleEndTime' : 'scheduleStartTime'],
      message: 'Provide both schedule start and end times together.',
    });
  } else if (hasStart && hasEnd && body.scheduleEndTime <= body.scheduleStartTime) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['scheduleEndTime'],
      message: 'Schedule end time must be after the start time.',
    });
  }
}

const opportunityFields = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(1200),
  type: z.enum(['INTERNSHIP', 'PART_TIME_JOB', 'WORKSHOP', 'RESEARCH', 'EXCHANGE', 'SCHOLARSHIP', 'MASTERS', 'PHD', 'COMPETITION']),
  gucRelationship: z.enum(['GUC_OWNED', 'FACULTY_SPONSORED', 'GUC_PARTNER', 'OFFICIALLY_VERIFIED']),
  sourceUrl: httpUrl,
  country: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80).nullable().optional(),
  workMode: z.enum(['ON_SITE', 'HYBRID', 'REMOTE', 'FLEXIBLE']).nullable().optional(),
  stage: z.enum(['DURING_STUDY', 'FINAL_YEAR', 'AFTER_GRADUATION', 'ANY']).default('ANY'),
  fundingType: z.enum(['PAID', 'UNPAID', 'STIPEND', 'FULL_SCHOLARSHIP', 'PARTIAL_SCHOLARSHIP', 'SELF_FUNDED', 'UNSPECIFIED']).default('UNSPECIFIED'),
  entryExpectations: z.string().trim().max(500).nullable().optional(),
  industries: z.array(z.string().trim().min(2).max(80)).max(12).default([]),
  scheduleDays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  scheduleStartTime: timeString,
  scheduleEndTime: timeString,
  applicationDeadline: z.coerce.date().nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  estimatedWeeklyHours: z.number().min(0).max(80).nullable().optional(),
  durationWeeks: z.number().int().min(1).max(52).nullable().optional(),
  scadSource: z.string().trim().max(160).nullable().optional(),
  applicationInstructions: z.string().trim().max(500).nullable().optional(),
  pathwayIds: z.array(objectId).max(12).default([]),
  eligibilityRules: eligibilityRulesSchema.default({}),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
}).strict();

export const createFutureOpportunitySchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: opportunityFields.extend({
    status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  }).strict().superRefine(validateOpportunityTemporalRules),
}).strict();

export const updateFutureOpportunitySchema = z.object({
  params: z.object({ resourceId: objectId }).strict(),
  query: emptyQuery,
  body: opportunityFields.partial().extend({ reverify: z.boolean().optional() }).strict().superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Submit at least one opportunity field to update.' });
    }
    validateOpportunityTemporalRules(body, ctx);
  }),
}).strict();

export const deleteFutureOpportunitySchema = z.object({
  params: z.object({ resourceId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({}).strict(),
}).strict();

const personalEvidenceBody = z.object({
  type: z.enum(['PROJECT', 'CERTIFICATION', 'EXTERNAL_EXPERIENCE']),
  title: z.string().trim().min(3).max(160),
  completedOn: z.coerce.date().nullable().optional(),
  sourceUrl: httpUrl.nullable().optional(),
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
  body: z.object({
    expiresAt: z.coerce.date().nullable().optional(),
    applicationDeadline: z.coerce.date().nullable().optional(),
  }).strict().superRefine((body, ctx) => {
    if (body.applicationDeadline && body.expiresAt && body.expiresAt < body.applicationDeadline) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'Expiry date must not be earlier than the application deadline.',
      });
    }
  }),
}).strict();

export const createCourseCompetencyMapSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({ courseId: objectId, competencyKey: z.string().trim().min(2).max(80) }).strict(),
}).strict();

export const retireMappingSchema = z.object({
  params: z.object({ mappingId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({}).strict(),
}).strict();

export const createMilestoneCompetencyMapSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    milestoneType: z.enum(['BACHELOR_PROJECT', 'ACCEPTED_GRADUATION_PLAN', 'EXIT_EXAM_APPROVED', 'SEMESTER_STANDING']),
    label: z.string().trim().min(3).max(120),
    faculty: z.string().trim().min(2).max(80).default('ALL'),
    competencyKey: z.string().trim().min(2).max(80),
  }).strict(),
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
    status: z.enum(['INTERESTED', 'PREPARING', 'APPLIED_EXTERNALLY', 'INTERVIEWING', 'OFFERED', 'DECLINED', 'CLOSED']).nullable(),
  }).strict(),
}).strict();

export const updatePathwaySharingSchema = z.object({
  params: z.object({ pathwayId: objectId }).strict(),
  query: emptyQuery,
  body: z.object({
    sharedWithAdvisor: z.boolean(),
    preparationGoal: z.string().trim().max(300).optional(),
  }).strict(),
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

export const checkScadInternshipSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    activityKind: z.enum(['PRACTICAL_WORK', 'TRAINING_COURSE', 'TEACHING', 'JOB_SHADOWING', 'LECTURE_BASED']).default('PRACTICAL_WORK'),
    workArrangement: z.enum(['FULL_TIME', 'PART_TIME']).default('FULL_TIME'),
    timing: z.enum(['SUMMER_VACATION', 'PARALLEL_SEMESTER', 'BACHELOR_SEMESTER']).default('SUMMER_VACATION'),
    durationWeeks: z.number().min(1).max(52).nullable().optional(),
    consecutiveHours: z.number().min(1).max(2000).nullable().optional(),
    weeklyHours: z.number().min(1).max(80).nullable().optional(),
    daysPerWeek: z.number().int().min(1).max(7).nullable().optional(),
    hoursPerDay: z.number().min(1).max(16).nullable().optional(),
    isPetroleumEngineering: z.boolean().default(false),
    relatedToField: z.boolean().default(true),
    hasCoursesDuringBachelor: z.boolean().default(false),
  }).strict(),
}).strict();

export const parseScadBookletSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    pdfBase64: z.string().min(20).max(16_000_000).optional(),
    rawText: z.string().min(20).max(1_000_000).optional(),
    bookletName: z.string().trim().min(2).max(160).optional(),
    facultyFilter: z.string().trim().max(40).nullable().optional(),
    maxItems: z.number().int().min(1).max(60).default(25),
    extendPastDeadlinesDays: z.number().int().min(0).max(365).default(60),
  }).strict().refine((body) => Boolean(body.pdfBase64 || body.rawText), {
    message: 'Provide either a PDF file (pdfBase64) or pasted booklet text (rawText).',
  }),
}).strict();

export const importScadOpportunitiesSchema = z.object({
  params: emptyParams,
  query: emptyQuery,
  body: z.object({
    status: z.enum(['DRAFT', 'PUBLISHED']).default('PUBLISHED'),
    pathwayIds: z.array(objectId).max(12).default([]),
    items: z.array(opportunityFields.omit({ status: true }).partial({ gucRelationship: true, country: true, stage: true, fundingType: true, industries: true, scheduleDays: true, pathwayIds: true, eligibilityRules: true })).min(1).max(60),
  }).strict(),
}).strict();
