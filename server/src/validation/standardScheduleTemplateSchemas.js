import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ObjectId.");

const courseAssignmentSchema = z
  .object({
    courseOfferingId: objectIdSchema,

    assignedSlotIds: z
      .array(objectIdSchema)
      .min(1, "At least one slot must be selected."),
  })
  .strict();

const createStandardScheduleTemplateSchema = z
  .object({
    params: z.object({}).strict(),

    query: z.object({}).strict(),

    body: z
      .object({
        academicTermId: objectIdSchema,

        major: z
          .string()
          .trim()
          .min(1, "Major is required."),

        semester: z
          .number()
          .int()
          .min(1, "Semester must be at least 1."),

        studyGroupNumber: z
          .number()
          .int()
          .min(1, "Study group number must be at least 1."),

        courseAssignments: z
          .array(courseAssignmentSchema)
          .default([]),
      })
      .strict(),
  })
  .strict();

const updateStandardScheduleTemplateSchema = z
  .object({
    params: z
      .object({
        templateId: objectIdSchema,
      })
      .strict(),

    query: z.object({}).strict(),

    body: z
      .object({
        major: z
          .string()
          .trim()
          .min(1, "Major is required."),

        semester: z
          .number()
          .int()
          .min(1, "Semester must be at least 1."),

        studyGroupNumber: z
          .number()
          .int()
          .min(1, "Study group number must be at least 1."),

        courseAssignments: z
          .array(courseAssignmentSchema),
      })
      .strict(),
  })
  .strict();

export {
  createStandardScheduleTemplateSchema,
  updateStandardScheduleTemplateSchema,
};