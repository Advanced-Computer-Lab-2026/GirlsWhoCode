// Proposal inputs must come from the user's own recent messages, not inferred
// dates or an arbitrary offering chosen by the model. The actual proposal and
// confirmation services remain the final authorization/validation boundary.
const dateFields = ['registrationStartDate', 'registrationEndDate', 'termStartDate', 'termEndDate',
    'teachingStartDate', 'teachingEndDate', 'advisingDeadline', 'wholeScheduleSwapDeadline'];
const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const normalize = text => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function contains(text, value) {
    const normalized = normalize(value);
    return Boolean(normalized) && ` ${normalize(text)} `.includes(` ${normalized} `);
}
function containsDate(text, value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-');
    const monthName = monthNames[Number(month) - 1];
    if (!monthName) return false;
    return [value, `${monthName} ${Number(day)} ${year}`, `${Number(day)} ${monthName} ${year}`,
        `${monthName.slice(0,3)} ${Number(day)} ${year}`, `${Number(day)} ${monthName.slice(0,3)} ${year}`].some(date => contains(text, date));
}
export function termProposalInputsSupplied(args, userText) {
    return Boolean(args && typeof args === 'object' && contains(userText, args.academicYear) && contains(userText, args.season)
        && dateFields.every(key => containsDate(userText, args[key])));
}
export function publicationSelectionSupplied(args, offerings, userText) {
    if (!args || typeof args.isPublished !== 'boolean') return false;
    const matching = offerings.get(args.offeringId);
    return Boolean(matching && [matching.courseCode, matching.courseName, args.offeringId].some(value => contains(userText, value)));
}
