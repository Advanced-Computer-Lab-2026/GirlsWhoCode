import { randomBytes } from 'node:crypto';

// In-memory companion/reward/safety store with the same guarantees as the
// MongoDB store (unique grant key, versioned companion updates). Reads the
// milestone outbox written by the Phase 1 memory store. No database is used.
const tick = () => new Promise(resolve => setImmediate(resolve));
const clone = value => structuredClone(value);
const newId = () => randomBytes(12).toString('hex');

export function createPhase2MemoryStore(phase1Store) {
    const companions = new Map();
    const grants = new Map();
    const blocks = [];
    const reports = [];
    const milestones = phase1Store._state.milestones;

    return {
        _state: { companions, grants, blocks, reports },
        companions: {
            async getOrCreate(studentId, defaults) {
                await tick();
                if (!companions.has(studentId)) {
                    companions.set(studentId, { studentId, name: defaults.name, appearance: { ...defaults.appearance }, equipped: {}, version: 0 });
                }
                return clone(companions.get(studentId));
            },
            async replace(studentId, expectedVersion, values) {
                await tick();
                const row = companions.get(studentId);
                if (!row || row.version !== expectedVersion) return null;
                Object.assign(row, clone(values), { version: expectedVersion + 1 });
                return clone(row);
            },
            async findMany(ids) { await tick(); return ids.map(id => companions.get(id)).filter(Boolean).map(clone); },
        },
        milestones: {
            async unconsumed(studentId, limit) {
                await tick();
                return [...milestones.values()].filter(m => String(m.studentId) === String(studentId) && !m.consumedAt)
                    .map(m => { m._id ??= newId(); return clone(m); }).slice(0, limit);
            },
            async totalsBefore(studentId, milestone) {
                await tick();
                const key = m => [new Date(m.occurredAt).getTime(), String(m._id ?? '')];
                const [t, id] = key(milestone);
                const before = [...milestones.values()].filter(m => String(m.studentId) === String(studentId)).filter(m => {
                    const [mt, mid] = key(m);
                    return mt < t || (mt === t && mid < id);
                });
                return { focusMinutes: before.reduce((s, m) => s + Math.max(0, Math.floor(m.payload?.focusMinutes ?? 0)), 0), count: before.length };
            },
            async markConsumed(studentId, id, at) {
                await tick();
                const row = [...milestones.values()].find(m => m._id === id && !m.consumedAt);
                if (row) row.consumedAt = at;
            },
        },
        grants: {
            async insertOnce(doc) {
                await tick();
                if (grants.has(doc.idempotencyKey)) return false;
                grants.set(doc.idempotencyKey, clone(doc));
                return true;
            },
            async totalPoints(studentId) {
                await tick();
                const rows = [...grants.values()].filter(g => String(g.studentId) === String(studentId));
                return { points: rows.reduce((sum, g) => sum + g.points, 0), count: rows.length };
            },
            async foodGranted(studentId) {
                await tick();
                const totals = {};
                for (const g of grants.values()) {
                    if (String(g.studentId) !== String(studentId)) continue;
                    for (const [id, qty] of Object.entries(g.food ?? {})) totals[id] = (totals[id] ?? 0) + qty;
                }
                return totals;
            },
        },
        blocks: {
            async add(blocker, blocked, blockedName) {
                await tick();
                if (!blocks.some(b => b.blocker === String(blocker) && b.blocked === String(blocked))) {
                    blocks.push({ _id: newId(), blocker: String(blocker), blocked: String(blocked), blockedName, createdAt: new Date() });
                }
            },
            async remove(blocker, id) {
                await tick();
                const index = blocks.findIndex(b => b._id === id && b.blocker === String(blocker));
                if (index < 0) return false;
                blocks.splice(index, 1);
                return true;
            },
            async list(blocker) {
                await tick();
                return blocks.filter(b => b.blocker === String(blocker))
                    .map(b => ({ _id: b._id, blockedStudentId: b.blocked, blockedName: b.blockedName, createdAt: b.createdAt }));
            },
            async related(studentId) {
                await tick();
                return blocks.filter(b => b.blocker === String(studentId) || b.blocked === String(studentId))
                    .map(b => (b.blocker === String(studentId) ? b.blocked : b.blocker));
            },
        },
        reports: {
            async create(doc) { await tick(); const row = { _id: newId(), ...clone(doc), createdAt: new Date() }; reports.push(row); return row; },
            async countSince(reporter, since) {
                await tick();
                return reports.filter(r => String(r.reporterStudentId) === String(reporter) && r.createdAt >= since).length;
            },
        },
    };
}
