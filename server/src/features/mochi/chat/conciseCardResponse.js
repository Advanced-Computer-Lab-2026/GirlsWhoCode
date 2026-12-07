// Only replace simple, explicit list requests after the chat service validates
// the cards and their protected provenance. Preserve analytical and compound
// questions, clarification, and answers for which no card is available.
export function conciseCardResponse(message, cards, original) {
    if (cards.length !== 1) return original;
    const question = message.trim().toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
    const card = cards[0];
    if (card.type === 'schedule' && /^(?:show me |show |display |list )my (?:current |weekly )?schedule$/.test(question)) {
        const count = card.data.sessions.length;
        return `Here is your schedule with ${count} scheduled ${count === 1 ? 'session' : 'sessions'}.`;
    }
    if (card.type === 'course' && /^(?:(?:show me |show |display |list )my (?:currently )?registered courses(?: and total credit hours)?|what courses am i currently registered in)$/.test(question)) {
        const courses = card.data.courses;
        const credits = courses.reduce((sum, course) => sum + course.credits, 0);
        return `You have ${courses.length} registered ${courses.length === 1 ? 'course' : 'courses'}, totaling ${credits} credit hours.`;
    }
    return original;
}
