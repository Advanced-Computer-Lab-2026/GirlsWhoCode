export function displayValue(value) {
    return value === undefined || value === null || value === '' ? 'Not available' : String(value);
}

export function displayAdvisor(student) {
    if (student.assignedAdvisorId === null) return 'Unassigned';
    return displayValue(student.advisorName);
}

export function displayStatus(value) {
    return value ? value.toLowerCase().replaceAll('_', ' ') : 'Not available';
}

export function displayUpdatedAt(value) {
    if (!value) return 'Not available';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not available';
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
    }).format(date);
}
