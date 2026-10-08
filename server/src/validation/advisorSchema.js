import { z } from "zod";

export const lookupAdvisorSchema = z
  .object({
    params: z.object({}).strict(),

    query: z
      .object({
        gucEmail: z.string().email(),
      })
      .strict(),

    body: z.object({}).strict().optional(),
  })
  .strict();

  export const removeAdvisorSchema = z
  .object({
    params: z.object({}).strict(),

    query: z.object({}).strict(),

    body: z
      .object({
        gucEmail: z.string().email(),
      })
      .strict(),
  })
  .strict();
  export const addAdvisorSchema = removeAdvisorSchema;