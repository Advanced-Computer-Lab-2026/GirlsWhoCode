import { User } from '../../../../models/User.js';
import { Student } from '../../../../models/Student.js';
import { Schedule } from '../../../../models/Schedule.js';
import { getAcademicTermById, getAcademicTerms } from '../../../../services/academicTermService.js';
import { getStudentScheduleView, getRegisteredCourses } from '../../../../services/studentScheduleService.js';
import { defineTool, toolSuccess, toolFailure, termInputSchema, toolContextSchema, STUDENT_ACTORS } from '../../toolContracts.js';
import { objectIdSchema } from '../../contracts.js';
import { ReadToolError, resolveTerm, requireStudent, normalizeSchedule, sessionsFor, freePeriods,
    scheduleProvenance, scheduleCard, courseCard, SCHEDULE_RESOURCE } from './studentScheduleCore.js';

async function loadIdentity(ownerId) {
    const user = await User.findById(ownerId).select('role accountStatus').lean();
    if (user?.accountStatus !== 'ACTIVE' || user.role !== 'STUDENT') return null;
    const student = await Student.findOne({ userId: ownerId }).select('_id studentType').lean();
    if (!student || !['NORMAL', 'ADVISING'].includes(student.studentType)) return null;
    return { id: ownerId, studentId: String(student._id),
        actor: student.studentType === 'NORMAL' ? 'normal_student' : 'advising_student' };
}

const safeErrors = {
    STUDENT_NOT_FOUND: 'Student record not found.',
    SCHEDULE_NOT_FOUND: 'No schedule is available for this term.',
    SCHEDULE_NOT_VISIBLE: 'No visible schedule is available for this term.',
    FORBIDDEN: 'You cannot access this academic record.',
    COURSE_OFFERING_NOT_FOUND: 'A registered course offering is unavailable.',
    COURSE_NOT_FOUND: 'A registered course record is unavailable.',
    SCHEDULE_DATA_INCONSISTENT: 'The schedule contains inconsistent records.',
};
function safeFailure(error) {
    if (error instanceof ReadToolError) return toolFailure(error.code, error.message);
    if (Object.hasOwn(safeErrors, error?.code)) return toolFailure(error.code, safeErrors[error.code]);
    return toolFailure('INTERNAL_ERROR', 'The academic record could not be retrieved.');
}

