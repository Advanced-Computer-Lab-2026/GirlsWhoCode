import { z } from 'zod';
import mongoose from 'mongoose';
import { Schedule } from '../../../../models/Schedule.js';
import { createHash } from 'node:crypto';
import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { readAdvisingDirectory } from '../../../../services/advising-directory/readDirectory.js';
import { readAcademicHistory, readTranscript } from '../../../../services/advising-directory/readAcademicHistory.js';
import { getAdvisingEligibleCourses } from '../../../../services/advisingEligibleCoursesService.js';
import { getAdvisingCreditHours } from '../../../../services/advisingCreditHoursService.js';
import { validateAdvisingDraft } from '../../../../services/advisingDraftValidationService.js';
import { getGraduationPlanContext } from '../../../../services/graduationPlanService.js';
import { getAcademicTermById, getAcademicTerms } from '../../../../services/academicTermService.js';
import { defineTool, toolSuccess, toolFailure, studentSearchSchema, toolContextSchema, ACADEMIC_STAFF_ACTORS } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { ReadToolError, resolveTerm } from './studentScheduleCore.js';
import { planAssignments, lastPlannedTerm } from './detailCards.js';

const validId = id => objectIdSchema.safeParse(id).success;
const fail = (code, message) => { throw new ReadToolError(code, message); };
const json = value => JSON.parse(JSON.stringify(value));
const pick = (value, keys) => Object.fromEntries(keys.map(key => [key, value?.[key] ?? null]));
const digest = (identity, resource, data) => createHash('sha256').update(JSON.stringify({ identity, resource, data })).digest('hex');
const matchView = (row, name) => ({
    studentId: String(row._id), studentNumber: row.studentNumber, fullName: name,
    major: row.major, assignedAdvisorId: row.assignedAdvisorId ? String(row.assignedAdvisorId) : null,
});
async function loadIdentity(id) {
    const user = await User.findById(id).select('role accountStatus advisorMembership').lean();
    if (user?.accountStatus !== 'ACTIVE') return null;
    if (user.role === 'ADVISOR' && user.advisorMembership?.isActive === true) return { id, actor: 'advisor' };
    if (user.role === 'COORDINATOR') return { id, actor: 'coordinator' };
    return null;
}
async function loadStudent(id) {
    return Student.findOne({ _id: id, studentType: 'ADVISING' })
        .select('_id studentType userId studentNumber major assignedAdvisorId faculty currentSemester gpa completedHours academicStanding workflowStatus blockingStep enrollmentStatus')
        .populate('userId', 'fullName').lean();
}
// Find actual editable schedules, not guesses based on workflow labels. The query
// applies the advisor assignment filter before limiting results.
async function findOpenDrafts({ termId, advisorId, limit }) {
    const cast = id => new mongoose.Types.ObjectId(id);
    return Schedule.aggregate([
        { $match: { academicTermId: cast(termId), scheduleType: 'ADVISING', state: 'DRAFT' } },
        { $lookup: { from: Student.collection.name, localField: 'studentId', foreignField: '_id', as: 'student' } },
        { $unwind: '$student' },
        { $match: { 'student.studentType': 'ADVISING', ...(advisorId ? { 'student.assignedAdvisorId': cast(advisorId) } : {}) } },
        { $sort: { studentId: 1 } }, { $limit: limit }, { $project: { _id: 0, studentId: 1 } },
    ]);
}
async function readOpenDraft(studentId, termId) {
    return Boolean(await Schedule.exists({ studentId, academicTermId: termId, scheduleType: 'ADVISING', state: 'DRAFT' }));
}
export const isStaffStudentResource = resource => typeof resource === 'string' &&
    /^(?:mochi-staff-student:(match|draft_match|history|eligible|validation|graduation|profile|navigation|current|directory):(all|[a-f0-9]{24})|mochi-staff-student:directory:all:(assigned|attention):[1-9][0-9]{0,4})$/.test(resource);
