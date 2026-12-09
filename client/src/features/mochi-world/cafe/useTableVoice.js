import { useCallback, useEffect, useRef, useState } from 'react';

// Optional table voice chat (LiveKit). Rules enforced here:
// - Joining requires an explicit click after a consent dialog.
// - The microphone is never enabled automatically: students join muted and
//   rejoin muted after any reconnect; only the Unmute button enables it.
// - The browser only ever receives a short-lived token from the server.
// - Leaving the table, leaving the cafe or signing out disconnects voice.
// - The LiveKit SDK is downloaded only when a student chooses to join.
const IDLE = { status: 'idle', micOn: false, deafened: false, speaking: [], members: [], notice: null };

export function useTableVoice({ client, tableId, roomVersion }) {
    const [voice, setVoice] = useState(IDLE);
    const roomRef = useRef(null);
    const audioRef = useRef(null);
    const deafenedRef = useRef(false);
    const joinedRef = useRef(null); // { tableId, roomVersion }

    const syncMembers = useCallback(room => {
        setVoice(v => ({ ...v, members: [...room.remoteParticipants.values()].map(p => p.identity) }));
    }, []);

    const teardown = useCallback(() => {
        const room = roomRef.current;
        roomRef.current = null;
        joinedRef.current = null;
        if (room) room.disconnect();
        audioRef.current?.replaceChildren();
    }, []);

    const connect = useCallback(async (targetTable, notice = null) => {
        teardown();
        setVoice({ ...IDLE, status: 'connecting', deafened: deafenedRef.current });
        let issued;
        try {
            issued = await client.voiceToken(targetTable);
        } catch (error) {
            setVoice({ ...IDLE, status: 'error', notice: error.message || 'Voice chat is not available.' });
            return;
        }
        let sdk;
        try {
            sdk = await import('livekit-client');
        } catch {
            setVoice({ ...IDLE, status: 'error', notice: 'Could not load voice chat. The cafe still works without it.' });
            return;
        }
        const { DisconnectReason, Room, RoomEvent, Track } = sdk;
        const room = new Room({ adaptiveStream: false, dynacast: false });
        roomRef.current = room;
        joinedRef.current = { tableId: targetTable, roomVersion: issued.room };
        room.on(RoomEvent.TrackSubscribed, track => {
            if (track.kind !== Track.Kind.Audio) return;
            const element = track.attach();
            element.muted = deafenedRef.current;
            audioRef.current?.append(element);
        });
        room.on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(el => el.remove()));
        room.on(RoomEvent.ParticipantConnected, () => syncMembers(room));
        room.on(RoomEvent.ParticipantDisconnected, () => syncMembers(room));
        room.on(RoomEvent.ActiveSpeakersChanged, speakers =>
            setVoice(v => ({ ...v, speaking: speakers.map(p => p.identity) })));
        room.on(RoomEvent.Disconnected, reason => {
            if (roomRef.current !== room) return;
            roomRef.current = null;
            joinedRef.current = null;
            audioRef.current?.replaceChildren();
            setVoice({ ...IDLE, notice: reason === DisconnectReason.PARTICIPANT_REMOVED
                ? 'You were disconnected from table voice.' : reason === DisconnectReason.CLIENT_INITIATED ? null
                    : 'Table voice disconnected.' });
        });
        try {
            await room.connect(issued.url, issued.token, { autoSubscribe: true });
            if (roomRef.current !== room) return;
            syncMembers(room);
            setVoice(v => ({ ...v, status: 'connected', micOn: false, notice }));
        } catch {
            if (roomRef.current === room) teardown();
            setVoice({ ...IDLE, status: 'error', notice: 'Could not connect to table voice. The cafe still works without it.' });
        }
    }, [client, syncMembers, teardown]);

    const join = useCallback(() => (tableId ? connect(tableId) : undefined), [connect, tableId]);

    const leave = useCallback(() => {
        teardown();
        setVoice(IDLE);
    }, [teardown]);

    const setMic = useCallback(async enabled => {
        const room = roomRef.current;
        if (!room) return;
        try {
            await room.localParticipant.setMicrophoneEnabled(enabled);
            setVoice(v => ({ ...v, micOn: enabled }));
        } catch (error) {
            const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
            setVoice(v => ({ ...v, micOn: false, notice: denied
                ? 'Microphone access was blocked. You can still listen; allow the microphone in your browser settings to speak.'
                : 'No microphone could be started. You can still listen.' }));
        }
    }, []);

    const toggleDeafen = useCallback(() => {
        deafenedRef.current = !deafenedRef.current;
        audioRef.current?.querySelectorAll('audio').forEach(el => { el.muted = deafenedRef.current; });
        setVoice(v => ({ ...v, deafened: deafenedRef.current }));
        if (deafenedRef.current) setMic(false);
    }, [setMic]);

    // Leaving the table (or the cafe) ends voice. When the table's voice room
    // rotates because someone left, move to the new room, muted.
    useEffect(() => {
        const joined = joinedRef.current;
        if (!joined) return;
        if (joined.tableId !== tableId) { leave(); return; }
        if (roomVersion != null && !String(joined.roomVersion).endsWith(`-${roomVersion}`)) {
            connect(tableId, 'Someone left the table, so voice reconnected. You are muted.');
        }
    }, [tableId, roomVersion, connect, leave]);

    useEffect(() => () => teardown(), [teardown]);

    return { voice, audioRef, join, leave, mute: () => setMic(false), unmute: () => setMic(true), toggleDeafen };
}
