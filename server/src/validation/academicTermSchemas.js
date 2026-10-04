import { z } from 'zod';

const seasonSchema = z.enum(['WINTER', 'SPRING', 'SUMMER']);

const calendarDateSchema = z.iso.date();

const academicTermFieldsSchema = z
    .object({
        academicYear: z.string().trim().min(1),
        season: seasonSchema,

        registrationStartDate: calendarDateSchema,
        registrationEndDate: calendarDateSchema,

        termStartDate: calendarDateSchema,
        termEndDate: calendarDateSchema,

        teachingStartDate: calendarDateSchema,
        teachingEndDate: calendarDateSchema,

        advisingDeadline: calendarDateSchema,
        wholeScheduleSwapDeadline: calendarDateSchema,
    })
    .strict();

const createAcademicTermSchema = z
    .object({
        body: academicTermFieldsSchema,
    })
    .strict();

const updateAcademicTermSchema = z
    .object({
        params: z
            .object({
                termId: z
                    .string()
                    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid academic term ID.'),
            })
            .strict(),

        body: academicTermFieldsSchema
            .partial()
            .refine((body) => Object.keys(body).length > 0, {
                message: 'At least one academic term field must be provided.',
            }),
    })
    .strict();

export {
    createAcademicTermSchema,
    updateAcademicTermSchema,
};