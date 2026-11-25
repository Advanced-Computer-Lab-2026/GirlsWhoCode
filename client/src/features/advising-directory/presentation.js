export function displayValue(value) {
    return value === undefined || value === null || value === '' ? 'Not available' : String(value);
}

export function displayAdvisor(student) {
    if (student.assignedAdvisorId === null) return 'Unassigned';
    return displayValue(student.advisorName);
}

export function toSentenceCase(value) {
    if (!value || value === 'none' || value === 'null') return 'Not available';
    const formatted = String(value)
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(' ');
    return formatted.replace(/\bcs\b/gi, 'CS').replace(/\bdmet\b/gi, 'DMET').replace(/\bgpa\b/gi, 'GPA');
}

export function isInactiveStudent(student) {
    return String(student.accountStatus).toLowerCase() === 'inactive';
}

export function studentDirectoryRowClassName(student) {
    return isInactiveStudent(student) ? 'guc-directory-student-row--inactive' : undefined;
}

export function displayStatus(value) {
    if (!value) return 'Not available';
    return toSentenceCase(value);
}

export function displayBlockingStep(value) {
    if (!value || value === 'none' || value === 'null') return '—';
    return String(value)
        .split(/[_\s]+/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(' ');
}

export function displayUpdatedAt(value) {
    if (!value) return 'Not available';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not available';
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
    }).format(date);
}

export function countWithNoun(count, noun) {
    return `${count} ${noun}${Number(count) === 1 ? '' : 's'}`;
}