export function createStudentScheduleTools({
    resolveIdentity = loadIdentity,
    getTerm = getAcademicTermById,
    listTerms = getAcademicTerms,
    now = () => new Date(),
    readSchedule = getStudentScheduleView,
    readRegistered = getRegisteredCourses,
    findSchedule = async id => Schedule.findById(id).select('studentId academicTermId').lean(),
} = {}) {
    async function loadSchedule(identity, termId) {
        const term = await resolveTerm(termId, { getTerm, listTerms, now });
        const view = await readSchedule({ actor: identity.actor, currentStudentId: identity.studentId,
            studentId: identity.studentId, academicTermId: term.id });
        return { term, schedule: normalizeSchedule(view, identity, term.id) };
    }

    function create(name, description, handler) {
        return defineTool({ name, description, allowedActors: [...STUDENT_ACTORS], kind: 'read',
            inputSchema: termInputSchema,
            async execute(args, context, { signal } = {}) {
                try {
                    const input = termInputSchema.safeParse(args);
                    const auth = toolContextSchema.safeParse(context);
                    if (!input.success) return toolFailure('VALIDATION_ERROR', 'Invalid academic term arguments.');
                    if (!auth.success) return toolFailure('FORBIDDEN', 'Valid authenticated context is required.');
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool execution was cancelled.');
                    const identity = await requireStudent(auth.data, resolveIdentity);
                    const { term, schedule } = await loadSchedule(identity, input.data.termId);
                    const provenance = scheduleProvenance(identity, schedule, term);
                    const { data, cards = [] } = await handler({ identity, term, schedule });
                    // Recheck after asynchronous domain reads; never return content from a
                    // schedule that was reopened, replaced or changed during retrieval.
                    if (signal?.aborted) return toolFailure('LLM_UNAVAILABLE', 'Tool execution was cancelled.');
                    await requireStudent(auth.data, resolveIdentity);
                    const latest = await loadSchedule(identity, term.id);
                    if (scheduleProvenance(identity, latest.schedule, latest.term).references[0].permission
                        !== provenance.references[0].permission || latest.schedule.id !== schedule.id) {
                        return toolFailure('SCHEDULE_CHANGED', 'The timetable changed. Please ask again.');
                    }
                    const output = toolSuccess({ term, scheduleId: schedule.id, scheduleState: schedule.state,
                        timezone: 'Africa/Cairo', provisional: schedule.state === 'READY_FOR_STUDENT_REVIEW',
                        ...data, provenance }, { cards });
                    if (Buffer.byteLength(JSON.stringify(output), 'utf8') > 24 * 1024) {
                        return toolFailure('RESULT_TOO_LARGE', 'The academic result is too large to return safely.');
                    }
                    return output;
                } catch (error) { return safeFailure(error); }
            } });
    }

    const getMySchedule = create('get_my_schedule',
        'Retrieve the authenticated student’s visible weekly timetable, assigned offering and slot IDs. Monday=1; times are Cairo local. Optional termId selects an existing term; otherwise use the unique active term.',
        ({ term, schedule }) => ({ data: { scheduleType: schedule.scheduleType, version: schedule.version,
            sessions: sessionsFor(schedule), courses: schedule.courses.map(({ slots, ...course }) => course),
            daysWithoutScheduledClasses: schedule.courses.some(c => !c.slots.length) || !schedule.courses.length
                ? [] : [1, 2, 3, 4, 5, 6, 7].filter(day => !schedule.courses.some(c => c.slots.some(s => s.day === day))) },
            cards: scheduleCard(schedule, term) }));

    const getMyRegisteredCourses = create('get_my_registered_courses',
        'Retrieve the authenticated student’s registered courses, course names and codes, actual offering IDs, and total registered credit hours from a visible schedule. Omit termId for the unique active term.',
        async ({ identity, term, schedule }) => {
            const result = await readRegistered(identity.studentId, term.id);
            const courses = result.courses.map(course => ({ courseId: String(course.courseId),
                courseOfferingId: String(course.courseOfferingId), code: course.code, name: course.name,
                creditHours: course.creditHours }));
            // The existing listing service must agree with the visible timetable snapshot.
            if (result.scheduleState !== schedule.state || courses.length !== schedule.courses.length
                || courses.some((course, i) => !objectIdSchema.safeParse(course.courseId).success
                    || course.courseOfferingId !== schedule.courses[i].courseOfferingId
                    || course.code !== schedule.courses[i].courseCode || course.name !== schedule.courses[i].courseName
                    || course.creditHours !== schedule.courses[i].creditHours)
                || result.totalRegisteredCreditHours !== courses.reduce((sum, c) => sum + c.creditHours, 0)) {
                throw new ReadToolError('SCHEDULE_CHANGED', 'Registered courses changed. Please ask again.');
            }
            return { data: { courses, totalRegisteredCreditHours: result.totalRegisteredCreditHours },
                cards: courseCard(courses, term, schedule.state) };
        });

    const getMyFreePeriods = create('get_my_free_periods',
        'Calculate verified weekly timetable gaps between assigned classes for the authenticated student. Never infer availability from a missing or incomplete timetable; days without scheduled classes are not proof of all-day availability.',
        ({ schedule }) => ({ data: freePeriods(schedule) }));

    async function revalidatePermission({ ownerId, reference } = {}) {
        try {
            if (!objectIdSchema.safeParse(ownerId).success || reference?.resource !== SCHEDULE_RESOURCE
                || !objectIdSchema.safeParse(reference.recordId).success || typeof reference.permission !== 'string') return false;
            const identity = await resolveIdentity(ownerId);
            if (!identity || !STUDENT_ACTORS.includes(identity.actor)) return false;
            const record = await findSchedule(reference.recordId);
            if (!record || String(record.studentId) !== identity.studentId) return false;
            const { schedule, term } = await loadSchedule(identity, String(record.academicTermId));
            return schedule.id === reference.recordId
                && scheduleProvenance(identity, schedule, term).references[0].permission === reference.permission;
        } catch { return false; }
    }
    return { tools: [getMySchedule, getMyRegisteredCourses, getMyFreePeriods], revalidatePermission };
}

const runtime = createStudentScheduleTools();
export const studentScheduleTools = runtime.tools;
export const revalidateStudentSchedulePermission = runtime.revalidatePermission;
