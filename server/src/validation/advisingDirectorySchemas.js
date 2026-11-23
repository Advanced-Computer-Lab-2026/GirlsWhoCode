import { z } from 'zod';
import { Student } from '../models/Student.js';

export const directoryStatuses = Student.schema.path('workflowStatus').enumValues.filter((value) => !value.startsWith('swap_') && value !== 'schedule_assigned');
export const directoryReasons = Student.schema.path('advisingReason').enumValues.filter((value) => typeof value === 'string');
export const directoryPendingRequestTypes = ['slot_change', 'extra_hours', 'mandatory_course_removal', 'exit_exam', 'any'];
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid internal ID.');
const integer = (max, fallback) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().min(1).max(max)).default(String(fallback)).transform(Number);
const empty = z.object({}).strict();
export const directoryQuery = z.object({
    search: z.string().trim().max(200).optional(),
    advisorId: objectId.optional(), major: z.string().trim().min(1).max(100).optional(),
    advisingReason: z.enum(directoryReasons.map((value) => value.toLowerCase())).optional(),
    scheduleStatus: z.enum(directoryStatuses).optional(),
    pendingRequestType: z.enum(directoryPendingRequestTypes).optional(),
    sort: z.enum(['student-number', 'name-asc', 'name-desc']).optional(),
    scope: z.enum(['mine', 'all']).optional(),
    page: integer(1000000, 1), pageSize: integer(100, 20),
}).strict();
export const advisorAttentionSchema = z.object({
    body: empty, params: empty,
    query: z.object({ page: integer(1000000, 1) }).strict(),
}).strict();
export const directoryListSchema = z.object({ body: empty, params: empty, query: directoryQuery }).strict();
export const directoryDetailsSchema = z.object({ body: empty, params: z.object({ studentId: objectId }).strict(), query: empty }).strict();
export const directoryOptionsSchema = z.object({ body: empty, params: empty, query: empty }).strict();

const academicYearPattern = /^\d{4}\/\d{4}$/;
export const academicHistorySchema = z.object({
    body: empty,
    params: z.object({ studentId: z.union([objectId, z.literal('me')]) }).strict(),
    query: z.object({ termId: objectId.optional(), overview: z.enum(['true']).optional() }).strict(),
}).strict();
export const transcriptSchema = z.object({
    body: empty,
    params: z.object({ studentId: z.union([objectId, z.literal('me')]) }).strict(),
    query: z.object({
        academicYear: z.string().trim().regex(academicYearPattern, 'Academic year must use YYYY/YYYY format.').refine((year) => Number(year.slice(5)) === Number(year.slice(0, 4)) + 1, 'Academic years must be consecutive.'),
    }).strict(),
}).strict();
