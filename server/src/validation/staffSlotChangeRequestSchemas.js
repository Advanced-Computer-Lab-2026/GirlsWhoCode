import { z } from 'zod';

import { SlotChangeRequest } from '../models/SlotChangeRequest.js';

const empty = z.strictObject({});

const objectId = z.string().regex(
  /^[a-f\d]{24}$/i,
  'Invalid advisor ID.',
);

const calendarDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  }, 'Enter a valid calendar date.');

const statuses =
  SlotChangeRequest.schema.path('status').enumValues;

function positiveInteger(defaultValue, maximum) {
  return z
    .string()
    .regex(/^[1-9]\d*$/, 'Enter a positive whole number.')
    .transform(Number)
    .pipe(
      z.number()
        .int()
        .min(1)
        .max(maximum),
    )
    .default(defaultValue);
}

export const staffSlotChangeRequestListSchema = z.strictObject({
  params: empty,

  query: z.strictObject({
    search: z.string().trim().max(100).optional(),

    status: z.enum(statuses).optional(),

    advisorId: objectId.optional(),

    courseCode: z.string()
      .trim()
      .min(1)
      .max(100)
      .transform((value) =>
        value.toUpperCase().replace(/\s+/g, ''),
      )
      .optional(),

    dateFrom: calendarDate.optional(),
    dateTo: calendarDate.optional(),

    page: positiveInteger(1, Number.MAX_SAFE_INTEGER),
    pageSize: positiveInteger(20, 100),
  }).refine(
    ({ page, pageSize }) =>
      Number.isSafeInteger((page - 1) * pageSize),
    {
      message: 'The requested page is too large.',
      path: ['page'],
    },
  ).refine(
    ({ dateFrom, dateTo }) =>
      !dateFrom || !dateTo || dateFrom <= dateTo,
    {
      message: 'From date must not be after To date.',
      path: ['dateTo'],
    },
  ),

  body: empty,
});
export const staffSlotChangeRequestDetailsSchema = z.strictObject({
  params: z.strictObject({
    requestId: z.string().regex(
      /^[a-f\d]{24}$/i,
      'Invalid request ID.',
    ),
  }),
  query: empty,
  body: empty,
});
const decisionId = z.string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid internal ID.')
  .transform((value) => value.toLowerCase());

const decisionFields = {
  expectedUpdatedAt: z.string().datetime(),
  responseNote: z.string().trim().max(2000).optional(),
};

export const staffSlotChangeDecisionSchema = z.strictObject({
  params: z.strictObject({
    requestId: decisionId,
  }),

  query: empty,

  body: z.discriminatedUnion('decision', [
    z.strictObject({
      ...decisionFields,
      decision: z.literal('APPROVED'),
      replacementSlotId: decisionId,
      expectedScheduleUpdatedAt: z.string().datetime(),
    }),

    z.strictObject({
      ...decisionFields,
      decision: z.literal('REJECTED'),
    }),
  ]),
});