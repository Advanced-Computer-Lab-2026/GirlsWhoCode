import { simpleAcademicRead, conciseCardResponse } from '../chat/conciseCardResponse.js';

// Only explicit read requests enter this path. Compound questions, term-specific
// analyses, and all proposals remain in the bounded dynamic agent.
const clean = message => message.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
const idPattern = /^[a-f0-9]{24}$/i;
const staff = actor => ['advisor', 'coordinator'].includes(actor);
const student = actor => ['normal_student', 'advising_student'].includes(actor);
const read = (name, args = {}, intent = name) => ({ name, args, intent });

function studentReference(text) {
    const value = clean(text);
    const match = /^(?:show me |show |display |give me )(?:the )?(?:academic profile|academic records|current courses|workflow status) (?:of|for) (?:(?:my assigned )?student )?(.{1,200})$/i.exec(value)
        ?? /^(?:show me |show |display |give me )(?:student )?(.{1,200}?)(?:'s|’s) (?:academic profile|academic records|current courses|workflow status)$/i.exec(value);
    if (!match) return null;
    const reference = match[1].trim();
    // A user may supply both the natural name and university number; prefer the
    // explicit number. The tool still resolves it within the caller's scope.
    const number = /^(?:(.+?),\s*ID\s+)?(\d{2,}-\d{2,})$/i.exec(reference);
    if (number) return { query: number[2], ...(number[1] ? { expectedName: number[1].trim() } : {}) };
    if (idPattern.test(reference)) return { studentId: reference.toLowerCase() };
    // Do not absorb additional requests into an identifier.
    if (!/^[\p{L}\p{M}\d .'’-]{1,200}$/u.test(reference) || /\b(?:and|then)\b/i.test(reference)) return null;
    return { query: reference };
}

function previousReference(history) {
    // Only use explicit student references in permission-filtered, server-owned
    // user history. Never trust model-generated names or identifiers.
    for (const entry of [...history].reverse()) {
        if (entry.role !== 'user') continue;
        const ref = studentReference(entry.content);
        if (ref) return ref;
        if (!followupIntent(clean(entry.content))) break;
    }
    return null;
}
function followupIntent(text) {
    if (/^(?:what courses (?:is (?:she|he)|are they) currently taking|show (?:me )?(?:her|his|their) current courses)$/i.test(text)) return 'current';
    if (/^(?:what is blocking (?:her|his|their) scheduling progress|what is (?:her|his|their) (?:workflow status|blocking step))$/i.test(text)) return 'workflow';
    if (/^what is (?:her|his|their) gpa$/i.test(text)) return 'gpa';
    return null;
}
export function directAcademicRead(message, actor, history = [], pageContext) {
    const text = clean(message), lower = text.toLowerCase();
    if (student(actor)) {
        const list = simpleAcademicRead(message);
        if (list) return read(list);
        if (/^(?:which days do i have no scheduled classes|which days am i free|what are my days off|show me my days off)$/.test(lower)) return read('get_my_free_periods', {}, 'days');
        if (actor === 'advising_student') {
            if (/^(?:how many required courses do i still need to complete|how many required courses (?:do i have left|remain)|(?:show me |show |list )my remaining required courses|what courses do i still need to graduate)$/.test(lower)) return read('get_my_remaining_courses', {}, lower.startsWith('how many') ? 'remaining_count' : 'remaining_list');
            if (/^(?:show me |show |list )my slot[ -]change requests(?: and their statuses)?$/.test(lower)) return read('get_my_slot_change_requests');
        }
    }
    if (staff(actor)) {
        const ref = /\bthis student(?:'s|’s)\b/i.test(text) ? null : studentReference(text);
        if (ref) {
            if (/\bcurrent courses\b/i.test(text)) return read('get_student_current_courses', ref);
            if (/\bworkflow status\b/i.test(text)) return read('get_student_academic_profile', ref, 'workflow');
            // Full academic records are deliberately left dynamic; a profile is
            // not a substitute for a requested transcript or detailed history.
            if (/\bacademic profile\b/i.test(text)) return read('get_student_academic_profile', ref);
        }
        const followup = followupIntent(text);
        if (followup) {
            const previous = previousReference(history);
            if (previous) return read(followup === 'current' ? 'get_student_current_courses' : 'get_student_academic_profile', previous, followup);
        }
        if (/^(?:show me |show |display )this student(?:'s|’s) (?:academic profile|current courses|workflow status)$/i.test(text)) {
            const path = pageContext?.pathname ?? '';
            const match = new RegExp(`^/${actor}/students/([a-f0-9]{24})(?:/[^?#]*)?$`, 'i').exec(path);
            if (match) return read(/current courses/i.test(text) ? 'get_student_current_courses' : 'get_student_academic_profile', { studentId: match[1].toLowerCase() }, /workflow status/i.test(text) ? 'workflow' : undefined);
        }
        if (actor === 'advisor') {
            if (/^(?:how many students (?:are assigned to me|do i advise)|(?:show me |show |list )my assigned students)$/.test(lower)) return read('get_assigned_students', {}, lower.startsWith('how many') ? 'assigned_count' : 'assigned_list');
        }
    }
    if (actor === 'coordinator') {
        if (/^(?:show me |show |give me )(?:(?:the )?current )?(?:student )?workflow statistics$/.test(lower)) return read('get_workflow_statistics');
        if (/^(?:show me |show |list )pending (?:slot[ -]change requests|requests that need my attention|work|requests)$/.test(lower)) return /slot[ -]change/i.test(text) ? read('get_pending_slot_change_requests', {}, 'pending_slots') : read('get_pending_work', {}, 'pending_all');
    }
    if (actor === 'administrator') {
        if (/^(?:show me |show |list )all academic terms$/.test(lower)) return read('get_academic_terms');
        if (/^(?:show me |show |list )unpublished course offerings(?: for the current term)?$/.test(lower)) return read('get_unpublished_course_offerings');
    }
    return null;
}
const value = v => v === null || v === undefined || v === '' ? 'not available' : String(v);
const display = v => value(v).replace(/_/g, ' ');
const listLines = rows => rows.map(row => `- ${row}`).join('\n');
const number = n => Number.isSafeInteger(n) && n >= 0;
const courseLines = courses => listLines(courses.map(c => `${value(c.courseCode)} — ${value(c.name)} (${value(c.creditHours)} credit hours)`));
const termLabel = term => term ? `${display(term.season)} ${value(term.academicYear)}` : 'the selected term';
export function directAcademicSummary(plan, data, cards, message) {
    if (!data || typeof data !== 'object') return null;
    switch (plan.intent) {
        case 'get_my_schedule':
        case 'get_my_registered_courses': {
            let summary = conciseCardResponse(message, cards, null);
            if (!summary && plan.intent === 'get_my_schedule' && Array.isArray(data.sessions)) {
                summary = `Your visible schedule contains ${data.sessions.length} scheduled sessions.${data.sessions.length ? `\n${listLines(data.sessions.slice(0,20).map(s => `${value(s.courseCode)} — ${value(s.dayName)}, ${value(s.startTime)}–${value(s.endTime)}, ${value(s.room)}`))}${data.sessions.length > 20 ? '\nShowing the first 20 sessions; open your Schedule for the complete timetable.' : ''}` : ' No assigned sessions are available; this does not establish personal availability.'}`;
            }
            if (!summary && plan.intent === 'get_my_registered_courses' && Array.isArray(data.courses) && data.courses.every(c => typeof c.creditHours === 'number' && Number.isFinite(c.creditHours))) {
                const total = data.courses.reduce((sum, c) => sum + c.creditHours, 0);
                if (data.totalRegisteredCreditHours !== total) return null;
                const kind = data.scheduleState === 'READY_FOR_STUDENT_REVIEW' ? 'planned' : 'registered';
                summary = `You have ${data.courses.length} ${kind} courses, totaling ${total} credit hours.${data.courses.length ? `\n${courseLines(data.courses.map(c => ({ ...c, courseCode: c.code })))}` : ''}`;
            }
            if (!summary) return null;
            return data.scheduleState === 'READY_FOR_STUDENT_REVIEW' ? `${summary} Your schedule is provisional and ready for student review.` : summary;
        }
        case 'days':
            if (data.status !== 'available' || !Array.isArray(data.daysWithoutScheduledClasses)) return 'Your complete assigned timetable is unavailable, so I cannot verify your days off.';
            return data.daysWithoutScheduledClasses.length ? `You have no scheduled classes on ${data.daysWithoutScheduledClasses.join(', ')}.` : 'You have scheduled classes on every day of the week.';
        case 'remaining_count':
        case 'remaining_list': {
            if (!number(data.requiredCourseCount) || !Array.isArray(data.courses) || data.courses.length !== data.requiredCourseCount) return null;
            const summary = `You have ${data.requiredCourseCount} remaining required courses in Academic Records (excluding elective choices).`;
            if (plan.intent === 'remaining_count' || !data.courses.length) return summary;
            return `${summary}\n\n${courseLines(data.courses.slice(0, 12))}${data.courses.length > 12 ? '\n\nShowing the first 12. Open Academic Records → Remaining Courses for the complete list.' : ''}`;
        }
        case 'get_my_slot_change_requests': {
            if (!Array.isArray(data.requests)) return null;
            const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'];
            if (data.requests.some(r => !statuses.includes(r.status))) return null;
            const counts = statuses.map(s => ({ label: s.toLowerCase(), count: data.requests.filter(r => r.status === s).length })).filter(s => s.count);
            const summary = `You have ${data.requests.length} slot-change requests${counts.length ? ': ' + counts.map(s => `${s.count} ${s.label}`).join(', ') : ''}.`;
            return cards.some(c => c.type === 'request') || !data.requests.length ? summary : `${summary}\n\n${listLines(data.requests.slice(0, 20).map(r => `${value(r.courseCode)} · ${display(r.componentType)} — ${display(r.status)}`))}${data.requests.length > 20 ? '\nShowing the first 20; see Schedule for all requests.' : ''}`;
        }
        case 'get_student_academic_profile':
            return `${value(data.fullName)} (${value(data.studentNumber)})\n${listLines([`Major: ${value(data.major)}`, `Semester: ${value(data.currentSemester)}`, `GPA: ${value(data.gpa)}`, `Completed credit hours: ${value(data.completedHours)}`, `Academic standing: ${display(data.academicStanding)}`, `Workflow status: ${display(data.workflowStatus)}`, `Blocking step: ${data.blockingStep === null ? 'None recorded' : display(data.blockingStep)}`])}`;
        case 'workflow':
            return `${value(data.fullName)}: workflow status ${display(data.workflowStatus)}; blocking step: ${data.blockingStep === null ? 'None recorded' : display(data.blockingStep)}.`;
        case 'gpa': return `${value(data.fullName)}'s cumulative GPA is ${value(data.gpa)}.`;
        case 'current':
        case 'get_student_current_courses': {
            if (!Array.isArray(data.courses) || data.courses.some(c => typeof c.creditHours !== 'number' || !Number.isFinite(c.creditHours))) return null;
            if (!['PROCESSED', 'DRAFT', 'READY_FOR_STUDENT_REVIEW'].includes(data.scheduleState)) return 'No processed or provisional courses are available for the selected term.';
            const kind = data.scheduleState === 'PROCESSED' ? 'registered' : 'planned';
            return `${value(data.fullName)} has ${data.courses.length} ${kind} courses totaling ${data.courses.reduce((sum,c) => sum+c.creditHours,0)} credit hours.\n\n${courseLines(data.courses)}`;
        }
        case 'assigned_count':
        case 'assigned_list':
            if (!number(data.total) || !Array.isArray(data.students)) return null;
            return `${data.total} advising students are assigned to you.${plan.intent === 'assigned_list' && data.students.length ? `\n\n${data.total > data.students.length ? `First ${data.students.length} students:\n` : ''}${listLines(data.students.map(s => `${value(s.fullName)} (${value(s.studentNumber)})`))}${data.total > data.students.length ? '\nOpen the assigned student directory for the full list.' : ''}` : ''}`;
        case 'get_workflow_statistics': {
            const s = data.statistics;
            if (!number(s?.pendingRequests) || !number(s.studentsWithPendingWork) || !Array.isArray(s.byWorkflowStatus)) return null;
            return `${cards.some(c => c.type === 'statistics') ? `For ${termLabel(data.term)}, these statistics include term-independent exit exams.` : `For ${termLabel(data.term)}, ${s.studentsWithPendingWork} students have ${s.pendingRequests} pending requests (including term-independent exit exams).`} Workflow breakdown covers students with pending work only.\n${listLines(s.byWorkflowStatus.map(r => `${display(r.status)}: ${value(r.count)}`))}`;
        }
        case 'pending_all':
        case 'pending_slots': {
            if (!Array.isArray(data.records) || !number(data.totalRequests)) return null;
            const slotOnly = plan.intent === 'pending_slots';
            if (slotOnly && data.records.some(r => r.requests?.some(q => q.requestType !== 'slot_change'))) return null;
            const rows = data.records.flatMap(r => (r.requests ?? []).filter(q => !slotOnly || q.requestType === 'slot_change').map(q => `${value(r.studentNumber)} — ${display(q.requestType)} (${display(q.status)})`));
            const count = data.totalRequests;
            return `There are ${count} pending ${slotOnly ? 'slot-change ' : ''}requests for ${termLabel(data.term)}.${!slotOnly ? ' Includes term-independent exit exams.' : ''}${rows.length ? `\n\n${listLines(rows.slice(0,20))}${data.truncated || rows.length > 20 ? '\nShowing a limited preview; open the pending requests page for the complete list.' : ''}` : ''}`;
        }
        case 'get_academic_terms':
            if (!Array.isArray(data.terms)) return null;
            return `There are ${data.terms.length} academic terms.\n${listLines(data.terms.map(t => `${termLabel(t)}${t.termStartDate && t.termEndDate ? ` (${String(t.termStartDate).slice(0,10)} to ${String(t.termEndDate).slice(0,10)})` : ''}`))}`;
        case 'get_unpublished_course_offerings':
            if (!Array.isArray(data.offerings) || !number(data.pagination?.total) || data.offerings.some(o => o.isPublished !== false)) return null;
            return `There are ${data.pagination.total} unpublished course offerings for ${termLabel(data.term)}.${data.offerings.length ? `\n\n${listLines(data.offerings.map(o => `${value(o.courseCode)} — ${value(o.courseName)}`))}${data.pagination.total > data.offerings.length ? '\nShowing the first page. Open Course Offerings for the complete list.' : ''}` : ''}`;
        default: return null;
    }
}

// Conservative fallback for academic-looking questions. This is a guard for
// common English intents, not a universal hallucination detector.
export function requiresAcademicEvidence(message, response = '') {
    return /\b(?:schedule|timetable|classes|courses?|registered|registration|credit hours?|gpa|grades?|transcript|academic records?|academic profile|academic standing|academic term|graduat\w*|advisor|advising|assigned students?|student (?:number|id|records?|profile)|slot[ -]change|workflow|pending requests?|offerings?|eligib\w*|wallet|balance|days off|free periods?)\b/i.test(message)
        || /\b(?:you (?:are registered|have \d+ (?:courses?|credits?|credit hours?|requests?))|your (?:gpa|schedule|grades?|credit hours?|academic standing) (?:is|are|shows?))\b/i.test(response);
}

// Model prose only. Keep trusted database labels and action previews unchanged.
export function plainAcademicText(text) {
    return text.replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1');
}

export function unverifiedAcademicReply(message, actor) {
    if (actor === 'administrator' && /\b(?:create|add|set up)\b.*\bacademic term\b/i.test(message)) return 'To prepare a term creation proposal, provide the academic year and season, registration start/end, term start/end, teaching start/end, advising deadline and whole-schedule swap deadline. No term has been created.';
    if (actor === 'administrator' && /\b(?:publish|unpublish)\b.*\b(?:course|offering)\b/i.test(message)) return 'Specify the course offering and academic term. I need verified offering information before preparing a publication proposal. No offering has been changed.';
    if (actor === 'advising_student' && /\b(?:submit|withdraw|cancel|change|move)\b.*\b(?:slot|request|lecture|tutorial|lab)\b/i.test(message)) return 'Specify the course, session and intended request or change. I need verified records before preparing an action for your explicit confirmation. No request has been changed.';
    return 'I could not retrieve verified academic information for this request. Please specify the student, course, term or other details needed.';
}
