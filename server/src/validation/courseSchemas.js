import { z } from 'zod';

const emptyObjectSchema = z.object({}).strict();

const objectIdSchema = z.string().regex(
    /^[0-9a-fA-F]{24}$/,
    'Invalid course ID.'
);

const courseTypeSchema = z.enum(['CORE', 'ELECTIVE', 'HUMA']);
const seasonSchema = z.enum(['WINTER', 'SPRING', 'SUMMER']);

const curriculumPlacementSchema = z.object({
    faculty: z.string().trim().min(1),
    major: z.string().trim().min(1),
    recommendedSemester: z.number().int().min(1).optional(),
}).strict();

const courseFieldsSchema = z.object({
    courseCode: z.string().trim().min(1),
    name: z.string().trim().min(1),
    creditHours: z.number().min(0),
    courseType: courseTypeSchema,

    curriculumPlacements: z.array(curriculumPlacementSchema).min(1),

    offeringSeasons: z.array(seasonSchema).min(1),

    prerequisites: z.array(z.string().trim().min(1)),
}).strict();

const createCourseSchema = z.object({
    params: emptyObjectSchema,
    query: emptyObjectSchema,

    body: courseFieldsSchema.extend({
        prerequisites: z.array(z.string().trim().min(1)).default([]),
    }),
}).strict();

const getCoursesSchema = z.object({
    params: emptyObjectSchema,

    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
    }).strict(),

    body: emptyObjectSchema,
}).strict();

const getCourseSchema = z.object({
    params: z.object({
        courseId: objectIdSchema,
    }).strict(),

    query: emptyObjectSchema,
    body: emptyObjectSchema,
}).strict();

const updateCourseSchema = z.object({
    params: z.object({
        courseId: objectIdSchema,
    }).strict(),

    query: emptyObjectSchema,

    body: courseFieldsSchema.partial().refine(
        (body) => Object.keys(body).length > 0,
        {
            message: 'At least one course field must be provided.',
        }
    ),
}).strict();

const deleteCourseSchema = z.object({
    params: z.object({
        courseId: objectIdSchema,
    }).strict(),

    query: emptyObjectSchema,
    body: emptyObjectSchema,
}).strict();

export {
    createCourseSchema,
    getCoursesSchema,
    getCourseSchema,
    updateCourseSchema,
    deleteCourseSchema,
};