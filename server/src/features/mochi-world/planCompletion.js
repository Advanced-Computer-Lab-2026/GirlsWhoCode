// Completion is a read projection of a student's linked completed focus sessions.
// Historical plan records are left intact; ended-early sessions do not qualify.
export function markCompletedPlans(items, completedIds) {
    const completed = new Set(completedIds.map(String));
    return items.map(item => item.status === 'PLANNED' && completed.has(String(item._id))
        ? { ...item, status: 'COMPLETED' } : item);
}
