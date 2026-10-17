import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ObjectId.");

const createSwapRequestSchema = z
  .object({
    params: z.object({}).strict(),
    query: z.object({}).strict(),
    body: z
      .object({
        termId: objectIdSchema,
        desiredTemplateIds: z
          .array(objectIdSchema)
          .min(
            1,
            "At least one desired destination group must be selected.",
          ),
      })
      .strict(),
  })
  .strict();

const listEligibleSwapRequestsSchema = z
  .object({
    params: z.object({}).strict(),
    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),
    body: z.object({}).strict(),
  })
  .strict();

const completeSwapRequestSchema = z
  .object({
    params: z
      .object({
        requestId: objectIdSchema,
      })
      .strict(),
    query: z.object({}).strict(),
    body: z.object({}).strict(),
  })
  .strict();
  const listMySwapRequestsSchema = z
  .object({
    params: z.object({}).strict(),
    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),
    body: z.object({}).strict(),
  })
  .strict();

export {
  createSwapRequestSchema,
  listEligibleSwapRequestsSchema,
  completeSwapRequestSchema,
  listMySwapRequestsSchema,
};