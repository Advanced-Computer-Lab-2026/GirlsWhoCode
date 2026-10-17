
import { z } from "zod";

const objectId = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid student ID.",
);

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.").refine(
  value => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.",
);

const query = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  dateFrom: calendarDate.optional(),
  dateTo: calendarDate.optional(),
  search: z.string().trim().max(200).optional(),
  action: z.enum(["PROCESSED", "REOPENED"]).optional(),
}).strict().refine(
  value => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo,
  { message: "From date must not be after To date.", path: ["dateTo"] },
);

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
