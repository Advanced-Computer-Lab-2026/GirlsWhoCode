import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ObjectId.");

const emptyObjectSchema = z.object({}).strict();

const preferenceCategories = [
  "PREFERRED_DAYS",
  "AVOIDED_DAYS",
  "PREFERRED_TIME_RANGES",
  "AVOIDED_TIME_RANGES",
  "PREFERRED_GROUPS",
  "DESIRED_DAYS_OFF",
];

const weekdaySchema = z.number().int().min(1).max(7);

const timeRangeSchema = z
  .object({
    startTime: z.number().int().min(0).max(1439),
    endTime: z.number().int().min(1).max(1440),
  })
  .strict()
  .refine((range) => range.endTime > range.startTime, {
    message: "End time must be later than start time.",
    path: ["endTime"],
  });

const preferredGroupSchema = z
  .object({
    courseOfferingId: objectIdSchema,
    groupNumber: z.number().int().positive(),
  })
  .strict();

const getStudentScheduleSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),
    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),
    body: z.object({}).strict(),
  })
  .strict();

const createAdvisingDraftSchema = z.object({
  params: z.object({ studentId: objectIdSchema }).strict(),
  query: emptyObjectSchema,
  body: z.object({ termId: objectIdSchema }).strict(),
}).strict();

const getEligibleSwapGroupsSchema = getStudentScheduleSchema;
const getAdvisingEligibleCoursesSchema = getStudentScheduleSchema;
const selectMandatoryCourseSchema = z.object({
  params: z.object({
    studentId: objectIdSchema,
  }).strict(),

  query: emptyObjectSchema,

  body: z.object({
    termId: objectIdSchema,
    offeringId: objectIdSchema,
  }).strict(),
}).strict();
const addEligibleCourseSchema = z.object({
  params: z.object({ studentId: objectIdSchema }).strict(),
  query: emptyObjectSchema,
  body: z.object({ termId: objectIdSchema, offeringId: objectIdSchema }).strict(),
}).strict();
const removeNonMandatoryCourseSchema = z.object({
  params: z.object({ studentId: objectIdSchema, offeringId: objectIdSchema }).strict(),
  query: emptyObjectSchema,
  body: z.object({ termId: objectIdSchema }).strict(),
}).strict();
const getAdvisingCreditHoursSchema = getStudentScheduleSchema;
const getAdvisingAvailableSlotsSchema = z.object({
  params: z.object({ studentId: objectIdSchema, offeringId: objectIdSchema }).strict(),
  query: z.object({ termId: objectIdSchema }).strict(),
  body: emptyObjectSchema,
}).strict();
const getMandatoryCourseCandidatesSchema = getStudentScheduleSchema;

const getRegisteredCoursesSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),
    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),
    body: z.object({}).strict(),
  })
  .strict();

const getRegisteredCourseDetailsSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
        courseOfferingId: objectIdSchema,
      })
      .strict(),
    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),
    body: z.object({}).strict(),
  })
  .strict();
 const assignStandardScheduleSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),

    query: z.object({}).strict(),

    body: z
      .object({
        termId: objectIdSchema,
        templateId: objectIdSchema,
        mode: z.enum(["assign", "reassign"]).optional(),
        templateUpdatedAt: z.iso.datetime().optional(),
        expectedRevision: z.string().regex(/^[a-fA-F0-9]{24}:\d+$/).optional(),
      })
      .strict()
      .refine(body => (body.mode === "reassign") === Boolean(body.expectedRevision), {
        message: "Reassignment requires the current schedule revision.",
        path: ["expectedRevision"],
      }),
  })
  .strict();

const getStudentPreferencesSchema = z
  .object({
    params: z.object({ studentId: objectIdSchema }).strict(),
    query: z.object({ termId: objectIdSchema }).strict(),
    body: emptyObjectSchema,
  })
  .strict();

const updateStudentPreferencesSchema = z
  .object({
    params: z.object({ studentId: objectIdSchema }).strict(),
    query: emptyObjectSchema,
    body: z
      .object({
        termId: objectIdSchema,
        preferredDays: z.array(weekdaySchema),
        avoidedDays: z.array(weekdaySchema),
        preferredTimeRanges: z.array(timeRangeSchema),
        avoidedTimeRanges: z.array(timeRangeSchema),
        preferredGroups: z.array(preferredGroupSchema),
        desiredDaysOff: z.array(weekdaySchema),
        priorityOrder: z
          .array(z.enum(preferenceCategories))
          .max(preferenceCategories.length)
          .refine((items) => new Set(items).size === items.length, {
            message: "Preference priorities cannot contain duplicates.",
          }),
        note: z.string().max(2000).nullable(),
      })
      .strict(),
  })
  .strict();

export {
  createAdvisingDraftSchema,
  getRegisteredCoursesSchema,
  getRegisteredCourseDetailsSchema,
  getStudentScheduleSchema,
  getEligibleSwapGroupsSchema,
  getMandatoryCourseCandidatesSchema,
  getAdvisingEligibleCoursesSchema,
  selectMandatoryCourseSchema,
  addEligibleCourseSchema,
  removeNonMandatoryCourseSchema,
  getAdvisingCreditHoursSchema,
  getAdvisingAvailableSlotsSchema,
  assignStandardScheduleSchema,
  getStudentPreferencesSchema,
  updateStudentPreferencesSchema,
};