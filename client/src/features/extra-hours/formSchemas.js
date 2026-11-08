import { z } from 'zod';

export const extraHoursFormSchema = z.object({ courses: z.record(z.discriminatedUnion('selected', [
  // Disabled, deselected rows must not block a different selected course.
  z.object({ selected: z.literal(false) }),
  z.object({ selected: z.literal(true), hours: z.coerce.number().positive('Provide positive hours.').max(34, 'Use at most 34 hours.') }),
])) }).refine(value => Object.values(value.courses).some(course => course.selected), { message: 'Select at least one course.', path: ['root'] });

export const decisionFormSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  responseNote: z.string().trim().min(1, 'Provide a response note.').max(2000, 'Use at most 2,000 characters.'),
});
