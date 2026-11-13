import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createGoogleAuthorization, encryptCredentials, decryptCredentials,
  googleConfig, refreshGoogleAccess, upsertGoogleEvent, removeGoogleEvent } from './googleCalendarProvider.js';

const key = randomBytes(32);
const config = { clientId: 'client', clientSecret: 'secret', redirectUri: 'http://localhost:5000/api/calendar/google/callback', key };

test('OAuth URL uses offline access, PKCE and verified state', () => {
  const url = new URL(createGoogleAuthorization({ config, state: 'random-state', verifier: 'random-verifier' }));
  assert.equal(url.hostname, 'accounts.google.com');
  assert.equal(url.searchParams.get('state'), 'random-state');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(url.searchParams.get('code_challenge'));
  assert.match(url.searchParams.get('scope'), /calendar.events/);
});

test('AES-GCM encryption never exposes refresh token and detects tampering', () => {
  const encrypted = encryptCredentials({ refreshToken: 'never-plaintext' }, key);
  assert.ok(!encrypted.includes('never-plaintext'));
  assert.deepEqual(decryptCredentials(encrypted, key), { refreshToken: 'never-plaintext' });
  assert.throws(() => decryptCredentials(encrypted.slice(0, -1) + 'A', key), { code: 'CALENDAR_CREDENTIALS_UNAVAILABLE' });
});

test('invalid secret key fails closed', () => {
  assert.throws(() => googleConfig({ GOOGLE_CALENDAR_CLIENT_ID: 'x', GOOGLE_CALENDAR_CLIENT_SECRET: 'y', GOOGLE_CALENDAR_REDIRECT_URI: 'http://localhost:5000', GOOGLE_CALENDAR_TOKEN_KEY: 'bad' }), { code: 'CALENDAR_CONFIG_INVALID' });
});

test('expired refresh token becomes reauthentication requirement', async () => {
  await assert.rejects(() => refreshGoogleAccess({ config, refreshToken: 'revoked', fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) }) }), { code: 'GOOGLE_REAUTH_REQUIRED' });
});

test('upsert recovers missing event and is idempotent on re-run', async () => {
  const methods = [];
  let exists = false;
  const mockFetch = async (_url, init) => {
    methods.push(init.method);
    if (init.method === 'PUT' && !exists) return { ok: false, status: 404, json: async () => ({}) };
    if (init.method === 'POST') exists = true;
    return { ok: true, status: 200, json: async () => ({ id: 'testevent' }) };
  };
  const event = { id: 'acl0123456789', summary: 'Test' };
  await upsertGoogleEvent({ accessToken: 'token', event, fetchImpl: mockFetch });
  await upsertGoogleEvent({ accessToken: 'token', event, fetchImpl: mockFetch });
  assert.deepEqual(methods, ['PUT', 'POST', 'PUT']);
  await removeGoogleEvent({ accessToken: 'token', eventId: event.id, fetchImpl: mockFetch });
  assert.equal(methods.at(-1), 'DELETE');
});
