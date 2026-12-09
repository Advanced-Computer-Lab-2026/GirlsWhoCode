import { randomBytes } from 'node:crypto';
import { loadMap } from './map.js';

// Transport-independent state engine for the single shared study cafe.
// It holds presence in memory (one process). Socket handling lives in
// socket.js; persistence (companions, blocks, sessions) is delegated.
//
// Privacy: the public projection of a participant contains only an opaque
// participantId, the companion name/appearance, position, table and a
// coarse focus state. Student ids, real names, goals, grades and schedules
// are never included.
export class CafeError extends Error {
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const fail = (code, message) => { throw new CafeError(code, message); };
const MODES = ['OPEN', 'COURSE', 'PRIVATE'];

export function createCafe({
    mapConfig,
    phase1,                 // Phase 1 Mochi's World service (focus sessions)
    companions,             // { publicProfile(studentId) }
    safety,                 // { related(studentId) -> studentIds }
    academic,               // { registeredCourses(identity, now) }
    clock = () => new Date(),
    reconnectGraceMs = 20_000,
    emit: initialEmit = () => {}, // emit(recipientStudentId, event, payload)
    timers = { setTimeout, clearTimeout },
    // Phase 3: notified when a student leaves a table (voice revocation).
    onTableLeft = () => {},
} = {}) {
    let emit = initialEmit;
    const geometry = loadMap(mapConfig);
    const participants = new Map();        // studentId -> participant
    const byPublicId = new Map();          // participantId -> studentId
    const blocks = new Map();              // studentId -> Set(studentId) (either direction)
    const tables = new Map(geometry.map.tables.map(t => [t.id, {
        ...t, mode: t.kind === 'GENERAL' ? 'OPEN' : null, courseOfferingId: null, courseCode: null,
        hostStudentId: null, members: new Map(), invites: new Set(), shared: null,
        // Voice room generation. Rotated whenever anyone leaves, so a former
        // member can never rejoin the old room with a still-valid token.
        voiceEpoch: 1,
    }]));

    const voiceRoomName = (tableId, epoch) => `mw-${geometry.map.id}-${tableId}-${epoch}`;
    const blockedBetween = (a, b) => blocks.get(a)?.has(b) ?? false;
    const publicParticipant = p => ({
        participantId: p.participantId, name: p.profile.name, appearance: p.profile.appearance, equipped: p.profile.equipped,
        x: p.x, y: p.y, facing: p.facing, tableId: p.tableId, connected: p.sockets > 0,
        focus: p.focus ? { state: p.focus.state, shared: Boolean(p.focus.sharedSessionId) } : null,
    });
    const publicTable = (t, viewer) => ({
        id: t.id, label: t.label, kind: t.kind, mode: t.mode, courseCode: t.mode === 'COURSE' ? t.courseCode : null,
        capacity: t.seats.length, seatsTaken: t.members.size,
        members: [...t.members.keys()].filter(s => !blockedBetween(viewer, s)).map(s => participants.get(s)?.participantId).filter(Boolean),
        hostParticipantId: t.hostStudentId ? participants.get(t.hostStudentId)?.participantId ?? null : null,
        invited: viewer ? t.invites.has(viewer) : false,
        sharedSession: t.shared ? { id: t.shared.id, plannedMinutes: t.shared.plannedMinutes, startedAt: t.shared.startedAt,
            // Members currently in an open Phase 1 session linked to this shared session.
            participants: [...t.members.keys()].filter(s => participants.get(s)?.focus?.sharedSessionId === t.shared.id).length } : null,
        voiceRoomVersion: t.voiceEpoch,
    });

    // Broadcast to everyone present except students in a block relationship.
    function broadcast(event, payloadFor, { about } = {}) {
        for (const viewer of participants.keys()) {
            if (about && (about === viewer || blockedBetween(viewer, about))) continue;
            emit(viewer, event, payloadFor(viewer));
        }
    }
    const tableChanged = table => broadcast('table:updated', viewer => publicTable(table, viewer));

    function snapshotFor(viewer) {
        return {
            map: { id: geometry.map.id, version: geometry.map.version },
            self: publicParticipant(participants.get(viewer)),
            participants: [...participants.values()]
                .filter(p => p.studentId !== viewer && !blockedBetween(viewer, p.studentId)).map(publicParticipant),
            tables: [...tables.values()].map(t => publicTable(t, viewer)),
        };
    }

    function require(studentId) {
        const p = participants.get(studentId);
        if (!p) fail('NOT_IN_CAFE', 'Enter the cafe first.');
        return p;
    }
    function resolveTarget(participantId) {
        const studentId = byPublicId.get(participantId);
        if (!studentId || !participants.has(studentId)) fail('PARTICIPANT_NOT_FOUND', 'That student is no longer here.');
        return { studentId, name: participants.get(studentId).profile.name };
    }

    function removeFromTable(p, { silent = false } = {}) {
        const table = p.tableId && tables.get(p.tableId);
        p.tableId = null;
        if (!table) return;
        table.members.delete(p.studentId);
        const previousEpoch = table.voiceEpoch;
        table.voiceEpoch += 1;
        onTableLeft({ studentId: p.studentId, participantId: p.participantId, tableId: table.id, room: voiceRoomName(table.id, previousEpoch) });
        if (table.members.size === 0) {
            if (table.kind === 'FLEX') Object.assign(table, { mode: null, courseOfferingId: null, courseCode: null });
            table.hostStudentId = null;
            table.invites.clear();
            table.shared = null;
        } else if (table.hostStudentId === p.studentId) {
            table.hostStudentId = table.members.keys().next().value;
        }
        if (!silent) tableChanged(table);
    }

    function remove(studentId) {
        const p = participants.get(studentId);
        if (!p) return;
        if (p.graceTimer) timers.clearTimeout(p.graceTimer);
        removeFromTable(p);
        participants.delete(studentId);
        broadcast('cafe:participant:left', () => ({ participantId: p.participantId }), { about: studentId });
    }

    async function refreshBlocks(studentId) {
        const related = new Set((await safety.related(studentId)).map(String));
        blocks.set(studentId, related);
        for (const other of related) {
            if (!blocks.has(other)) blocks.set(other, new Set());
            blocks.get(other).add(studentId);
        }
        // Remove stale reverse entries.
        for (const [other, set] of blocks) if (other !== studentId && set.has(studentId) && !related.has(other)) set.delete(studentId);
    }

    return {
        geometry,
        publicMap: () => geometry.map,
        setEmitter(fn) { emit = fn; },

        // A socket for an authenticated student connected (or reconnected).
        async enter(identity) {
            const studentId = identity.studentId;
            let p = participants.get(studentId);
            if (p) {
                if (p.graceTimer) { timers.clearTimeout(p.graceTimer); p.graceTimer = null; }
                p.sockets += 1;
                p.identity = identity;
                broadcast('cafe:participant:updated', () => publicParticipant(p), { about: studentId });
                return { snapshot: snapshotFor(studentId), resumed: true };
            }
            const [profile, , active] = await Promise.all([companions.publicProfile(studentId), refreshBlocks(studentId),
                phase1.activeSession(identity).catch(() => null)]);
            if (participants.has(studentId)) return this.enter(identity); // raced with another tab
            const used = new Set([...participants.values()].map(o => `${o.x},${o.y}`));
            const spawn = geometry.map.spawns.find(s => !used.has(`${s.x},${s.y}`)) ?? geometry.map.spawns[0];
            const participantId = randomBytes(9).toString('base64url');
            p = { studentId, participantId, identity, profile, x: spawn.x, y: spawn.y, facing: 'down',
                tableId: null, sockets: 1, graceTimer: null,
                focus: active?.session ? { state: active.session.state, sharedSessionId: active.session.sharedSessionId ?? null } : null };
            participants.set(studentId, p);
            byPublicId.set(participantId, studentId);
            broadcast('cafe:participant:joined', () => publicParticipant(p), { about: studentId });
            return { snapshot: snapshotFor(studentId), resumed: false };
        },

        // A socket closed. The avatar stays (shown disconnected) for a grace
        // period so a refresh or brief network loss resumes seamlessly.
        disconnect(studentId) {
            const p = participants.get(studentId);
            if (!p) return;
            p.sockets = Math.max(0, p.sockets - 1);
            if (p.sockets > 0) return;
            broadcast('cafe:participant:updated', () => publicParticipant(p), { about: studentId });
            p.graceTimer = timers.setTimeout(() => remove(studentId), reconnectGraceMs);
        },

        leave(studentId) { remove(studentId); return { left: true }; },

        // One orthogonal step onto a walkable tile. Moving away from a seat
        // leaves the table.
        move(studentId, target) {
            const p = require(studentId);
            if (!Number.isInteger(target?.x) || !Number.isInteger(target?.y)) fail('INVALID_MOVE', 'Invalid position.');
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            if (Math.abs(dx) + Math.abs(dy) !== 1) fail('INVALID_MOVE', 'Move one tile at a time.');
            if (!geometry.walkable(target)) fail('INVALID_MOVE', 'That tile is blocked.');
            if (p.tableId) removeFromTable(p);
            p.x = target.x;
            p.y = target.y;
            p.facing = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
            broadcast('cafe:participant:moved', () => ({ participantId: p.participantId, x: p.x, y: p.y, facing: p.facing,
                tableId: p.tableId }), { about: studentId });
            return { x: p.x, y: p.y, facing: p.facing };
        },

        async joinTable(studentId, tableId) {
            const p = require(studentId);
            const table = tables.get(tableId);
            if (!table) fail('TABLE_NOT_FOUND', 'That table does not exist.');
            if (p.tableId === tableId) return { table: publicTable(table, studentId) };
            // Asynchronous eligibility first; all checks that depend on shared
            // state are repeated synchronously below, so concurrent joins can
            // never exceed capacity.
            let courses = null;
            if (table.mode === 'COURSE') {
                courses = (await academic.registeredCourses(p.identity, clock())).courses;
            }
            if (!participants.has(studentId)) fail('NOT_IN_CAFE', 'Enter the cafe first.');
            if (table.members.size >= table.seats.length) fail('TABLE_FULL', 'This table is full.');
            if (table.mode === 'COURSE' && courses
                && !courses.some(c => c.courseOfferingId === table.courseOfferingId)) {
                fail('TABLE_RESTRICTED', 'This table is for students registered in its course.');
            }
            if (table.mode === 'COURSE' && !courses) fail('TABLE_CHANGED', 'This table changed. Please try again.');
            if (table.mode === 'PRIVATE' && !table.invites.has(studentId)) fail('TABLE_RESTRICTED', 'This table is invitation only.');
            if ([...table.members.keys()].some(member => blockedBetween(member, studentId))) {
                fail('TABLE_UNAVAILABLE', 'You cannot join this table.');
            }
            if (p.tableId) removeFromTable(p);
            const taken = new Set([...table.members.values()]);
            const seatIndex = table.seats.findIndex((_, i) => !taken.has(i));
            table.members.set(studentId, seatIndex);
            table.invites.delete(studentId);
            if (!table.hostStudentId) table.hostStudentId = studentId;
            if (table.kind === 'FLEX' && !table.mode) table.mode = 'OPEN';
            p.tableId = tableId;
            p.x = table.seats[seatIndex].x;
            p.y = table.seats[seatIndex].y;
            broadcast('cafe:participant:moved', () => ({ participantId: p.participantId, x: p.x, y: p.y, facing: p.facing,
                tableId }), { about: studentId });
            tableChanged(table);
            return { table: publicTable(table, studentId), seat: table.seats[seatIndex] };
        },

        leaveTable(studentId) {
            const p = require(studentId);
            if (!p.tableId) fail('NOT_AT_TABLE', 'You are not at a table.');
            removeFromTable(p);
            return { left: true };
        },

        // Only the host of a FLEX table, while alone, may change its mode.
        async configureTable(studentId, { mode, courseOfferingId = null }) {
            const p = require(studentId);
            const table = p.tableId && tables.get(p.tableId);
            if (!table) fail('NOT_AT_TABLE', 'Sit at a table first.');
            if (table.kind !== 'FLEX') fail('TABLE_FIXED', 'This table is always open to everyone.');
            if (table.hostStudentId !== studentId) fail('NOT_HOST', 'Only the table host can change it.');
            if (!MODES.includes(mode)) fail('INVALID_TABLE_MODE', 'Choose open, course or private.');
            let course = null;
            if (mode === 'COURSE') {
                const { courses } = await academic.registeredCourses(p.identity, clock());
                course = courses.find(c => c.courseOfferingId === courseOfferingId);
                if (!course) fail('TABLE_RESTRICTED', 'Choose one of your registered courses.');
            }
            if (table.members.size !== 1 || table.hostStudentId !== studentId) {
                fail('TABLE_OCCUPIED', 'You can change the table only while you are alone at it.');
            }
            Object.assign(table, { mode, courseOfferingId: course?.courseOfferingId ?? null, courseCode: course?.code ?? null });
            tableChanged(table);
            return { table: publicTable(table, studentId) };
        },

        invite(studentId, participantId) {
            const p = require(studentId);
            const table = p.tableId && tables.get(p.tableId);
            if (!table || table.hostStudentId !== studentId) fail('NOT_HOST', 'Only the table host can invite.');
            const target = resolveTarget(participantId);
            // Do not reveal a block: report success but deliver nothing.
            if (!blockedBetween(studentId, target.studentId)) {
                table.invites.add(target.studentId);
                emit(target.studentId, 'table:invited', { tableId: table.id, label: table.label, from: p.profile.name });
                emit(target.studentId, 'table:updated', publicTable(table, target.studentId));
            }
            return { invited: true };
        },

        resolveTarget,

        // Shared focus: a table-level announcement. Each member who joins gets
        // an ordinary Phase 1 focus session (linked by sharedSessionId), so
        // timing, credit and rewards stay in the single Phase 1 system.
        async startSharedFocus(studentId, { plannedMinutes }) {
            const p = require(studentId);
            const table = p.tableId && tables.get(p.tableId);
            if (!table) fail('NOT_AT_TABLE', 'Sit at a table first.');
            const now = clock();
            if (table.shared && now - table.shared.startedAt < table.shared.plannedMinutes * 60_000) {
                fail('SHARED_SESSION_ACTIVE', 'This table already has a shared focus session.');
            }
            table.shared = { id: randomBytes(8).toString('hex'), plannedMinutes, startedAt: now,
                courseOfferingId: table.mode === 'COURSE' ? table.courseOfferingId : null };
            tableChanged(table);
            return this.joinSharedFocus(studentId);
        },

        async joinSharedFocus(studentId) {
            const p = require(studentId);
            const table = p.tableId && tables.get(p.tableId);
            if (!table) fail('NOT_AT_TABLE', 'Sit at a table first.');
            const shared = table.shared;
            if (!shared) fail('NO_SHARED_SESSION', 'There is no shared focus session at this table.');
            const result = await phase1.startSession(p.identity, {
                requestId: `shared-${shared.id}`, plannedMinutes: shared.plannedMinutes,
                courseOfferingId: shared.courseOfferingId, sharedSessionId: shared.id,
            });
            if (participants.get(studentId) === p && ['ACTIVE', 'PAUSED', 'BREAK'].includes(result.session.state)) {
                p.focus = { state: result.session.state, sharedSessionId: result.session.sharedSessionId ?? null };
            }
            tableChanged(table);
            return { session: result.session, sharedSessionId: shared.id };
        },

        // Called by the Phase 1 service whenever a student's session changes.
        sessionChanged(studentId, session) {
            const p = participants.get(studentId);
            if (!p) return;
            const open = session && ['ACTIVE', 'PAUSED', 'BREAK'].includes(session.state);
            p.focus = open ? { state: session.state, sharedSessionId: session.sharedSessionId ?? null } : null;
            if (p.tableId && tables.get(p.tableId)?.shared) tableChanged(tables.get(p.tableId));
            broadcast('cafe:participant:updated', () => publicParticipant(p), { about: studentId });
            emit(studentId, 'cafe:self:updated', publicParticipant(p));
        },

        appearanceChanged(studentId, profile) {
            const p = participants.get(studentId);
            if (!p) return;
            p.profile = profile;
            broadcast('cafe:participant:updated', () => publicParticipant(p), { about: studentId });
            emit(studentId, 'cafe:self:updated', publicParticipant(p));
        },

        // Re-read blocks after a change and re-send snapshots so newly blocked
        // students disappear from each other's view immediately.
        async blocksChanged(a, b) {
            await refreshBlocks(a);
            // Split shared tables first, so the snapshots below already show the blocked student unseated.
            for (const table of tables.values()) {
                if (table.members.has(a) && table.members.has(b) && blockedBetween(a, b)) {
                    const pb = participants.get(b);
                    if (pb) removeFromTable(pb);
                }
            }
            for (const id of [a, b]) if (participants.has(id)) emit(id, 'cafe:state', snapshotFor(id));
        },

        // Voice preparation: authenticated membership for a later voice
        // provider. No audio transport exists and nothing activates a microphone.
        voiceMembership(studentId, tableId) {
            const table = tables.get(tableId);
            const member = Boolean(table?.members.has(studentId));
            return {
                tableId, eligible: member, transport: null, status: 'NOT_AVAILABLE',
                members: member ? [...table.members.keys()].filter(s => !blockedBetween(studentId, s))
                    .map(s => participants.get(s)?.participantId).filter(Boolean) : [],
            };
        },

        // Phase 3: the voice room a student may currently join, or null.
        voiceSeat(studentId) {
            const p = participants.get(studentId);
            const table = p?.tableId && tables.get(p.tableId);
            if (!table || !table.members.has(studentId)) return null;
            return { tableId: table.id, room: voiceRoomName(table.id, table.voiceEpoch), participantId: p.participantId, name: p.profile.name };
        },

        snapshotFor,
        _debug: { participants, tables },
    };
}
