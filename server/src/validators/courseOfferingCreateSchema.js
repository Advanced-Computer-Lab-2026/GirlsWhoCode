import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Use a Mongo ObjectId.');
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm in Africa/Cairo.');

const slot = z.strictObject({
  type: z.enum(['LECTURE', 'TUTORIAL', 'LAB']),
  groupNumber: z.number().int().min(1),
  instructorIds: z.array(objectId).min(1),
  day: z.number().int().min(1).max(7),
  startTime: time,
  endTime: time,
  room: z.string().trim().min(1),
  maximumCapacity: z.number().int().min(0),
}).superRefine((value, context) => {
  if (value.startTime >= value.endTime) {
    context.addIssue({ code: 'custom', path: ['endTime'], message: 'End time must be after start time.' });
  }
  if (new Set(value.instructorIds.map((id) => id.toLowerCase())).size !== value.instructorIds.length) {
    context.addIssue({ code: 'custom', path: ['instructorIds'], message: 'Do not repeat an instructor in a slot.' });
  }
});

export const courseOfferingCreateSchema = z.strictObject({
  courseId: objectId,
  termId: objectId,
  eligibleGroups: z.array(z.strictObject({
    major: z.string().trim().min(1),
    semester: z.number().int().min(1),
  })).min(1),
  isPublished: z.boolean().default(false),
  slots: z.array(slot).min(1),
});

export function validateCourseOfferingCreate(req, res, next) {
  const result = courseOfferingCreateSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: {
      code: 'VALIDATION_ERROR',
      message: 'Check the submitted fields.',
      details: result.error.issues.map((issue) => ({
        field: ['body', ...issue.path].join('.'), message: issue.message,
      })),
    } });
  }
  // This endpoint accepts no query or route parameters.
  if (Object.keys(req.query).length) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'This endpoint accepts no query parameters.' } });
  }
  req.validated = { body: result.data };
  return next();
}