const lookupSchema = z.strictObject({ studentId: objectIdSchema.optional(), query: z.string().trim().min(1).max(200).optional(), termId: objectIdSchema.optional(), expectedName: z.string().trim().min(1).max(200).optional() });
const staffSearchSchema = studentSearchSchema.extend({ query: studentSearchSchema.shape.query.optional(), openDraftOnly: z.boolean().default(false), termId: objectIdSchema.optional() });
const directorySchema = z.strictObject({ attentionOnly: z.boolean().default(false), page: z.number().int().min(1).max(10000).default(1) });
const specs = [
    ['profile', 'get_student_academic_profile', 'Read compact academic profile and workflow for an authorized advising student. Provide either university student number/name as query or an internal studentId, not both.'],
    ['current', 'get_student_current_courses', 'Read current or planned courses for an authorized advising student. Provide query (name/student number) or internal studentId; optional termId.'],
    ['directory', 'get_assigned_students', 'Read assigned advising students, workflow status, and blocking steps (advisor only). For students requiring advisor action set attentionOnly true. Page through results using page (10 students per page); total is the count within the selected scope.'],
    ['match', 'find_advising_student', 'Find advising students by name or student number within your authorized scope. To discover students who actually have an open advising draft, use openDraftOnly=true with optional termId and limit; omit query. Results are a bounded list of verified candidates, not a complete count.'],
    ['navigation', 'open_student_academic_records', 'Open the academic records page of one named/identified authorized advising student. Use this for student-specific navigation, not the generic student directory.'],
    ['history', 'get_student_academic_records', 'Read academic records, standing, and transcript for an authorized advising student.'],
    ['eligible', 'get_student_eligible_courses', 'Read eligible additional courses and credit-hour allowance for an open advising draft. If the draft is missing or closed, report that state; never imply a draft is editable. Optional termId defaults to active term.'],
    ['validation', 'validate_student_schedule', 'Read existing validation issues for an open advising draft without modifying the schedule. Optional termId defaults to active term. If no editable draft exists, explain that limitation.'],
    ['graduation', 'get_student_graduation_plan', 'Read authorized graduation plan, remaining courses and planning terms.'],
];
export function createStaffStudentTools({
    resolveIdentity = loadIdentity, readStudent = loadStudent, searchDirectory = readAdvisingDirectory,
    readHistory = readAcademicHistory, readYear = readTranscript, readEligible = getAdvisingEligibleCourses,
    readCreditHours = getAdvisingCreditHours, findDrafts = findOpenDrafts, hasOpenDraft = readOpenDraft, validateDraft = validateAdvisingDraft, readPlan = getGraduationPlanContext,
    getTerm = getAcademicTermById, listTerms = getAcademicTerms, now = () => new Date(),
} = {}) {
    async function authorize(context) {
        const identity = await resolveIdentity(context.id);
        if (!identity || identity.id !== context.id || identity.actor !== context.actor ||
            !ACADEMIC_STAFF_ACTORS.includes(identity.actor)) fail('FORBIDDEN', 'Active academic staff required.');
        return identity;
    }
    async function owned(identity, studentId) {
        const student = await readStudent(studentId);
        if (!student || String(student._id) !== studentId || student.studentType !== 'ADVISING' ||
            (identity.actor === 'advisor' && String(student.assignedAdvisorId) !== identity.id)) {
            fail('FORBIDDEN', 'This advising student is outside your authorized scope.');
        }
        return student;
    }
    async function load(identity, kind, studentId, termId, directoryOptions = {}) {
        if (kind === 'directory') {
            if (identity.actor !== 'advisor' || studentId !== identity.id) fail('FORBIDDEN', 'Advisor scope required.');
            const { attentionOnly, page } = directorySchema.parse(directoryOptions);
            const raw = await searchDirectory({ advisorId: identity.id, attentionOnly, page, pageSize: 10 });
            if (!Number.isSafeInteger(raw?.meta?.total) || raw.meta.total < raw.data.length) fail('INTERNAL_ERROR', 'Invalid directory result.');
            const toStudent = row => {
                if (!validId(String(row._id)) || String(row.assignedAdvisorId) !== identity.id) fail('FORBIDDEN', 'Assigned student scope changed.');
                return { ...matchView(row, row.studentUser?.fullName ?? row.userId?.fullName ?? null),
                    workflowStatus: row.workflowStatus ?? null, blockingStep: row.blockingStep ?? null };
            };
            const students = raw.data.map(toStudent);
            await authorize(identity);
            const snapshot = json({ total: raw.meta.total, students, scope: attentionOnly ? 'advisor-action-required' : 'assigned-students',
                page, pageSize: 10, totalPages: Math.ceil(raw.meta.total / 10), truncated: raw.meta.total > students.length });
            const resource = `mochi-staff-student:directory:all:${attentionOnly ? 'attention' : 'assigned'}:${page}`;
            return { snapshot, reference: { resource, recordId: identity.id, permission: digest(identity, resource, snapshot) } };
        }
        const student = await owned(identity, studentId);
        const term = termId || ['eligible', 'validation', 'current', 'draft_match'].includes(kind)
            ? await resolveTerm(termId, { getTerm, listTerms, now }) : null;
        let data;
        if (['match', 'navigation', 'draft_match'].includes(kind)) {
            if (kind === 'draft_match' && !await hasOpenDraft(studentId, term.id)) fail('DRAFT_NOT_EDITABLE', 'The advising draft is no longer open.');
            data = { ...matchView(student, student.userId?.fullName ?? null), ...(kind === 'draft_match' ? { scheduleState: 'DRAFT' } : {}) };
        } else if (kind === 'profile') {
            data = { ...matchView(student, student.userId?.fullName ?? null), ...pick(student, ['faculty', 'currentSemester', 'gpa', 'completedHours', 'academicStanding', 'workflowStatus', 'blockingStep', 'enrollmentStatus']), gpaComparison: 'lower_is_better' };
        } else if (kind === 'current') {
            const raw = await readHistory(studentId, term?.id, { includePlannedCourses: true });
            if (raw?.studentId !== studentId) fail('NOT_FOUND', 'Current courses unavailable.');
            const courses = raw.plannedCourses ?? raw.currentCourses;
            if (!Array.isArray(courses)) fail('NOT_FOUND', 'Current courses unavailable.');
            data = { studentNumber: raw.studentNumber, fullName: raw.fullName ?? student.userId?.fullName ?? null, scheduleState: raw.scheduleState ?? null,
                courses: courses.map(c => pick(c, ['courseCode', 'name', 'creditHours'])), selectedTermId: raw.selectedTermId ?? null };
        } else if (kind === 'history') {
            const raw = await readHistory(studentId, term?.id);
            if (!raw || raw.studentId !== studentId) fail('NOT_FOUND', 'Academic records unavailable.');
            const years = term ? [term.academicYear].filter(y => raw.availableYears.includes(y)) : raw.availableYears;
            if (years.length > 20) fail('RESULT_TOO_LARGE', 'Select a specific academic term.');
            const transcripts = await Promise.all(years.map(year => readYear(studentId, year)));
            if (transcripts.some(t => !t || t.studentNumber !== raw.studentNumber)) fail('NOT_FOUND', 'Transcript unavailable.');
            data = { ...pick(raw, ['studentNumber', 'fullName', 'major', 'faculty', 'currentSemester', 'gpa',
                'completedHours', 'academicStanding', 'completedCourses', 'currentCourses', 'remainingCourses', 'scheduleState', 'selectedTermId']),
                transcripts: transcripts.map(t => pick(t, ['academicYear', 'results'])), transcriptScope: term ? 'academic year of selected term' : 'all recorded years' };
        } else if (kind === 'eligible') {
            const raw = await readEligible({ studentId, termId: term.id });
            if (raw.studentId !== studentId || raw.termId !== term.id) fail('FORBIDDEN', 'Eligibility unavailable.');
            data = { courses: raw.courses, creditHours: await readCreditHours({ studentId, termId: term.id }),
                eligibilityBasis: 'Published offerings satisfying curriculum, semester, prerequisite and group rules; excludes mandatory and already selected courses. Check credit limits and slot availability before adding.' };
        } else if (kind === 'validation') {
            const raw = await validateDraft({ studentId, termId: term.id, actor: identity.actor, userId: identity.id });
            if (raw.studentId !== studentId || raw.termId !== term.id) fail('FORBIDDEN', 'Validation unavailable.');
            data = raw;
        } else if (kind === 'graduation') {
            const raw = await readPlan(studentId, identity.id, identity.actor);
            if (String(raw.student?._id) !== studentId) fail('FORBIDDEN', 'Graduation context unavailable.');
            const p = raw.plan;
            const visible = p && (['SUBMITTED', 'ACCEPTED'].includes(p.status) ||
                (p.status === 'DRAFT' && identity.actor === 'advisor' &&
                    String(p.createdByAdvisorId?._id ?? p.createdByAdvisorId) === identity.id));
            data = { ...pick(raw, ['allowance', 'remainingCourses', 'upcomingTerms', 'exitExamEligibility']),
                plan: visible ? { id: String(p._id), status: p.status, updatedAt: p.updatedAt,
                    courseAssignments: planAssignments(p.courseAssignments, raw.upcomingTerms, term?.id),
                    lastPlannedTerm: lastPlannedTerm(planAssignments(p.courseAssignments, raw.upcomingTerms)), graduationDateConfirmed: false } : null };
        }
        await owned(identity, studentId);
        await authorize(identity);
        const snapshot = json({ ...data, studentId, term });
        const resource = 'mochi-staff-student:' + kind + ':' + (term?.id ?? 'all');
        return { snapshot, reference: { resource, recordId: studentId, permission: digest(identity, resource, snapshot) } };
    }
    const tools = specs.map(([kind, name, description]) => {
        const schema = kind === 'match' ? staffSearchSchema : kind === 'directory' ? directorySchema : lookupSchema;
        return defineTool({ name, description: ['match', 'directory'].includes(kind) ? description : `${description} Supply a student number/name in query or a verified studentId; exactly one is required.`, kind: 'read', allowedActors: kind === 'directory' ? ['advisor'] : [...ACADEMIC_STAFF_ACTORS], inputSchema: schema,
            async execute(args, context, { signal } = {}) {
                try {
                    const input = schema.safeParse(args), auth = toolContextSchema.safeParse(context);
                    if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid arguments.');
                    if (!auth.success) return toolFailure('FORBIDDEN', 'Authenticated context required.');
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                    const identity = await authorize(auth.data);
                    let data, references;
                    if (kind === 'match' && input.data.openDraftOnly) {
                        if (input.data.query) return toolFailure('VALIDATION_ERROR', 'Omit the name query when discovering open drafts.');
                        const term = await resolveTerm(input.data.termId, { getTerm, listTerms, now });
                        const candidates = await findDrafts({ termId: term.id, ...(identity.actor === 'advisor' ? { advisorId: identity.id } : {}), limit: input.data.limit });
                        if (!Array.isArray(candidates) || candidates.length > input.data.limit) return toolFailure('INTERNAL_ERROR', 'Invalid draft lookup result.');
                        if (!candidates.length) return toolFailure('NO_OPEN_ADVISING_DRAFTS', 'No open draft found within the authorized scope.');
                        const records = await Promise.all(candidates.map(row => load(identity, 'draft_match', String(row.studentId), term.id)));
                        data = { term, matches: records.map(r => r.snapshot), returnedCount: records.length, scope: 'bounded verified open advising draft candidates; not a complete count' };
                        references = records.map(r => r.reference);
                    } else if (kind === 'match') {
                        if (!input.data.query || input.data.termId) return toolFailure('VALIDATION_ERROR', 'Provide a name or number, or use openDraftOnly for term-specific discovery.');
                        const raw = await searchDirectory({ search: input.data.query, page: 1, pageSize: input.data.limit,
                            ...(identity.actor === 'advisor' ? { advisorId: identity.id } : {}) });
                        const records = await Promise.all(raw.data.map(row => load(identity, kind, String(row._id))));
                        data = { matches: records.map(r => r.snapshot), returnedCount: records.length };
                        references = records.map(r => r.reference);
                    } else {
                        let studentId = kind === 'directory' ? identity.id : input.data.studentId;
                        if (kind !== 'directory') {
                            if (Boolean(studentId) === Boolean(input.data.query)) return toolFailure('VALIDATION_ERROR', 'Provide exactly one student identifier.');
                            if (input.data.query) {
                                const raw = await searchDirectory({ search: input.data.query, page: 1, pageSize: 2,
                                    ...(identity.actor === 'advisor' ? { advisorId: identity.id } : {}) });
                                if (raw.meta.total !== 1 || raw.data.length !== 1) return toolFailure('STUDENT_SELECTION_REQUIRED', 'Provide a unique assigned student number or name.');
                                studentId = String(raw.data[0]._id);
                            }
                            if (input.data.expectedName) {
                                const student = await owned(identity, studentId);
                                const normalize = name => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
                                if (normalize(student.userId?.fullName) !== normalize(input.data.expectedName)) return toolFailure('STUDENT_SELECTION_REQUIRED', 'The name and student number do not identify the same student.');
                            }
                        }
                        const directoryOptions = kind === 'directory' ? input.data : undefined;
                        const result = await load(identity, kind, studentId, input.data.termId, directoryOptions);
                        const latest = await load(identity, kind, studentId, result.snapshot.term?.id, directoryOptions);
                        if (latest.reference.permission !== result.reference.permission) return toolFailure('ACADEMIC_DATA_CHANGED', 'Records changed; ask again.');
                        data = result.snapshot;
                        references = [result.reference];
                    }
                    await authorize(identity);
                    if (kind !== 'directory') for (const reference of references) {
                        await owned(identity, reference.recordId);
                        if (input.data.openDraftOnly && !await hasOpenDraft(reference.recordId, data.term.id)) return toolFailure('ACADEMIC_DATA_CHANGED', 'An open draft changed during discovery.');
                    }
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                    // Empty searches disclose no student record. Nonempty searches carry a reference per match.
                    const output = toolSuccess({ ...data, provenance: references.length ?
                        { kind: 'protected', references } : { kind: 'public' } }, { cards: !['match','directory'].includes(kind) ? [{
                        type: 'statistics', title: `${String(data.fullName ?? 'Student').slice(0, 160)} — academic records`, data: { metrics: [
                            ...(kind === 'profile' ? [{ label: 'Cumulative GPA', value: data.gpa }, { label: 'Completed credit hours', value: data.completedHours }] : []),
                            ...(kind === 'eligible' && Array.isArray(data.courses) ? [{ label: 'Eligible additional courses', value: data.courses.length }] : []),
                            ...(kind === 'validation' && Array.isArray(data.issues) ? [{ label: 'Validation issues', value: data.issues.length }] : []),
                        ].filter(m => typeof m.value === 'number' && Number.isFinite(m.value) && m.value >= 0) },
                        navigation: { target: 'STUDENT_ACADEMIC_RECORDS', params: { studentId: data.studentId } },
                    }] : [] });
                    if (Buffer.byteLength(JSON.stringify(output)) > 24 * 1024) return toolFailure('RESULT_TOO_LARGE', 'Narrow the academic query.');
                    return output;
                } catch (error) {
                    if (error instanceof ReadToolError) return toolFailure(error.code, error.message);
                    const safe = ['ADVISING_DRAFT_REQUIRED', 'DRAFT_NOT_EDITABLE', 'STUDENT_NOT_FOUND', 'TERM_NOT_FOUND', 'ACADEMIC_DATA_INCOMPLETE'];
                    return safe.includes(error?.code) ? toolFailure(error.code, 'Academic data unavailable in the current state.')
                        : toolFailure('INTERNAL_ERROR', 'Academic data could not be retrieved.');
                }
            },
        });
    });
    async function revalidatePermission({ ownerId, reference } = {}) {
        try {
            if (!validId(ownerId) || !validId(reference?.recordId) || !isStaffStudentResource(reference.resource) ||
                !/^[a-f0-9]{64}$/.test(reference.permission)) return false;
            const identity = await resolveIdentity(ownerId);
            if (!identity || identity.id !== ownerId) return false;
            await authorize(identity);
            const [, kind, term, scope, page] = reference.resource.split(':');
            const directoryOptions = kind === 'directory' && scope ? { attentionOnly: scope === 'attention', page: Number(page) } : undefined;
            const result = await load(identity, kind, reference.recordId, term === 'all' ? undefined : term, directoryOptions);
            return result.reference.resource === reference.resource && result.reference.permission === reference.permission;
        } catch { return false; }
    }
    return { tools, revalidatePermission };
}
const runtime = createStaffStudentTools();
export const staffStudentTools = runtime.tools;
export const revalidateStaffStudentPermission = runtime.revalidatePermission;
