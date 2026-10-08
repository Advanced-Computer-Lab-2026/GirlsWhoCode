// Feature-local formatting keeps the draft academic-records branch independent.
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
