export function appointmentReminder(a, now) {
    const remaining = +new Date(a.start) - +now;
    return a.status === 'confirmed' && remaining > 0 && remaining <= 30 * 60_000;
}
export function taskReminder(t, now) {
    if (t.completedAt || !t.deadline) return null;
    const remaining = +new Date(t.deadline) - +now;
    if (!Number.isFinite(remaining)) return null;
    if (remaining <= 0) return 'TASK_OVERDUE';
    return remaining <= 24 * 60 * 60_000 ? 'TASK_DUE' : null;
}
