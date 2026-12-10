import assert from 'node:assert/strict';
import test from 'node:test';
import { createVoiceService, getVoiceConfig, TOKEN_TTL_SECONDS } from '../src/features/mochi-world/voice/voice.js';

// Unit tests for LiveKit token issuing. No LiveKit server is contacted.
const config = Object.freeze({ url: 'ws://127.0.0.1:7880', apiKey: 'APItestkey', apiSecret: 'x'.repeat(48), apiHost: 'http://127.0.0.1:7880' });
const seat = { tableId: 'flex-1', room: 'mw-study-cafe-flex-1-3', participantId: 'p-1', name: 'Alpha' };
const cafe = { voiceSeat: studentId => (studentId === 'member' ? seat : null) };
const claims = jwt => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());

test('voice: tokens live for 30 seconds and name exactly one room', async () => {
    assert.equal(TOKEN_TTL_SECONDS, 30);
    const now = new Date('2026-12-09T12:00:00Z');
    const voice = createVoiceService({ config, cafe, roomService: {}, clock: () => now });
    const issued = await voice.issueToken('member', 'flex-1');
    const c = claims(issued.token);
    assert.equal(c.exp - c.nbf, 30);
    assert.equal(issued.expiresAt.getTime() - now.getTime(), 30_000);
    assert.equal(c.video.room, seat.room);
    assert.equal(c.video.roomJoin, true);
    assert.equal(c.video.roomAdmin, false);
    assert.equal(c.video.roomCreate, false);
    assert.deepEqual(c.video.canPublishSources, ['microphone']);
    assert.equal(c.video.canPublishData, false);
    assert.equal(c.sub, seat.participantId);
});

test('voice: only current table members get a token', async () => {
    const voice = createVoiceService({ config, cafe, roomService: {} });
    await assert.rejects(voice.issueToken('stranger', 'flex-1'), error => error.code === 'VOICE_NOT_ALLOWED');
    await assert.rejects(voice.issueToken('member', 'flex-2'), error => error.code === 'VOICE_NOT_ALLOWED');
});

test('voice: configuration requires explicit enablement and a strong secret', () => {
    const base = { MOCHI_WORLD_VOICE_ENABLED: 'true', LIVEKIT_URL: 'ws://127.0.0.1:7880', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's'.repeat(32) };
    assert.ok(getVoiceConfig(base));
    assert.equal(getVoiceConfig({ ...base, MOCHI_WORLD_VOICE_ENABLED: 'false' }), null);
    assert.equal(getVoiceConfig({ ...base, LIVEKIT_API_SECRET: 'short' }), null);
    assert.equal(getVoiceConfig({ ...base, LIVEKIT_URL: 'http://not-websocket' }), null);
});
