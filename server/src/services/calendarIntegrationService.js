import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { assertCalendarOAuthState } from './calendarOAuthState.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CalendarIntegration } from '../models/CalendarIntegration.js';
import { Course } from '../models/Course.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Instructor } from '../models/Instructor.js';
import { Schedule } from '../models/Schedule.js';
import { calendarError, planCalendarEvents } from './calendarSyncPolicy.js';
import {
  createGoogleAuthorization, decryptCredentials, encryptCredentials,
  exchangeGoogleCode, googleConfig, GOOGLE_EVENTS_SCOPE,
  refreshGoogleAccess, removeGoogleEvent, revokeGoogleAccess, upsertGoogleEvent,
} from './googleCalendarProvider.js';

const PROVIDER = 'GOOGLE_CALENDAR';

function configured() {
  const config = googleConfig();
  if (!config) throw calendarError(503, 'GOOGLE_CALENDAR_NOT_CONFIGURED', 'Google Calendar is not configured by the server administrator.');
  return config;
}

export function calendarClientOrigin(env = process.env) {
  const origin = env.CALENDAR_CLIENT_ORIGIN || (env.CLIENT_ORIGINS || '').split(',')[0]?.trim() || (env.NODE_ENV !== 'production' ? 'http://localhost:5173' : '');
  try {
    const parsed = new URL(origin);
    if (parsed.origin !== parsed.href.replace(/\/$/, '') || (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))) throw new Error('Unsafe origin');
    return parsed.origin;
  } catch { throw calendarError(503, 'CALENDAR_CONFIG_INVALID', 'Set CALENDAR_CLIENT_ORIGIN to the exact frontend origin.'); }
}

export async function calendarConnectionStatus(studentId) {
  const integration = await CalendarIntegration.findOne({ studentId, provider: PROVIDER }).select('connectionStatus syncStatus lastSyncedAt eventMappings').lean();
  return {
    available: Boolean(googleConfig()),
    provider: PROVIDER,
    connected: integration?.connectionStatus === 'CONNECTED',
    connectionStatus: integration?.connectionStatus ?? 'DISCONNECTED',
    syncStatus: integration?.syncStatus ?? 'NOT_SYNCED',
    lastSyncedAt: integration?.lastSyncedAt ?? null,
    eventCount: integration?.eventMappings?.length ?? 0,
  };
}

export async function beginCalendarAuthorization(req) {
  const config = configured();
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  req.session.calendarOAuth = { state, verifier, studentId: req.user.studentId, createdAt: Date.now() };
  await new Promise((resolve, reject) => req.session.save((err) => err ? reject(err) : resolve()));
  return { authorizationUrl: createGoogleAuthorization({ config, state, verifier }) };
}

export async function finishCalendarAuthorization(req) {
  const expected = req.session.calendarOAuth;
  delete req.session.calendarOAuth; // One-time state; never exchange a code twice.
  await new Promise((resolve, reject) => req.session.save((err) => err ? reject(err) : resolve()));
  assertCalendarOAuthState({ expected, actualState: req.query.state, studentId: req.user.studentId });
  if (req.query.error || typeof req.query.code !== 'string' || !req.query.code) {
    throw calendarError(400, 'OAUTH_NOT_COMPLETED', 'Google Calendar authorization was not completed.');
  }
  const config = configured();
  const tokens = await exchangeGoogleCode({ config, code: req.query.code, verifier: expected.verifier });
  if (tokens.scope && !tokens.scope.split(' ').includes(GOOGLE_EVENTS_SCOPE)) {
    throw calendarError(403, 'OAUTH_SCOPE_MISSING', 'Google Calendar event permission is required.');
  }
  if (!tokens.refresh_token) {
    throw calendarError(409, 'OAUTH_REFRESH_TOKEN_MISSING', 'Google did not provide offline calendar permission. Remove the previous grant in Google Account settings and reconnect.');
  }
  // A newly authorized Google account might differ from the previous one.
  // Reset mappings rather than deleting unrelated events in another account.
  await CalendarIntegration.findOneAndUpdate(
    { studentId: req.user.studentId, provider: PROVIDER },
    { $set: {
      externalCalendarId: 'primary', connectionStatus: 'CONNECTED',
      encryptedOAuthCredentials: encryptCredentials({ refreshToken: tokens.refresh_token }, config.key),
      tokenExpiresAt: null, syncStatus: 'NOT_SYNCED', lastSyncedAt: null,
      eventMappings: [], syncLockUntil: null,
    } },
    { upsert: true, new: true, runValidators: true },
  );
}

