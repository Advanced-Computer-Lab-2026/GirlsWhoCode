import { timingSafeEqual } from 'node:crypto';
import { calendarError } from './calendarSyncPolicy.js';

// The nonce and verifier are stored in the server-side session, never in localStorage.
export function assertCalendarOAuthState({ expected, actualState, studentId, now = Date.now(), ttlMs = 600_000 }) {
  const supplied = typeof actualState === 'string' ? Buffer.from(actualState) : Buffer.alloc(0);
  const recorded = typeof expected?.state === 'string' ? Buffer.from(expected.state) : Buffer.alloc(0);
  if (!expected || typeof expected.verifier !== 'string' || expected.studentId !== studentId ||
      !Number.isSafeInteger(expected.createdAt) || now < expected.createdAt ||
      now - expected.createdAt > ttlMs ||
      supplied.length !== recorded.length || !timingSafeEqual(supplied, recorded)) {
    throw calendarError(403, 'OAUTH_STATE_INVALID', 'Google authorization expired or could not be verified. Please reconnect.');
  }
}
