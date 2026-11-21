
import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/);

const params = z.object({
  studentId: objectId,
}).strict();

export const bachelorProjectOptionsSchema = z.object({
  params,
  query: z.object({
    termId: objectId.optional(),
  }).strict(),
  body: z.object({}).strict(),
}).strict();

export const assignBachelorProjectSchema = z.object({
  params,
  query: z.object({}).strict(),
  body: z.object({
    termId: objectId,

    // Optional for compatibility with older frontend versions.
    // The backend resolves the Bachelor Project automatically.
    projectOfferingId: objectId.optional(),

    requestOptionalCourses: z.boolean().optional(),

    assignedSlotIds: z.array(objectId).default([]),

    additionalCourseOfferingIds: z
      .array(objectId)
      .max(4)
      .default([]),
  }).strict(),
}).strict();
