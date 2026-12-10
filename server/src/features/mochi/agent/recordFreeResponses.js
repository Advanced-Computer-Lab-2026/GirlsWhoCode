// Server-owned, record-free responses. The LLM chooses the appropriate tool;
// none of these choices grants permission or supplies student-specific facts.
const labels = Object.freeze({
    resolve_academic_term: 'Academic term dates', get_my_schedule: 'Your schedule',
    get_my_registered_courses: 'Your registered courses', get_my_free_periods: 'Your free periods',
    get_my_academic_history: 'Your GPA, academic history and grades',
    get_my_remaining_courses: 'Your remaining required courses', get_my_preferences: 'Your scheduling preferences',
    get_my_slot_change_requests: 'Your slot-change requests', get_my_wallet: 'Your wallet and recorded transactions',
    get_my_graduation_plan: 'Your accepted graduation plan', get_slot_alternatives: 'Available slot alternatives',
    get_assigned_students: 'Your assigned students', find_advising_student: 'Find authorized students and open advising drafts',
    get_student_academic_profile: 'Student academic profiles', get_student_current_courses: 'Student current or planned courses',
    get_student_academic_records: 'Student academic records', get_student_eligible_courses: 'Eligible courses for an open advising draft',
    validate_student_schedule: 'Validation of an open advising draft', get_student_graduation_plan: 'Student graduation plans',
    get_pending_work: 'Pending academic work', get_pending_slot_change_requests: 'Pending slot-change requests',
    get_workflow_statistics: 'Workflow statistics', get_academic_terms: 'Academic term configuration',
    get_course_offerings: 'Course offerings', get_unpublished_course_offerings: 'Unpublished offerings',
    get_admin_statistics: 'Administrative statistics', open_student_academic_records: 'Open a student’s academic records', open_academic_page: 'Navigate to permitted pages',
    propose_slot_change_request: 'Prepare slot-change requests', propose_slot_change_withdrawal: 'Prepare request withdrawals',
    propose_academic_term_creation: 'Prepare academic term creation', propose_course_publication_change: 'Prepare publication changes',
});
const concepts = Object.freeze({
    gpa: 'GPA stands for Grade Point Average. It summarizes academic performance using grade points, often weighted by course credit hours. Cumulative GPA covers the applicable academic record. The grading scale and calculation rules depend on the university.',
    credit_hours: 'Credit hours represent the academic weight of a course. A degree normally requires completing a specified set of courses and credits; exact rules depend on the university.',
    transcript: 'A transcript is an academic record showing courses, grades and recorded attempts, usually organized by academic term.',
    prerequisite: 'A prerequisite is a course or condition that must be satisfied before taking another course. Actual eligibility depends on the university’s rules and verified records.',
    lecture_tutorial_lab: 'A lecture generally introduces theory, a tutorial practices or discusses the material, and a lab focuses on practical work. Exact formats depend on the course.',
    academic_term: 'An academic term is a defined period of study, such as a semester. Its dates and deadlines depend on the university’s academic calendar.',
    slot_change: 'A slot-change request asks to change an assigned class session. A request is not an approval or reservation; the university’s workflow determines the outcome.',
    graduation_plan: 'A graduation plan maps outstanding degree requirements to planned academic terms. It is a planning aid, not a guarantee of graduation.',
    elective: 'An elective is a course selected from permitted options within a degree program. The specific choices and requirements depend on the curriculum.',
    academic_standing: 'Academic standing describes a student’s status under academic progression rules. The applicable thresholds and consequences depend on the institution.',
});
export const CAPABILITIES = 'describe_mochi_capabilities';
export const CONCEPT = 'explain_academic_concept';
export const LIMITATION = 'explain_mochi_limitation';
export const CLARIFY_ACTION = 'clarify_academic_action';
export const adminClarificationCode = operation => operation === 'create_term' ? 'TERM_CREATION_DETAILS_REQUIRED' : operation === 'publication' ? 'PUBLICATION_DETAILS_REQUIRED' : null;
export const adminProposalCode = toolName => toolName === 'propose_academic_term_creation' ? 'TERM_CREATION_DETAILS_REQUIRED' : toolName === 'propose_course_publication_change' ? 'PUBLICATION_DETAILS_REQUIRED' : null;
const tool = (name, description, properties = {}, required = []) => ({ type: 'function', function: {
    name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
} });
export const recordFreeTools = [
    tool(CAPABILITIES, 'Introduce Mochi or list available features ONLY when explicitly asked for a greeting, help or capabilities. Never use for records, actions, definitions or refusals.'),
    tool(CONCEPT, 'Explain a general academic concept without accessing personal records or university-specific policies. Choose the matching concept only for a general definition, never for a personal value.', { concept: { type: 'string', enum: Object.keys(concepts) } }, ['concept']),
    tool(LIMITATION, 'Explain a limitation instead of selecting an unrelated tool. Use permission for requests outside the authenticated role or record scope, unsupported when no applicable capability exists, clarification when essential details are missing. Do not use to avoid an available authorized tool.', { reason: { type: 'string', enum: ['permission', 'unsupported', 'clarification'] } }, ['reason']),
];
export const adminClarificationTool = tool(CLARIFY_ACTION, 'Ask for missing required details for an Administrator proposal. Use when a term date or offering selection is missing; do not invent values or call a proposal with incomplete inputs.', { operation: { type: 'string', enum: ['create_term', 'publication'] } }, ['operation']);
export const isRecordFreeTool = name => name === CLARIFY_ACTION || recordFreeTools.some(t => t.function.name === name);
// This is a non-record safety guard, not a question-to-academic-tool router.
export function isHelpRequest(message) {
    const text = message.trim().replace(/[.!?]+$/, '').trim();
    const role = '(?:an? )?(?:normal student|advising student|student|academic advisor|advisor|academic coordinator|coordinator|administrator|admin)';
    return /^(?:hi|hello|hey|thanks|thank you|help)(?:\s+mochi)?$/i.test(text)
        || new RegExp(`^(?:(?:hi|hello|hey)(?: mochi)?[,! ]+)?(?:what can you do|what can you help(?: me)? with|how can you help(?: me)?|introduce yourself|who are you)(?: as ${role})?$`, 'i').test(text);
}
export function recordFreeReply(name, args, message, authorizedTools) {
    if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
    if (name === CAPABILITIES && Object.keys(args).length === 0 && isHelpRequest(message)) {
        const available = authorizedTools.map(t => labels[t.function.name]).filter(Boolean);
        const confirmation = authorizedTools.some(t => t.function.name.startsWith('propose_'))
            ? '\nProposed changes require your explicit confirmation.' : '';
        return `Hello! I’m Mochi, your academic assistant.${available.length ? ` I can help with:\n${available.map(label => `• ${label}`).join('\n')}` : ''}${confirmation}`;
    }
    if (name === CONCEPT && Object.keys(args).length === 1 && Object.hasOwn(concepts, args.concept)) return concepts[args.concept];
    if (name === LIMITATION && Object.keys(args).length === 1) {
        if (args.reason === 'permission') return 'I can only access records and operations authorized for your current role and assigned scope. I cannot provide information outside that scope or change records on your behalf without the required authorization.';
        if (args.reason === 'unsupported') return 'I cannot complete that request with the academic tools available to your current role. No academic records were changed.';
        if (args.reason === 'clarification') return 'Please specify the relevant student, course, session or academic term so I can retrieve the correct authorized information.';
    }
    return null;
}
// Detect explicit instructions to mutate, not informational questions about actions.
// This only requests a second planning iteration; it never chooses or executes a tool.
export function requestsProposal(message) {
    const text = message.trim();
    if (/^(?:how|what|when|why|which|who|show|list|explain|did|have|is|are)\b/i.test(text)) return false;
    return /\b(?:submit|withdraw|publish|unpublish|create|cancel|change|move)\b/i.test(text)
        && /\b(?:request|slot|tutorial|lecture|lab|offering|academic term|course)\b/i.test(text);
}
export function describesBlockedAction(content) {
    return /\b(?:already (?:withdrawn|submitted|pending|published|unpublished|exists)|no (?:matching |eligible |open )?pending (?:slot.change )?requests?|cannot|can't|unable to|not (?:eligible|available|permitted|allowed|pending)|deadline (?:has passed|is closed))\b/i.test(content);
}
// The supported request workflow stores a preference note, not a reservation.
// Guard against silently discarding an explicitly selected destination group.
export function requestedGroupMissing(message, rawArguments) {
    const target = /\b(?:to|into|prefer(?:ring)?|choose|select)\s+(?:the\s+)?group\s+(\d+)\b/i.exec(message);
    if (!target) return false;
    let args; try { args = JSON.parse(rawArguments); } catch { return true; }
    return typeof args?.preferenceNote !== 'string' || !new RegExp(`\\bgroup\\s+${target[1]}\\b`, 'i').test(args.preferenceNote);
}
