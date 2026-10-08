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
const listCourseOfferingsSchema = z
  .object({
    params: z.object({}).strict(),

    query: z
      .object({
        termId: objectIdSchema,

        page: z.coerce
          .number()
          .int()
          .min(1)
          .default(1),

        pageSize: z.coerce
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20),
      })
      .strict(),

    body: z.object({}).strict(),
  })
  .strict();
export {
  updatePublicationSchema,
  listCourseOfferingsSchema,
};