import { getAcademicTermById, getAcademicTerms } from '../../services/academicTermService.js';
import { getRegisteredCourses, getStudentScheduleView } from '../../services/studentScheduleService.js';
import { normalizeSchedule, resolveTerm } from '../mochi/tools/read/studentScheduleCore.js';

// Read-only adapter over the EXISTING academic services. It reuses the same
// term resolution, visibility rules and schedule normalisation as the Mochi
// read tools, and never writes to schedules, offerings or terms.
// Only domain errors (string codes) carry safe, user-facing messages; storage
// errors (numeric codes) can contain query details and are replaced.
const reason = error => typeof error?.code === 'string' && typeof error.message === 'string'
    ? error.message : 'Your academic schedule could not be read.';

export function createAcademicContext({
    getTerm = getAcademicTermById,
    listTerms = getAcademicTerms,
    readRegistered = getRegisteredCourses,
    readSchedule = getStudentScheduleView,
} = {}) {
    async function term(now) {
        try {
            return { term: await resolveTerm(undefined, { getTerm, listTerms, now: () => now }) };
        } catch (error) {
            return { term: null, reason: reason(error) };
        }
    }

    return {
        // Registered courses for the current term, used to validate course goals
        // and course-attributed sessions. Missing data yields an empty list.
        async registeredCourses(identity, now) {
            const resolved = await term(now);
            if (!resolved.term) return { term: null, courses: [], reason: resolved.reason };
            try {
                const result = await readRegistered(identity.studentId, resolved.term.id);
                return {
                    term: resolved.term,
                    courses: result.courses.map(course => ({
                        courseOfferingId: String(course.courseOfferingId), code: course.code,
                        name: course.name, creditHours: course.creditHours,
                    })),
                };
            } catch (error) {
                return { term: resolved.term, courses: [], reason: reason(error) };
            }
        },

        // Official class slots. 'unavailable' whenever the timetable is missing,
        // not visible, or contains a course without assigned class times.
        async timetable(identity, now) {
            const resolved = await term(now);
            if (!resolved.term) return { status: 'unavailable', reason: resolved.reason, slots: [] };
            try {
                const view = await readSchedule({ actor: identity.actor, currentStudentId: identity.studentId,
                    studentId: identity.studentId, academicTermId: resolved.term.id });
                const schedule = normalizeSchedule(view, identity, resolved.term.id);
                if (!schedule.courses.length || schedule.courses.some(course => !course.slots.length)) {
                    return { status: 'unavailable', reason: 'Your timetable does not contain complete class times.', slots: [] };
                }
                return {
                    status: 'available', termId: resolved.term.id,
                    slots: schedule.courses.flatMap(course => course.slots.map(slot => ({
                        day: slot.day, startMinute: slot.startMinute, endMinute: slot.endMinute,
                        type: slot.type, courseCode: course.courseCode,
                    }))),
                };
            } catch (error) {
                return { status: 'unavailable', reason: reason(error), slots: [] };
            }
        },
    };
}
