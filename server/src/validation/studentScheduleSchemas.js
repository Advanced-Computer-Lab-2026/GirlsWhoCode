import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ObjectId.");
const getStudentScheduleSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),

    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),

    body: z.object({}).strict(),
  })
  .strict();

  const getEligibleSwapGroupsSchema = getStudentScheduleSchema;
  const getMandatoryCourseCandidatesSchema = getStudentScheduleSchema;
const getRegisteredCoursesSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),

    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),

    body: z.object({}).strict(),
  })
  .strict();

const getRegisteredCourseDetailsSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
        courseOfferingId: objectIdSchema,
      })
      .strict(),

    query: z
      .object({
        termId: objectIdSchema,
      })
      .strict(),

    body: z.object({}).strict(),
  })
  .strict();
 const assignStandardScheduleSchema = z
  .object({
    params: z
      .object({
        studentId: objectIdSchema,
      })
      .strict(),

    query: z.object({}).strict(),

    body: z
      .object({
        termId: objectIdSchema,
        templateId: objectIdSchema,
      })
      .strict(),
  })
  .strict();
export {
  getRegisteredCoursesSchema,
  getRegisteredCourseDetailsSchema,
  getStudentScheduleSchema,
  getEligibleSwapGroupsSchema,
  getMandatoryCourseCandidatesSchema,
  assignStandardScheduleSchema,
};