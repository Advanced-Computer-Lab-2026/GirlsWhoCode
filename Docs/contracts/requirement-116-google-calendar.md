# Requirement 116 — Google Calendar OAuth and processed schedule synchronization

## Exact acceptance scope
Normal and Advising Students can connect their *own* account to Google Calendar using OAuth 2.0, then synchronize a processed schedule to recurring weekly class events throughout the academic term teaching period. The system never requests or stores a Google password. Each event contains course code, course name, slot type, start/end time, room, and instructor (when available); the timezone is **Africa/Cairo**.

## Setup (one-time, server administrator)

1. Create/select a project in Google Cloud Console, enable **Google Calendar API**, and configure an **OAuth consent screen**. Add test users when the app is in Testing mode. The `calendar.events` scope may require consent verification before public use.
2. Create an OAuth 2.0 **Web application** client. Add authorized redirect URI **exactly** matching the public backend callback. In local development with backend port 5000 use `http://localhost:5000/api/calendar/google/callback`. Local client at port 5173 is redirected to by the backend **after** authorization.
3. Add these values to **`server/.env`** (do not commit):

   ```dotenv
   GOOGLE_CALENDAR_CLIENT_ID=your-google-oauth-client-id
   GOOGLE_CALENDAR_CLIENT_SECRET=your-google-oauth-client-secret
   GOOGLE_CALENDAR_REDIRECT_URI=http://localhost:5000/api/calendar/google/callback
   CALENDAR_CLIENT_ORIGIN=http://localhost:5173
   GOOGLE_CALENDAR_TOKEN_KEY=<base64-encoded-32-random-bytes>
   ```

   Generate a unique 32-byte encryption key locally, e.g. `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Back it up securely outside the repository. **Rotating or losing this key invalidates stored calendar credentials.** Use HTTPS and a matching HTTPS redirect URI in deployment. In production, also set `CLIENT_ORIGINS` to your allowed frontend origin(s), as required by the existing CSRF middleware.
4. Restart the server. Do not send a Google access token or a refresh token to the frontend. No new NPM dependency is required; the backend uses Node 22 `fetch` and `crypto`.

## Student experience
- Sign in as a **Normal Student** or **Advising Student** and open **My Schedule**.
- Click **Connect Google**. Google (not the university application) prompts for sign-in and calendar-events consent. On return, the UI reports whether connection succeeded.
- Select a term whose schedule has state `PROCESSED`, then click **Sync schedule**. The response reports how many class series were synchronized and how many outdated series were removed.
- Click **Sync schedule** again after your timetable changes: the server updates stable Google event IDs, deletes stale events for this schedule, and does not duplicate events.
- **Disconnect** removes stored credentials and revokes the Google grant on a best-effort basis. Existing events are deliberately retained; the UI warns about this.

## Authorization and security
- All routes require an active authenticated STUDENT role with either NORMAL or ADVISING student profile.
- User identity is derived exclusively from the server session; no studentId can be supplied by the caller to act on someone else's account.
- OAuth state and PKCE verifier are random, short-lived, and bound to that session and student ID. State is single-use. Browser redirect is restricted to an administrator-configured frontend origin.
- The offline refresh token is encrypted at rest with AES-256-GCM. Access tokens are fetched server-side when synchronization occurs. No password, access token, or refresh token is sent to the browser.
- Existing global CSRF protection applies to POST sync/disconnect calls.
- A processed Schedule record must exist for the chosen term. Draft and ready-for-review states are denied.
- A database sync lease prevents concurrent syncs for the same student connection. Google event IDs are deterministic per student/schedule/offering/slot to minimize duplicates, including after partial failures.

## API contract

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/calendar/status` | Connection and last-sync metadata, no credentials |
| GET | `/api/calendar/google/start` | Session-bound OAuth URL |
| GET | `/api/calendar/google/callback` | OAuth exchange and secure persistence, redirects to `/student/schedule?calendar=...` |
| POST | `/api/calendar/sync` | `{ "termId": "<AcademicTerm ObjectId>" }`, processed schedule only |
| POST | `/api/calendar/disconnect` | Remove connection, leave existing Google events |

All routes return `{ data: ... }` on success or `{ error: { code, message } }` on failure, except the redirect callback.

## Verification and limitations
- Pure recurrence, encryption, auth URL, Google API upsert/refresh behavior have Node tests (`node --test server/src/services/calendarSyncPolicy.test.js server/src/services/googleCalendarProvider.test.js`).
- End-to-end Google OAuth + MongoDB + authenticated browser verification **requires** real Google OAuth configuration, a MongoDB environment, and a test user who has granted calendar permission. Cannot claim production readiness until this is tested.
- Sync is explicitly initiated by the student, **not** a background watcher. Previously synchronized events will not automatically update until the student presses **Sync schedule** again.
- Each weekly series recurs using a count of weekdays within the teaching period; no classes are created for weekdays absent from the period. University holidays are not modeled because this source system does not provide a holiday calendar.
- Disconnecting does not delete previously synchronized calendar events; connecting a different Google account starts a fresh mapping. Previously synchronized events remain in the old account.
