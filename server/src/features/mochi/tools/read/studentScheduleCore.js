import { createHash } from 'node:crypto';
import { isScheduleVisibleToStudent } from '../../../../services/studentFeaturePolicy.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ID = /^[a-f\d]{24}$/i;
const TYPES = { normal_student: 'NORMAL', advising_student: 'ADVISING' };
export const SCHEDULE_RESOURCE = 'mochi-student-schedule';
const MAX_COURSES = 30;
const MAX_SESSIONS = 100;

export class ReadToolError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const fail = (code, message) => { throw new ReadToolError(code, message); };
const inconsistent = () => fail('SCHEDULE_DATA_INCONSISTENT', 'The schedule contains incomplete or inconsistent records.');
const isId = value => typeof value === 'string' && ID.test(value);
const dayDate = value => {
    if (value == null || !Number.isFinite(new Date(value).getTime())) inconsistent();
    return new Date(value).toISOString().slice(0, 10);
};
const cairoDate = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const clock = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const boundedText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export async function resolveTerm(termId, { getTerm, listTerms, now, includeDeadlines = false }) {
    let term;
    if (termId) {
        term = await getTerm(termId);
        if (!term) fail('NOT_FOUND', 'The selected academic term does not exist.');
    } else {
        const today = cairoDate(now());
        const active = (await listTerms()).filter(t => dayDate(t.termStartDate) <= today && today <= dayDate(t.termEndDate));
        if (active.length !== 1) fail('TERM_SELECTION_REQUIRED',
            'There is no single active academic term. Please specify an academic term.');
        [term] = active;
    }
    if (!isId(String(term._id)) || !boundedText(term.academicYear, 20)
        || !['WINTER', 'SPRING', 'SUMMER'].includes(term.season)) inconsistent();
    return { id: String(term._id), academicYear: term.academicYear, season: term.season,
        termStartDate: dayDate(term.termStartDate), termEndDate: dayDate(term.termEndDate),
        teachingStartDate: dayDate(term.teachingStartDate), teachingEndDate: dayDate(term.teachingEndDate),
        ...(includeDeadlines ? Object.fromEntries(['registrationStartDate', 'registrationEndDate', 'advisingDeadline', 'wholeScheduleSwapDeadline'].map(key => [key, term[key] == null ? null : dayDate(term[key])])) : {}) };
}

// Re-read the account/profile on every invocation, even though the registry
// already verifies the authenticated context. Never accept studentId as tool input.
export async function requireStudent(context, loadIdentity) {
    if (!isId(context?.id) || !isId(context?.studentId) || !Object.hasOwn(TYPES, context.actor)) {
        fail('FORBIDDEN', 'An authenticated student is required.');
    }
    const identity = await loadIdentity(context.id);
    if (!identity || identity.actor !== context.actor || identity.studentId !== context.studentId) {
        fail('FORBIDDEN', 'You can retrieve only your own authorized student records.');
    }
    return identity;
}

export function normalizeSchedule(view, identity, termId) {
    const schedule = view?.schedule;
    if (!schedule || !isId(schedule.id) || schedule.studentId !== identity.studentId
        || schedule.termId !== termId || !isScheduleVisibleToStudent(TYPES[identity.actor], schedule)) {
        fail('SCHEDULE_NOT_VISIBLE', 'No visible schedule is available for this term.');
    }
    if (!Number.isSafeInteger(schedule.version) || !Array.isArray(schedule.courses)) inconsistent();
    if (schedule.courses.length > MAX_COURSES) fail('RESULT_TOO_LARGE', 'The timetable is too large to return safely.');
    const courses = schedule.courses.map(course => {
        if (!isId(course.courseOfferingId) || !boundedText(course.courseCode, 100) || !boundedText(course.courseName, 300)
            || !Number.isFinite(course.creditHours) || course.creditHours < 0 || !Array.isArray(course.slots)
            || !['MANDATORY', 'NON_MANDATORY', 'BACHELOR_PROJECT'].includes(course.selectionType)) inconsistent();
        if (course.slots.length > MAX_SESSIONS) fail('RESULT_TOO_LARGE', 'The timetable is too large to return safely.');
        const slots = course.slots.map(slot => {
            if (!isId(slot.slotId) || !Number.isInteger(slot.day) || slot.day < 1 || slot.day > 7
                || !Number.isInteger(slot.startMinute) || !Number.isInteger(slot.endMinute)
                || slot.startMinute < 0 || slot.endMinute > 1439 || slot.endMinute <= slot.startMinute
                || !boundedText(slot.room, 300) || !['LECTURE', 'TUTORIAL', 'LAB'].includes(slot.type)
                || !Number.isInteger(slot.groupNumber) || slot.groupNumber < 1) inconsistent();
            return { slotId: slot.slotId, type: slot.type, groupNumber: slot.groupNumber,
                day: slot.day, startMinute: slot.startMinute, endMinute: slot.endMinute, room: slot.room };
        });
        return { courseOfferingId: course.courseOfferingId, courseCode: course.courseCode,
            courseName: course.courseName, creditHours: course.creditHours, selectionType: course.selectionType, slots };
    });
    if (courses.reduce((sum, course) => sum + course.slots.length, 0) > MAX_SESSIONS) {
        fail('RESULT_TOO_LARGE', 'The timetable is too large to return safely.');
    }
    return { id: schedule.id, termId, scheduleType: schedule.scheduleType, state: schedule.state,
        version: schedule.version, courses };
}

