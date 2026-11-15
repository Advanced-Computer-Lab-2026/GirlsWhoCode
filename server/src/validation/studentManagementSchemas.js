import { z } from 'zod';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';

const objectId = z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'Invalid internal ID.');

const empty = z.object({}).strict();

const integer = (max, fallback) =>
    z
        .string()
        .regex(/^[1-9]\d*$/)
        .transform(Number)
        .pipe(z.number().int().min(1).max(max))
        .default(String(fallback))
        .transform(Number);

export const studentTypes =
    Student.schema.path('studentType').enumValues;

export const academicStandings =
    Student.schema.path('academicStanding').enumValues;

export const workflowStatuses =
    Student.schema.path('workflowStatus').enumValues;

export const accountStatuses =
    User.schema.path('accountStatus').enumValues.map((value) =>
        value.toLowerCase()
    );

export const studentDirectoryQuery = z
    .object({
        search: z
            .string()
            .trim()
            .max(200)
            .optional(),

        studentType: z
            .enum(studentTypes)
            .optional(),

        advisorId: objectId.optional(),

        major: z
            .string()
            .trim()
            .min(1)
            .max(100)
            .optional(),

        currentSemester: z
            .string()
            .regex(/^[1-9]\d*$/)
            .transform(Number)
            .pipe(z.number().int().min(1))
            .optional(),

        academicStanding: z
            .enum(academicStandings)
            .optional(),

        workflowStatus: z
            .enum(workflowStatuses)
            .optional(),

        blockingStep: z
            .string()
            .trim()
            .min(1)
            .max(100)
            .optional(),

        accountStatus: z
            .enum(accountStatuses)
            .optional(),

        sort: z.enum(['student-number', 'name-asc', 'name-desc']).optional(),

        page: integer(1000000, 1),

        pageSize: integer(100, 20),
    })
    .strict();

export const studentDirectoryListSchema = z
    .object({
        body: empty,
        params: empty,
        query: studentDirectoryQuery,
    })
    .strict();

export const studentDetailsSchema = z
    .object({
        body: empty,
        params: z
            .object({
                studentId: objectId,
            })
            .strict(),
        query: empty,
    })
    .strict();

export const studentDirectoryOptionsSchema = z
    .object({
        body: empty,
        params: empty,
        query: empty,
    })
    .strict();