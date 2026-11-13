import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { calendarError } from './calendarSyncPolicy.js';

export const GOOGLE_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export function googleConfig(env = process.env) {
  const { GOOGLE_CALENDAR_CLIENT_ID: clientId, GOOGLE_CALENDAR_CLIENT_SECRET: clientSecret, GOOGLE_CALENDAR_REDIRECT_URI: redirectUri, GOOGLE_CALENDAR_TOKEN_KEY: key } = env;
  const configured = Boolean(clientId && clientSecret && redirectUri && key);
  if (!configured) return null;
  let encryptionKey;
  try { encryptionKey = Buffer.from(key, 'base64'); } catch { /* invalid key below */ }
  if (encryptionKey?.length !== 32) {
    throw calendarError(503, 'CALENDAR_CONFIG_INVALID', 'Calendar encryption must use a 32-byte base64 key.');
  }
  let redirect;
  try { redirect = new URL(redirectUri); } catch { throw calendarError(503, 'CALENDAR_CONFIG_INVALID', 'Google Calendar redirect URI is invalid.'); }
  if (redirect.protocol !== 'https:' && !(redirect.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(redirect.hostname))) {
    throw calendarError(503, 'CALENDAR_CONFIG_INVALID', 'Google Calendar redirect URI must use HTTPS (except on localhost).');
  }
  return { clientId, clientSecret, redirectUri: redirect.toString(), key: encryptionKey };
}

export function encryptCredentials(credentials, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(credentials), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptCredentials(encrypted, key) {
  try {
    const [version, iv, tag, ciphertext] = encrypted.split('.');
    if (version !== 'v1') throw new Error('Unsupported credentials format');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8'));
  } catch {
    throw calendarError(503, 'CALENDAR_CREDENTIALS_UNAVAILABLE', 'Saved calendar credentials cannot be read. Contact your administrator.');
  }
}

export function createGoogleAuthorization({ config, state, verifier }) {
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const url = new URL(GOOGLE_AUTH_URL);
  for (const [key, value] of Object.entries({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code',
    scope: GOOGLE_EVENTS_SCOPE, access_type: 'offline', prompt: 'consent',
    include_granted_scopes: 'true', state, code_challenge: challenge, code_challenge_method: 'S256',
  })) url.searchParams.set(key, value);
  return url.toString();
}

async function readGoogleResponse(response) {
  let body;
  try { body = await response.json(); } catch { body = {}; }
  if (!response.ok) {
    if (response.status === 401 || (response.status === 400 && body.error === 'invalid_grant')) {
      throw calendarError(401, 'GOOGLE_REAUTH_REQUIRED', 'Google Calendar access has expired. Reconnect your account.');
    }
    if (response.status === 403) throw calendarError(403, 'GOOGLE_CALENDAR_DENIED', 'Google Calendar permission was denied. Check your account access.');
    throw calendarError(502, 'GOOGLE_CALENDAR_FAILED', 'Google Calendar did not complete the request. Try again.');
  }
  return body;
}

export async function exchangeGoogleCode({ config, code, verifier, fetchImpl = fetch }) {
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, code_verifier: verifier, client_id: config.clientId,
      client_secret: config.clientSecret, redirect_uri: config.redirectUri, grant_type: 'authorization_code' }),
    signal: AbortSignal.timeout(15000),
  });
  return readGoogleResponse(res);
}

export async function refreshGoogleAccess({ config, refreshToken, fetchImpl = fetch }) {
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: config.clientId,
      client_secret: config.clientSecret, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await readGoogleResponse(res);
  if (!data.access_token) throw calendarError(502, 'GOOGLE_CALENDAR_FAILED', 'Google did not return an access token.');
  return data;
}

async function eventRequest({ method, id, event, accessToken, fetchImpl }) {
  const url = method === 'POST' ? CALENDAR_API : `${CALENDAR_API}/${encodeURIComponent(id)}`;
  const response = await fetchImpl(url, {
    method, headers: { Authorization: `Bearer ${accessToken}`, ...(event ? { 'Content-Type': 'application/json' } : {}) },
    ...(event ? { body: JSON.stringify(event) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404 && (method === 'PUT' || method === 'DELETE')) return { missing: true };
  if (response.status === 409 && method === 'POST') return { conflict: true };
  return readGoogleResponse(response);
}

export async function upsertGoogleEvent({ accessToken, event, fetchImpl = fetch }) {
  const id = event.id;
  const updated = await eventRequest({ method: 'PUT', id, event, accessToken, fetchImpl });
  if (!updated.missing) return;
  const created = await eventRequest({ method: 'POST', id, event, accessToken, fetchImpl });
  if (created.conflict) await eventRequest({ method: 'PUT', id, event, accessToken, fetchImpl });
}

export async function removeGoogleEvent({ accessToken, eventId, fetchImpl = fetch }) {
  await eventRequest({ method: 'DELETE', id: eventId, accessToken, fetchImpl });
}

export async function revokeGoogleAccess(refreshToken, fetchImpl = fetch) {
  try {
    await fetchImpl('https://oauth2.googleapis.com/revoke', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refreshToken }), signal: AbortSignal.timeout(10000),
    });
  } catch { /* Disconnect must still work when Google is unreachable. */ }
}
