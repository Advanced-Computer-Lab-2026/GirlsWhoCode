import { z } from "zod";

export const assignAdvisorSchema = z
  .object({
    params: z.object({}).strict(),
    query: z.object({}).strict(),
    body: z
      .object({
        studentGucEmail: z.string().email(),
        advisorGucEmail: z.string().email(),
        action: z.enum(["assign", "reassign"]),
      })
      .strict(),
  })
  .strict();