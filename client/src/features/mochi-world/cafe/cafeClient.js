import { io } from 'socket.io-client';
import { cafeSocketTarget } from '../../../api/mochiWorld.js';

// Networking + state for the study cafe. Independent of React and of the
// renderer: it exposes a subscribe/getState store and promise-based actions.
export function createCafeClient() {
    let socket = null;
    let wantEntered = false;
    let state = { status: 'idle', self: null, participants: [], tables: [], invitations: [], error: null };
    const listeners = new Set();
    const set = patch => { state = { ...state, ...patch }; listeners.forEach(l => l(state)); };
    const upsert = p => set({ participants: [...state.participants.filter(o => o.participantId !== p.participantId), p] });
    const patchParticipant = (id, patch) => {
        if (state.self?.participantId === id) set({ self: { ...state.self, ...patch } });
        else set({ participants: state.participants.map(p => (p.participantId === id ? { ...p, ...patch } : p)) });
    };
    const applySnapshot = snapshot => set({ self: snapshot.self, participants: snapshot.participants, tables: snapshot.tables });

    async function call(event, payload = {}) {
        if (!socket?.connected) throw new Error('You are not connected to the cafe.');
        const response = await socket.timeout(8000).emitWithAck(event, payload);
        if (!response?.ok) throw Object.assign(new Error(response?.error?.message ?? 'Action failed.'), { code: response?.error?.code });
        return response.data;
    }

    async function enter() {
        wantEntered = true;
        const result = await call('cafe:enter');
        applySnapshot(result.snapshot);
        set({ status: 'connected', error: null });
        return result;
    }

    function connect() {
        if (socket) return;
        const { origin, path } = cafeSocketTarget();
        set({ status: 'connecting', error: null });
        socket = io(origin, { path, withCredentials: true, transports: ['websocket', 'polling'], reconnectionDelayMax: 8000 });
        socket.on('connect', () => { if (wantEntered) enter().catch(error => set({ error: error.message })); else set({ status: 'ready' }); });
        socket.on('connect_error', error => set({ status: 'error', error: error.message === 'UNAUTHORIZED'
            ? 'Please sign in as a student to enter the cafe.' : 'Could not reach the cafe. Retrying…' }));
        socket.on('disconnect', () => set({ status: wantEntered ? 'reconnecting' : 'idle' }));
        socket.on('cafe:state', applySnapshot);
        socket.on('cafe:participant:joined', upsert);
        socket.on('cafe:participant:updated', upsert);
        socket.on('cafe:self:updated', self => set({ self }));
        socket.on('cafe:participant:moved', m => patchParticipant(m.participantId, m));
        socket.on('cafe:participant:left', ({ participantId }) =>
            set({ participants: state.participants.filter(p => p.participantId !== participantId) }));
        socket.on('table:updated', table => set({ tables: state.tables.map(t => (t.id === table.id ? table : t)) }));
        socket.on('table:invited', invite => set({ invitations: [...state.invitations.filter(i => i.tableId !== invite.tableId), invite] }));
        socket.on('cafe:left', () => { wantEntered = false; set({ status: 'ready', self: null, participants: [] }); });
        socket.on('cafe:session-ended', () => { wantEntered = false; set({ status: 'error', error: 'Your session ended. Please sign in again.' }); });
    }

    return {
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        getState: () => state,
        connect,
        enter,
        async leave() { await call('cafe:leave'); wantEntered = false; set({ self: null, participants: [], status: 'ready' }); },
        async move(x, y) {
            const result = await call('cafe:move', { x, y });
            set({ self: { ...state.self, ...result, tableId: null } });
            return result;
        },
        async joinTable(tableId) {
            const result = await call('table:join', { tableId });
            set({ self: { ...state.self, ...result.seat, tableId }, invitations: state.invitations.filter(i => i.tableId !== tableId) });
            return result;
        },
        async leaveTable() { await call('table:leave'); set({ self: { ...state.self, tableId: null } }); },
        configureTable: (mode, courseOfferingId = null) => call('table:configure', { mode, courseOfferingId }),
        invite: participantId => call('table:invite', { participantId }),
        startSharedFocus: plannedMinutes => call('table:focus:start', { plannedMinutes }),
        joinSharedFocus: () => call('table:focus:join'),
        voiceMembership: tableId => call('table:voice:membership', { tableId }),
        voiceToken: tableId => call('table:voice:token', { tableId }),
        block: participantId => call('safety:block', { participantId }),
        report: (participantId, reason, details) => call('safety:report', { participantId, reason, details }),
        dismissInvitation: tableId => set({ invitations: state.invitations.filter(i => i.tableId !== tableId) }),
        disconnect() { wantEntered = false; socket?.disconnect(); socket = null; set({ status: 'idle', self: null, participants: [] }); },
    };
}
