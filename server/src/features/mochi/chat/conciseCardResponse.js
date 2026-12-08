// Only replace simple, explicit list requests after the chat service validates
// the cards and their protected provenance. Preserve analytical and compound
// questions, clarification, and answers for which no card is available.
export function simpleAcademicRead(message) {
    const question = message.trim().toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
    if (/^(?:show me |show |display |list )my (?:current |weekly )?schedule$/.test(question)) return 'get_my_schedule';
    if (/^(?:(?:show me |show |display |list )my (?:(?:currently )?registered|current|planned) courses(?: and total credit hours)?|what courses am i currently registered in|what courses am i currently taking)$/.test(question)) return 'get_my_registered_courses';
    return null;
}

export function conciseCardResponse(message, cards, original) {
    if (cards.length !== 1) return original;
    const tool = simpleAcademicRead(message);
    const card = cards[0];
    if (card.type === 'schedule' && tool === 'get_my_schedule') {
        const count = card.data.sessions.length;
        return `Here is your schedule with ${count} scheduled ${count === 1 ? 'session' : 'sessions'}.`;
    }
    if (card.type === 'course' && tool === 'get_my_registered_courses') {
        const courses = card.data.courses;
        const credits = courses.reduce((sum, course) => sum + course.credits, 0);
        const kind = card.title?.toLowerCase().includes('planned') ? 'planned' : 'registered';
        return `You have ${courses.length} ${kind} ${courses.length === 1 ? 'course' : 'courses'}, totaling ${credits} credit hours.`;
    }
    return original;
}
