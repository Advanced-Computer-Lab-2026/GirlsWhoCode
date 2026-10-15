import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/);

const params = z.object({
  studentId: objectId,
}).strict();

export const bachelorProjectOptionsSchema = z.object({
  params,
  query: z.object({ termId: objectId.optional() }).strict(),
  body: z.object({}).strict(),
}).strict();

export const assignBachelorProjectSchema = z.object({
  params,
  query: z.object({}).strict(),
  body: z.object({
    termId: objectId,
    projectOfferingId: objectId,
    assignedSlotIds: z.array(objectId).default([]),
    additionalCourseOfferingIds: z.array(objectId).max(4).default([]),
  }).strict(),
}).strict();