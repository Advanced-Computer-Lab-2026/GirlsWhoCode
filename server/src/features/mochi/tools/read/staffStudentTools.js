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
import { defineTool, toolSuccess, toolFailure, studentInputSchema, studentSearchSchema, toolContextSchema, ACADEMIC_STAFF_ACTORS } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { ReadToolError, resolveTerm } from './studentScheduleCore.js';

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
        .select('_id studentType userId studentNumber major assignedAdvisorId')
        .populate('userId', 'fullName').lean();
}
export const isStaffStudentResource = resource => typeof resource === 'string' &&
    /^mochi-staff-student:(match|history|eligible|validation|graduation):(all|[a-f0-9]{24})$/.test(resource);
const specs = [
    ['match', 'find_advising_student', 'Find advising students by name or student number within your authorized scope.'],
    ['history', 'get_student_academic_records', 'Read academic records, standing, and transcript for an authorized advising student.'],
    ['eligible', 'get_student_eligible_courses', 'Read eligible additional courses for an open draft and available credit-hour information; eligibility is not a guarantee of slot availability.'],
    ['validation', 'validate_student_schedule', 'Read existing draft validation issues without modifying the schedule.'],
    ['graduation', 'get_student_graduation_plan', 'Read authorized graduation plan, remaining courses and planning terms.'],
];
export function createStaffStudentTools({
    resolveIdentity = loadIdentity, readStudent = loadStudent, searchDirectory = readAdvisingDirectory,
    readHistory = readAcademicHistory, readYear = readTranscript, readEligible = getAdvisingEligibleCourses,
    readCreditHours = getAdvisingCreditHours, validateDraft = validateAdvisingDraft, readPlan = getGraduationPlanContext,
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
    async function load(identity, kind, studentId, termId) {
        const student = await owned(identity, studentId);
        const term = termId || ['eligible', 'validation'].includes(kind)
            ? await resolveTerm(termId, { getTerm, listTerms, now }) : null;
        let data;
        if (kind === 'match') {
            data = matchView(student, student.userId?.fullName ?? null);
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
                    courseAssignments: p.courseAssignments.filter(a => !term ||
                        String(a.targetAcademicTermId?._id ?? a.targetAcademicTermId) === term.id).map(a => ({
                        courseId: String(a.courseId?._id ?? a.courseId), courseCode: a.courseId?.courseCode,
                        name: a.courseId?.name, creditHours: a.courseId?.creditHours, fulfillmentType: a.fulfillmentType,
                        targetAcademicTermId: String(a.targetAcademicTermId?._id ?? a.targetAcademicTermId),
                        exitExamRequestId: a.exitExamRequestId ? String(a.exitExamRequestId) : null,
                    })) } : null };
        }
        await owned(identity, studentId);
        await authorize(identity);
        const snapshot = json({ ...data, studentId, term });
        const resource = 'mochi-staff-student:' + kind + ':' + (term?.id ?? 'all');
        return { snapshot, reference: { resource, recordId: studentId, permission: digest(identity, resource, snapshot) } };
    }
    const tools = specs.map(([kind, name, description]) => {
        const schema = kind === 'match' ? studentSearchSchema : studentInputSchema;
        return defineTool({ name, description, kind: 'read', allowedActors: [...ACADEMIC_STAFF_ACTORS], inputSchema: schema,
            async execute(args, context, { signal } = {}) {
                try {
                    const input = schema.safeParse(args), auth = toolContextSchema.safeParse(context);
                    if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid arguments.');
                    if (!auth.success) return toolFailure('FORBIDDEN', 'Authenticated context required.');
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                    const identity = await authorize(auth.data);
                    let data, references;
                    if (kind === 'match') {
                        const raw = await searchDirectory({ search: input.data.query, page: 1, pageSize: input.data.limit,
                            ...(identity.actor === 'advisor' ? { advisorId: identity.id } : {}) });
                        const records = await Promise.all(raw.data.map(row => load(identity, kind, String(row._id))));
                        data = { matches: records.map(r => r.snapshot), returnedCount: records.length };
                        references = records.map(r => r.reference);
                    } else {
                        const result = await load(identity, kind, input.data.studentId, input.data.termId);
                        const latest = await load(identity, kind, input.data.studentId, result.snapshot.term?.id);
                        if (latest.reference.permission !== result.reference.permission) return toolFailure('ACADEMIC_DATA_CHANGED', 'Records changed; ask again.');
                        data = result.snapshot;
                        references = [result.reference];
                    }
                    await authorize(identity);
                    for (const reference of references) await owned(identity, reference.recordId);
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool cancelled.');
                    // Empty searches disclose no student record. Nonempty searches carry a reference per match.
                    const output = toolSuccess({ ...data, provenance: references.length ?
                        { kind: 'protected', references } : { kind: 'public' } });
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
            const [, kind, term] = reference.resource.split(':');
            const result = await load(identity, kind, reference.recordId, term === 'all' ? undefined : term);
            return result.reference.resource === reference.resource && result.reference.permission === reference.permission;
        } catch { return false; }
    }
    return { tools, revalidatePermission };
}
const runtime = createStaffStudentTools();
export const staffStudentTools = runtime.tools;
export const revalidateStaffStudentPermission = runtime.revalidatePermission;