async function loadProcessedSchedule(studentId, termId) {
  if (!mongoose.isObjectIdOrHexString(termId)) throw calendarError(400, 'INVALID_TERM_ID', 'Choose a valid academic term.');
  const [schedule, term] = await Promise.all([
    Schedule.findOne({ studentId, academicTermId: termId, state: 'PROCESSED' }).lean(),
    AcademicTerm.findById(termId).lean(),
  ]);
  if (!term) throw calendarError(404, 'TERM_NOT_FOUND', 'Academic term not found.');
  if (!schedule) throw calendarError(409, 'SCHEDULE_NOT_PROCESSED', 'There is no processed schedule for the selected term.');
  const offeringIds = schedule.courseAssignments.map((item) => item.courseOfferingId);
  const offerings = await CourseOffering.find({ _id: { $in: offeringIds } }).lean();
  const courses = await Course.find({ _id: { $in: offerings.map((o) => o.courseId) } }).lean();
  const instructorIds = offerings.flatMap((o) => o.slots.flatMap((s) => s.instructorIds || []));
  const instructors = await Instructor.find({ _id: { $in: instructorIds } }).lean();
  return { schedule, events: planCalendarEvents({ studentId, schedule, term, offerings, courses, instructors }) };
}

export async function syncProcessedCalendar(studentId, termId) {
  const config = configured();
  // Validate before obtaining an exclusive sync lock or issuing any Google API calls.
  const { schedule, events } = await loadProcessedSchedule(studentId, termId);
  const now = new Date();
  const integration = await CalendarIntegration.findOneAndUpdate(
    { studentId, provider: PROVIDER, connectionStatus: 'CONNECTED',
      $or: [{ syncLockUntil: null }, { syncLockUntil: { $lt: now } }] },
    { $set: { syncLockUntil: new Date(now.getTime() + 10 * 60_000) } },
    { new: true },
  );
  if (!integration) {
    const linked = await CalendarIntegration.exists({ studentId, provider: PROVIDER, connectionStatus: 'CONNECTED' });
    throw calendarError(409, linked ? 'CALENDAR_SYNC_IN_PROGRESS' : 'CALENDAR_NOT_CONNECTED',
      linked ? 'A calendar sync is already running. Try again shortly.' : 'Connect your Google Calendar before synchronizing.');
  }
  try {
    const { refreshToken } = decryptCredentials(integration.encryptedOAuthCredentials, config.key);
    const { access_token: accessToken } = await refreshGoogleAccess({ config, refreshToken });
    const previous = integration.eventMappings.map((mapping) => ({
      scheduleId: String(mapping.scheduleId), courseOfferingId: String(mapping.courseOfferingId),
      slotId: String(mapping.slotId), externalEventId: mapping.externalEventId,
    }));
    const desired = new Set(events.map((item) => item.mapping.externalEventId));
    for (const { event } of events) await upsertGoogleEvent({ accessToken, event });
    // Only remove stale events for THIS term's schedule. Other synced terms stay intact.
    for (const old of previous.filter((m) => m.scheduleId === String(schedule._id) && !desired.has(m.externalEventId))) {
      await removeGoogleEvent({ accessToken, eventId: old.externalEventId });
    }
    const retained = previous.filter((m) => m.scheduleId !== String(schedule._id));
    integration.eventMappings = [...retained, ...events.map((item) => item.mapping)];
    integration.syncStatus = 'SYNCED';
    integration.connectionStatus = 'CONNECTED';
    integration.lastSyncedAt = new Date();
    await integration.save();
    return { termId, scheduleId: String(schedule._id), scheduleVersion: schedule.version,
      eventsSynced: events.length, eventsRemoved: previous.filter((m) => m.scheduleId === String(schedule._id) && !desired.has(m.externalEventId)).length,
      timeZone: 'Africa/Cairo', lastSyncedAt: integration.lastSyncedAt };
  } catch (error) {
    integration.syncStatus = 'FAILED';
    if (['GOOGLE_REAUTH_REQUIRED', 'GOOGLE_CALENDAR_DENIED'].includes(error.code)) integration.connectionStatus = 'REAUTH_REQUIRED';
    await integration.save();
    throw error;
  } finally {
    // Release only the lock acquired by this operation; the short lease also
    // releases automatically if the Node process crashes before reaching here.
    await CalendarIntegration.updateOne({ _id: integration._id, syncLockUntil: now.getTime() + 10 * 60_000 }, { $set: { syncLockUntil: null } });
  }
}

export async function disconnectCalendar(studentId) {
  const config = googleConfig();
  const integration = await CalendarIntegration.findOneAndDelete({ studentId, provider: PROVIDER });
  if (config && integration?.encryptedOAuthCredentials) {
    try {
      const { refreshToken } = decryptCredentials(integration.encryptedOAuthCredentials, config.key);
      await revokeGoogleAccess(refreshToken);
    } catch { /* Credentials must be removed even if Google is unavailable. */ }
  }
  return { connected: false, message: 'Google Calendar disconnected. Events already in Google Calendar are not deleted.' };
}
