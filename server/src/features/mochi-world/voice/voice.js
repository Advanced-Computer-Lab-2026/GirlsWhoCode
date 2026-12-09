import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { CafeError } from '../cafe/cafe.js';

// Optional table voice chat via LiveKit (Apache-2.0, LiveKit Cloud or
// self-hosted). The API key/secret stay on the server; the browser receives
// only a short-lived, single-room JWT.
//
// Policy:
// - A token is issued only to a current member of that table (cafe state).
// - Tokens allow publishing the microphone only (no camera, screen or data)
//   and expire quickly; the room name changes whenever anyone leaves the
//   table, so former members cannot reuse an old token.
// - Leaving the table, being removed by a block, disconnecting past the grace
//   period or logging out removes the participant from the LiveKit room.
// - Nothing is recorded: this service never starts LiveKit egress.
// - Microphones are never enabled by the server; the client joins muted.
export const TOKEN_TTL_SECONDS = 60;

export function getVoiceConfig(env = process.env) {
    if (env.MOCHI_WORLD_VOICE_ENABLED !== 'true') return null;
    const url = env.LIVEKIT_URL?.trim();
    const apiKey = env.LIVEKIT_API_KEY?.trim();
    const apiSecret = env.LIVEKIT_API_SECRET?.trim();
    if (!url || !/^wss?:\/\//.test(url) || !apiKey || !apiSecret || apiSecret.length < 32) return null;
    return Object.freeze({ url, apiKey, apiSecret, apiHost: url.replace(/^ws/, 'http') });
}

export function createVoiceService({ config = getVoiceConfig(), cafe, roomService, clock = () => new Date() } = {}) {
    const rooms = config ? roomService ?? new RoomServiceClient(config.apiHost, config.apiKey, config.apiSecret) : null;

    async function kick(room, identity) {
        if (!rooms) return;
        try {
            await rooms.removeParticipant(room, identity);
        } catch (error) {
            // Not found means they were not connected to voice: nothing to revoke.
            if (!/not.?found|404/i.test(String(error?.message ?? error?.status ?? ''))) {
                console.error('[mochi-world voice] revoke failed', error?.message);
            }
        }
    }

    return {
        available: Boolean(config),

        membership(studentId, tableId) {
            const seat = cafe.voiceSeat(studentId);
            const member = seat?.tableId === tableId;
            return { tableId, eligible: member, available: Boolean(config),
                status: config ? (member ? 'AVAILABLE' : 'NOT_A_MEMBER') : 'NOT_CONFIGURED' };
        },

        async issueToken(studentId, tableId) {
            if (!config) throw new CafeError('VOICE_NOT_CONFIGURED', 'Voice chat is not available.');
            const seat = cafe.voiceSeat(studentId);
            if (!seat || seat.tableId !== tableId) throw new CafeError('VOICE_NOT_ALLOWED', 'Sit at this table to join its voice chat.');
            const token = new AccessToken(config.apiKey, config.apiSecret, {
                identity: seat.participantId, name: seat.name, ttl: TOKEN_TTL_SECONDS,
            });
            token.addGrant({
                room: seat.room, roomJoin: true, canSubscribe: true, canPublish: true,
                canPublishSources: [TrackSource.MICROPHONE], canPublishData: false, canUpdateOwnMetadata: false,
                roomRecord: false, roomAdmin: false, roomCreate: false, roomList: false, recorder: false,
            });
            return { url: config.url, token: await token.toJwt(), room: seat.room, identity: seat.participantId,
                expiresAt: new Date(clock().getTime() + TOKEN_TTL_SECONDS * 1000) };
        },

        // Cafe hook: a student left a table (any reason).
        tableLeft({ participantId, room }) {
            return kick(room, participantId);
        },
    };
}
