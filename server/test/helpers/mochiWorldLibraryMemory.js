// In-memory stand-in for the library Mongo store (tests only; no database).
export function memoryStore() {
    const rows = new Map();
    const gens = [];
    let n = 0;
    const clone = v => structuredClone(v);
    return {
        rows, gens,
        async count(studentId) { return [...rows.values()].filter(r => String(r.studentId) === studentId).length; },
        async create(doc) {
            const id = (++n).toString(16).padStart(24, '0');
            const row = { ...clone(doc), _id: id, createdAt: new Date(), updatedAt: new Date() };
            rows.set(id, row);
            return clone(row);
        },
        async list(studentId) { return [...rows.values()].filter(r => String(r.studentId) === studentId).map(clone); },
        async get(studentId, id) { const r = rows.get(id); return r && String(r.studentId) === studentId ? clone(r) : null; },
        async update(studentId, id, set) {
            const r = rows.get(id);
            if (!r || String(r.studentId) !== studentId) return null;
            for (const [k, v] of Object.entries(set)) {
                const path = k.split('.');
                let o = r;
                while (path.length > 1) o = o[path.shift()];
                o[path[0]] = clone(v);
            }
            r.updatedAt = new Date();
            return clone(r);
        },
        async remove(studentId, id) {
            const r = rows.get(id);
            if (!r || String(r.studentId) !== studentId) return false;
            rows.delete(id);
            return true;
        },
        async countGenerationsSince(studentId, since) { return gens.filter(g => g.studentId === studentId && g.at >= since).length; },
        async logGeneration(doc) { const g = { ...doc, _id: gens.length, at: new Date() }; gens.push(g); return g; },
        async setGenerationStatus(id, status, failureCode = null) { gens[id].status = status; gens[id].failureCode = failureCode; },
    };
}
