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
    return 'I could not retrieve enough verified information to answer this request. Please try again. This does not necessarily mean you lack access.';
}

// Only these server-defined failure codes are allowed to produce public explanations.
const safeToolMessages = Object.freeze({
    TERM_CREATION_DETAILS_REQUIRED: 'To prepare an academic term, please supply the academic year (YYYY/YYYY), season (Winter, Spring or Summer), registration start and end, term start and end, teaching start and end, advising deadline, and whole-schedule swap deadline. Use YYYY-MM-DD for any missing or ambiguous dates. I will prepare a preview only after all required details are valid. No term has been created.',
    PUBLICATION_DETAILS_REQUIRED: 'Please choose the exact course offering (course code or name), academic year and season, and whether to publish or unpublish it. I will verify the offering and prepare a confirmation preview. No offering has been changed.',
    NO_OPEN_ADVISING_DRAFTS: 'No open advising draft was found in your authorized scope for the selected term. No schedule was reopened or changed.',
    ADVISING_DRAFT_REQUIRED: 'There is no advising draft for the selected student and term. Create or select an open draft in the advising workspace before requesting eligibility or draft validation.',
    DRAFT_NOT_EDITABLE: 'The student’s schedule is not an open advising draft. Eligible-course planning and draft validation require an open draft. I cannot reopen or modify it for you.',
    SCHEDULE_NOT_VISIBLE: 'No authorized visible schedule is available for this term. An incomplete advising draft is not a published timetable.',
    SCHEDULE_NOT_FOUND: 'No schedule is available for the selected term.',
    ACADEMIC_DATA_CHANGED: 'The academic records changed during retrieval. Please ask again to retrieve the latest records.',
    SCHEDULE_CHANGED: 'The timetable changed during retrieval. Please ask again.',
    ADVISING_CLOSED: 'The advising deadline has passed or is unavailable. A slot-change operation cannot be prepared.',
    SLOT_NOT_AVAILABLE: 'The requested slot or its alternatives could not be verified. Check the assigned session and academic term.',
    SLOT_CHANGE_ALREADY_PENDING: 'A pending slot-change request already exists for this session. No additional request was created.',
    RESULT_TOO_LARGE: 'The academic result is too large to return safely. Please select a smaller set of records or a specific academic term.',
    ACTION_CONFLICT: 'The requested academic operation is not currently eligible. Check the request status, deadline and schedule state. No academic change was performed.',
    ACADEMIC_DATA_INCOMPLETE: 'Some required academic records are incomplete. I cannot verify the requested information.',
    NOT_FOUND: 'I could not find the requested record within the available academic information. Check the student, course or term.',
    STUDENT_NOT_FOUND: 'I could not find the requested authorized student. Check the student number or full name.',
    TERM_NOT_FOUND: 'The requested academic term could not be found.',
    PREFERENCE_REQUIRED: 'This workflow submits a request for staff review, not a reservation. Please include your desired group or time as a preference note before confirming.',
});
export function safeToolMessage(code) {
    return Object.hasOwn(safeToolMessages, code) ? safeToolMessages[code] : null;
}
