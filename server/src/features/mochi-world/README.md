# Mochi's World — Phase 1: Academic Foundation

Isolated feature module for study goals, persistent focus sessions, timetable-aware
study suggestions and study statistics. It has no dependency on Mochi Copilot's chat/agent
runtime or on TeamUp.

| File | Responsibility |
| --- | --- |
| `router.js` | Express router mounted at `/api/mochi-world` in `src/index.js` |
| `service.js` | Use cases (goals, sessions, stats, planner, preferences) |
| `sessionPolicy.js` | Pure, server-authoritative focus-session state machine |
| `planner.js` | Pure suggestion generator (reads the timetable, never writes it) |
| `academicContext.js` | Read-only adapter over existing academic services |
| `store.js` / `models.js` | MongoDB persistence (5 new collections, prefixed `mochi_world_`) |
| `rewards.js` | Idempotent reward milestone contract |
| `time.js` | Africa/Cairo day/week boundaries (DST-aware) |

## Reused infrastructure

- **Auth:** `requireFeatureUser` + `requireFeatureActors('normal_student', 'advising_student')`
  (the same middleware TeamUp uses). The identity is reloaded from MongoDB on every request;
  `studentId` always comes from the session, never from the request.
- **CSRF / session:** the global `express-session` and `requireCsrfToken` middleware in `src/index.js`.
  The client uses the shared Axios instance (`client/src/lib/api.js`), which attaches `X-CSRF-Token`.
- **Academic data (read-only):** `academicTermService.getAcademicTerms/getAcademicTermById`,
  `studentScheduleService.getRegisteredCourses` (course validation) and `getStudentScheduleView`
  (official slots), normalised with the Mochi read-tool helpers `resolveTerm` and
  `normalizeSchedule` (`features/mochi/tools/read/studentScheduleCore.js`). This applies the same
  visibility rules (`isScheduleVisibleToStudent`) as the rest of the system.

## API

