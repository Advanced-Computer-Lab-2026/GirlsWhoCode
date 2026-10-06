import { z } from 'zod';

const seasonSchema = z.enum(['WINTER', 'SPRING', 'SUMMER']);
const calendarDateSchema = z.iso.date();

const academicYearSchema = z
    .string()
    .trim()
    .regex(
        /^\d{4}\/\d{4}$/,
        'Academic year must use YYYY/YYYY format.'
    )
    .refine((academicYear) => {
        const [startYear, endYear] = academicYear
            .split('/')
            .map(Number);

        return endYear === startYear + 1;
    }, {
        message:
            'Academic year must contain consecutive years, for example 2026/2027.',
    });

const emptyObjectSchema = z.object({}).strict();

const academicTermFieldsSchema = z
    .object({
        academicYear: academicYearSchema,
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
        params: emptyObjectSchema,
        query: emptyObjectSchema,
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

        query: emptyObjectSchema,

        body: academicTermFieldsSchema
            .partial()
            .refine((body) => Object.keys(body).length > 0, {
                message: 'At least one academic term field must be provided.',
            }),
    })
    .strict();

    const getAcademicTermSchema = z
    .object({
        params: emptyObjectSchema,

        query: z
            .object({
                academicYear: academicYearSchema,
                season: seasonSchema,
            })
            .strict(),

        body: emptyObjectSchema,
    })
    .strict();

export {
    createAcademicTermSchema,
    updateAcademicTermSchema,
    getAcademicTermSchema,
};