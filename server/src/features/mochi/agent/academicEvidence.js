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