Every response is `{ data }` or `{ error: { code, message, details? } }`. Writes need the CSRF token.
Staff roles get `403`, and unauthenticated or inactive accounts get `401`. Another student's
goal, session or plan IDs return `404`.

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/courses` | | Registered courses for the single active term (`notice` when unavailable) |
| GET | `/goals` | | Goals with `progressMinutes`, `remainingMinutes`, `met`, period bounds |
| POST | `/goals` | `{ title, courseOfferingId \| null, period: DAILY\|WEEKLY, targetMinutes }` | 5–720 daily, 5–5040 weekly; course must be registered (`422`) |
| PATCH | `/goals/:id` | any subset of the above | |
| DELETE | `/goals/:id` | | Recorded session time is kept |
| GET | `/sessions/active` | | `{ session \| null, expired?, serverNow }` — also closes an unattended session |
| POST | `/sessions` | `{ requestId, plannedMinutes (5–180), courseOfferingId?, goalId? }` | `requestId` is an idempotency key; `409 MOCHI_WORLD_SESSION_ACTIVE` if another is open |
| POST | `/sessions/:id/pause` | `{ expectedVersion }` | |
| POST | `/sessions/:id/break` | `{ expectedVersion, breakMinutes (1–30) }` | |
| POST | `/sessions/:id/resume` | `{ expectedVersion }` | |
| POST | `/sessions/:id/end` | `{ expectedVersion }` | Early end; becomes completion if the plan is already reached |
| POST | `/sessions/:id/complete` | `{ expectedVersion }` | Idempotent: repeats return `alreadyCompleted: true` |
| GET | `/sessions/history` | `?before=<ISO>&limit=1..50` | Closed sessions, newest first, `nextCursor` |
| GET | `/stats` | | Today/week totals, by day, by course, goals, lifetime recorded/eligible |
| GET/PUT | `/preferences` | `{ preferredSessionMinutes, breakMinutes, bufferMinutes, availability[] }` | Availability windows: `{ day 1–7 (Mon=1), startMinute, endMinute }` |
| GET | `/suggestions` | | `{ status, suggestions[], timetable, timetableVerified, unmetMinutes, notes }` |
| GET | `/plan` | | Accepted personal study blocks for this week |
| POST | `/plan` | `{ suggestionKey?, date, startMinute, endMinute, goalId?, modified? }` | Accept or modify a suggestion, or add a manual block; `409` on class/plan overlap |
| POST | `/plan/dismissals` | `{ suggestionKey, date, startMinute, endMinute, goalId? }` | |
| DELETE | `/plan/:id` | | |

`409 MOCHI_WORLD_SESSION_CHANGED` (stale `expectedVersion`) and the other session conflicts
return the current session in `error.details.session`, so a tab can re-sync without another request.

## Focus-session rules

- **States:** `ACTIVE → PAUSED | BREAK → ACTIVE`. The closed states are `COMPLETED`,
  `ENDED_EARLY` and `EXPIRED`.
- **Time:** all timestamps come from the server clock. Focus time counts only `ACTIVE` time,
  capped at `plannedMinutes`. Paused time and breaks are stored separately and are never credited.
- **One open session per student:** the `openLock` field holds a unique partial index and is
  cleared when the session closes. A start that loses a race gets `409`. A retry with the same
  `requestId` returns the original session.
- **Concurrent tabs:** every transition is a compare-and-set on `version`. A stale tab gets
  `409` and the latest state.
- **Completion:** allowed once the focus time reaches the plan. It credits exactly
  `plannedMinutes` once. A repeat is a no-op.
- **Early end:** credits `floor(focusMs / 60000)` minutes. The session is recorded but is not
  reward-eligible.
- **Unattended timers:** a session paused or on a break for more than 30 min expires and keeps
  its accumulated focus. A session not completed within 15 min of reaching the plan expires with
  the planned minutes recorded. Expired sessions are never reward-eligible. Expiry is applied
  lazily, as of when it actually happened, on the next read or write.
- **Reward eligibility:** only `COMPLETED` sessions of at least 15 planned minutes.
- **Disclaimer:** recorded time is what the timer measured. The UI and API never claim it
  proves the student studied.

## Calendar rules

Data is stored as UTC `Date`s. Day boundaries are midnight in Africa/Cairo (DST-aware via
`Intl`), and weeks run Monday 00:00 to Monday 00:00 Cairo time, matching the timetable's
Monday = 1 numbering. A session is counted on the Cairo day and week in which it **ended**.

## Suggestion rules

- **Candidate windows:**
  - gaps between consecutive known classes on the same day, shrunk by the transition buffer;
  - the student's declared availability windows, minus classes padded by the buffer.
- **Never assumed free:** time before the first class, after the last class, and days without
  classes, unless the student declared availability for it.
- **Missing timetable:** if there is no visible or complete timetable, no gaps are inferred and
  `timetableVerified: false` is returned with a note.
- **Placement:** blocks of `preferredSessionMinutes` (minimum 15) are separated by
  `breakMinutes`. Each block goes to the goal with the most remaining time, for today through
  the end of the Cairo week. Accepted and dismissed blocks are excluded.
- **Official schedules:** accepting a suggestion creates a personal plan item in
  `mochi_world_study_plan_items`. Official schedules are only ever read.

## Future integration contract

### Rewards (idempotent)

When a reward-eligible session completes, a `FOCUS_SESSION_COMPLETED` milestone is inserted
into `mochi_world_study_milestones` with
`idempotencyKey = "focus-session:<sessionId>:completed"`. A unique index makes the insert
happen at most once. Repeated completions re-attempt the insert, which repairs a crash between
the session update and the milestone write.

Consumers in Phase 2 and later (companion rewards, inventory, cat customisation) must:

1. Read milestones `{ studentId, consumedAt: null }`, oldest first.
2. Grant rewards in their own ledger with a unique key equal to `idempotencyKey`, so a retry is
   a no-op.
3. Mark the milestone consumed with a conditional update `{ _id, consumedAt: null } → { consumedAt: now }`.

The milestone payload is `{ focusMinutes, courseOfferingId, cairoDate }`. Add new milestone types
(for example `STUDY_GOAL_MET`, keyed `goal:<goalId>:<periodKey>:met`) to `MILESTONE_TYPES` and
the schema enum. Goal milestones should count only reward-eligible minutes and should require a
minimum target, so they can't be farmed with tiny goals.

### Multiplayer rooms and shared focus sessions

Add a nullable `roomId` or `sharedSessionId` to `FocusSession` instead of creating a parallel
timer, so statistics and rewards keep using one source of truth. Presence and realtime
transport are not part of Phase 1. Room membership must only expose the public projection
(state and focusMs), never history or goals.

### AI learning materials

Attach them to `courseOfferingId` values validated with `academicContext.registeredCourses`.
`StudyGoal.courseOfferingId` and `FocusSession.courseOfferingId` are the join keys.
