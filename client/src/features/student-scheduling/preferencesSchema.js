
import { z } from 'zod';

const preferenceCategories = [
  'PREFERRED_DAYS',
  'AVOIDED_DAYS',
  'PREFERRED_TIME_RANGES',
  'AVOIDED_TIME_RANGES',
  'PREFERRED_GROUPS',
  'DESIRED_DAYS_OFF',
];

const daysSchema = z.array(
  z.number().int().min(1).max(7),
);

const timeSchema = z
  .string()
  .regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    'Enter a valid time.',
  );

function toMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

const timeRangeSchema = z
  .object({
    startTime: timeSchema,
    endTime: timeSchema,
  })
  .refine(
    ({ startTime, endTime }) =>
      toMinutes(endTime) > toMinutes(startTime),
    {
      message: 'End time must be later than start time.',
      path: ['endTime'],
    },
  );

const preferredGroupSchema = z.object({
  courseOfferingId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid course offering.'),
  groupNumber: z.number().int().positive(),
});

export const preferencesFormSchema = z.object({
  preferredDays: daysSchema,
  avoidedDays: daysSchema,
  preferredTimeRanges: z.array(timeRangeSchema),
  avoidedTimeRanges: z.array(timeRangeSchema),
  preferredGroups: z.array(preferredGroupSchema),
  desiredDaysOff: daysSchema,
  priorityOrder: z
    .array(z.enum(preferenceCategories))
    .max(preferenceCategories.length)
    .refine(
      (values) => new Set(values).size === values.length,
      'Preference priorities cannot contain duplicates.',
    ),
  note: z.string().max(2000, 'Maximum 2000 characters.'),
});
