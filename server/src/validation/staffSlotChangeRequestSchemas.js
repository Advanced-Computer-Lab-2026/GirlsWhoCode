import { z } from 'zod';

const empty = z.strictObject({});

function positiveInteger(defaultValue, maximum) {
  return z
    .string()
    .regex(/^[1-9]\d*$/, 'Enter a positive whole number.')
    .transform(Number)
    .pipe(
      z.number()
        .int()
        .min(1)
        .max(maximum)
    )
    .default(defaultValue);
}

export const staffSlotChangeRequestListSchema = z.strictObject({
  params: empty,

    query: z.strictObject({
        search: z.string().trim().max(100).optional(),
        page: positiveInteger(1, Number.MAX_SAFE_INTEGER),
        pageSize: positiveInteger(20, 100),
    }).refine(
    ({ page, pageSize }) =>
      Number.isSafeInteger((page - 1) * pageSize),
    {
      message: 'The requested page is too large.',
      path: ['page'],
    },
  ),

  body: empty,
});