// Merge only compatible server-produced statistics within the same named scope.
// Preserve distinct pages, students, conflicting snapshots and destinations.
export function mergeAcademicCards(cards) {
    const merged = [];
    for (const card of cards) {
        if (merged.some(existing => JSON.stringify(existing) === JSON.stringify(card))) continue;
        if (card.type !== 'statistics' || !card.title.startsWith('Academic operations — ')) {
            merged.push(card); continue;
        }
        const index = merged.findIndex(existing => existing.type === 'statistics' && existing.title === card.title
            && JSON.stringify(existing.navigation) === JSON.stringify(card.navigation)
            && (!existing.data.students || !card.data.students || JSON.stringify(existing.data.students) === JSON.stringify(card.data.students))
            && !existing.data.metrics.some(m => card.data.metrics.some(n => n.label === m.label && n.value !== m.value)));
        if (index < 0) { merged.push(card); continue; }
        const previous = merged[index];
        const metrics = [...new Map([...previous.data.metrics, ...card.data.metrics].map(metric => [metric.label, metric])).values()];
        if (metrics.length > 12) { merged.push(card); continue; }
        merged[index] = { ...previous, data: { metrics, ...((previous.data.students || card.data.students) ? { students: previous.data.students || card.data.students } : {}) } };
    }
    return merged;
}
