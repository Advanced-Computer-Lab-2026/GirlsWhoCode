
import { z } from "zod";

const objectId = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid student ID.",
);

const query = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.enum(["PROCESSED", "REOPENED"]).optional(),
}).strict();

export const globalScheduleHistorySchema = z.object({
  params: z.object({}).strict(),
  query,
  body: z.object({}).strict(),
}).strict();

export const studentScheduleHistorySchema = z.object({
  params: z.object({
    studentId: objectId,
  }).strict(),
  query,
  body: z.object({}).strict(),
}).strict();