export function sessionsFor(schedule) {
    return schedule.courses.flatMap(course => course.slots.map(slot => ({
        ...slot, courseOfferingId: course.courseOfferingId, courseCode: course.courseCode,
        dayName: DAYS[slot.day - 1], startTime: clock(slot.startMinute), endTime: clock(slot.endMinute),
    }))).sort((a, b) => a.day - b.day || a.startMinute - b.startMinute || a.endMinute - b.endMinute);
}

// Calculate only gaps between known scheduled classes. A day with no
// assigned classes is not proof of personal availability or an all-day gap.
export function freePeriods(schedule) {
    const sessions = sessionsFor(schedule);
    if (!sessions.length || schedule.courses.some(course => !course.slots.length)) {
        return { status: 'unavailable', reason: 'The visible schedule does not contain complete assigned class times.',
            intervals: [], daysWithoutScheduledClasses: [] };
    }
    const intervals = [];
    const daysWithoutScheduledClasses = [];
    for (let day = 1; day <= 7; day += 1) {
        const rows = sessions.filter(row => row.day === day);
        if (!rows.length) { daysWithoutScheduledClasses.push(DAYS[day - 1]); continue; }
        let end = rows[0].endMinute;
        for (const row of rows.slice(1)) {
            if (row.startMinute > end) intervals.push({ day, dayName: DAYS[day - 1],
                startMinute: end, endMinute: row.startMinute, startTime: clock(end),
                endTime: clock(row.startMinute), durationMinutes: row.startMinute - end });
            end = Math.max(end, row.endMinute);
        }
    }
    return { status: 'available', intervals, daysWithoutScheduledClasses,
        scope: 'Weekly timetable gaps between classes, not verified personal availability. No assumptions before the first or after the last class.' };
}

// Snapshot-bound provenance: changes to the visible schedule, role, course
// information or visibility invalidate the old protected answer on replay.
export function scheduleProvenance(identity, schedule, term) {
    const digest = createHash('sha256').update(JSON.stringify({ schedule, term })).digest('hex');
    return { kind: 'protected', references: [{ resource: SCHEDULE_RESOURCE, recordId: schedule.id,
        permission: `own:${identity.actor}:${digest}` }] };
}

export function scheduleCard(schedule, term) {
    const rows = sessionsFor(schedule);
    if (!rows.length || rows.length > 60 || rows.some(row => row.room.length > 100 || row.courseCode.length > 100)) return [];
    return [{ type: 'schedule', title: 'Your weekly schedule',
        data: { sessions: rows.map(row => ({ day: row.dayName, start: row.startTime, end: row.endTime,
            course: row.courseCode, location: row.room })) },
        navigation: { target: 'MY_SCHEDULE', params: { termId: term.id } } }];
}

export function courseCard(courses, term, state) {
    if (!courses.length || courses.length > 12 || courses.some(c => c.code.length > 24 || c.name.length > 100
        || !Number.isInteger(c.creditHours) || c.creditHours > 30)) return [];
    return [{ type: 'course', title: state && state !== 'PROCESSED' ? 'Your planned courses' : 'Your registered courses',
        data: { courses: courses.map(c => ({ code: c.code, name: c.name, credits: c.creditHours })) },
        navigation: { target: 'MY_COURSES', params: { termId: term.id } } }];
}
