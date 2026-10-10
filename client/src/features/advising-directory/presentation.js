export function displayValue(value) {
    return value === undefined || value === null || value === '' ? 'Not available' : String(value);
}

export function displayAdvisor(student) {
    if (student.assignedAdvisorId === null) return 'Unassigned';
    return displayValue(student.advisorName);
}

export function toSentenceCase(value) {
    if (!value || value === 'none' || value === 'null') return 'Not available';
    const text = String(value).trim().toLowerCase().replaceAll('_', ' ');
    const formatted = text.charAt(0).toUpperCase() + text.slice(1);
    return formatted.replace(/\bcs\b/g, 'CS').replace(/\bdmet\b/g, 'DMET').replace(/\bgpa\b/g, 'GPA');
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
