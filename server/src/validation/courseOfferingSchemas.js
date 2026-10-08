import { z } from "zod";

const emptyObjectSchema = z.object({}).strict();

const objectIdSchema = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  "Invalid course offering ID.",
);

const updatePublicationSchema = z
  .object({
    params: z
      .object({
        offeringId: objectIdSchema,
      })
      .strict(),

    query: emptyObjectSchema,

    body: z
      .object({
        isPublished: z.boolean(),
      })
      .strict(),
  })
  .strict();

export { updatePublicationSchema };