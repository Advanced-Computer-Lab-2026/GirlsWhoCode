
import { z } from "zod";

const empty = z.object({}).strict();

const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid advisor ID.");


const paginationNumber = (max, fallback) =>
  z.preprocess(
    (value) =>
      value === undefined ? String(fallback) : value,
    z
      .string()
      .regex(/^[1-9]\d*$/, "Must be a positive integer.")
      .transform(Number)
      .pipe(z.number().int().min(1).max(max)),
  );


const pendingWorkQuery = z
  .object({
    studentType: z
      .enum(["NORMAL", "ADVISING"])
      .optional(),

    advisorId: objectId.optional(),

    requestType: z
      .enum([
        "any",
        "group_swap",
        "slot_change",
        "extra_hours",
        "mandatory_course_removal",
        "exit_exam",
      ])
      .optional(),

    page: paginationNumber(1000000, 1),

    pageSize: paginationNumber(100, 20),
  })
  .strict();

export const pendingWorkListSchema = z
  .object({
    params: empty,
    query: pendingWorkQuery,
    body: empty,
  })
  .strict();
