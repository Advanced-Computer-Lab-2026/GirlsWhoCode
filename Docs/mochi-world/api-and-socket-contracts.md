# Mochi's World: API and socket contracts

## Conventions

- **Base path:** `/api/mochi-world`.
- **Responses:** every response is `{ data }` or `{ error: { code, message, details? } }`.
- **Authentication:** `requireFeatureUser` and `requireFeatureActors('normal_student', 'advising_student')`.
  Unauthenticated or inactive accounts get `401`. Staff roles get `403`.
- **Identity:** `studentId` always comes from the server session, never from the request.
  Unknown body fields are rejected (`400 MOCHI_WORLD_INVALID`).
- **CSRF:** writes need the CSRF token (global `requireCsrfToken`). The shared Axios client sends it.
- **Ownership:** another student's resources return `404`.
- **Exception:** the community moderation routes (`/community-moderation`) are for the
  `coordinator` actor only. Students, advisors and administrators get `403` there, and
  coordinators get `403` on every student route.

## REST: Phase 1 (study)

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/courses` | | Registered courses for the active term (`notice` when unavailable) |
| GET | `/goals` | | Goals with progress, remaining minutes, `met`, period bounds |
| POST | `/goals` | `{ title, courseOfferingId \| null, period: DAILY\|WEEKLY, targetMinutes }` | 5–720 daily, 5–5040 weekly; course must be registered (`422`) |
| PATCH / DELETE | `/goals/:goalId` | subset of the above | Deleting keeps recorded session time |
| GET | `/sessions/active` | | `{ session \| null, expired?, serverNow }`; applies lazy expiry |
| POST | `/sessions` | `{ requestId, plannedMinutes 5–180, courseOfferingId?, goalId? }` | `requestId` is an idempotency key; `409 MOCHI_WORLD_SESSION_ACTIVE` |
| POST | `/sessions/:id/{pause\|break\|resume\|end\|complete}` | `{ expectedVersion, breakMinutes? }` | Compare-and-set; `409 MOCHI_WORLD_SESSION_CHANGED` carries `details.session` |
| GET | `/sessions/history` | `?cursor=<opaque>&limit=1..50` | Newest first; `nextCursor` is an opaque keyset cursor (`endedAt`, `_id`) and safe for equal end times |
| GET | `/stats` | | Today and week totals, by day, by course, goals, lifetime |
| GET / PUT | `/preferences` | `{ preferredSessionMinutes, breakMinutes, bufferMinutes, availability[] }` | |
| GET | `/suggestions` | | `{ status, suggestions[], timetable, timetableVerified, unmetMinutes, notes }` |
| GET / POST | `/plan` | `{ suggestionKey?, date, startMinute, endMinute, goalId?, modified? }` | `409` on overlap; `409 MOCHI_WORLD_SUGGESTION_HANDLED` if already accepted |
| POST | `/plan/dismissals` | `{ suggestionKey, date, startMinute, endMinute, goalId? }` | |
| DELETE | `/plan/:itemId` | | |

## REST: Phase 2 (companion, safety, cafe)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/companion` | | Own companion; created with defaults on first read. Also returns `inventory` (clothing), `skins` (`{trait, value, unlocked, pointsRequired}`), `food` (`{id, name, unlocked, pointsRequired, quantity}`), `fed` (`{times, lastItemId, lastAt}`) and `progress` (`{unlocked, total, next: {kind, id, name, pointsRequired, pointsToGo, fromPoints}}`) |
| GET | `/companion/options` | | Catalogue with `unlocked` per item and current points |
| PATCH | `/companion` | `{ expectedVersion, name?, appearance?, equipped? }` | Versioned; locked accessories and locked skins (coats) are refused (`403 MOCHI_WORLD_ITEM_LOCKED`). Keeping the current coat is always allowed |
| POST | `/companion/feed` | `{ itemId, expectedVersion }` | Uses one owned portion. `409 MOCHI_WORLD_NO_FOOD` when none are left, `404` for unknown food, `409 MOCHI_WORLD_COMPANION_CHANGED` (with `details.companion`) when stale. Never spends points |
| POST | `/companion/rewards/claim` | `{}` | Consumes unclaimed milestones exactly once. Returns `{ granted, pointsAdded, points, newlyUnlocked: [{id, name, slot}], foodGained: [{id, name, quantity}], more }`, counting only what this call granted. `slot` is an accessory slot, `skin`, `food` or `room` |
| GET | `/safety/blocks` | | Students you blocked (companion name only) |
| DELETE | `/safety/blocks/:blockId` | | Unblock |
| GET | `/cafe/map` | | Public map: grid, legend, tables, seats, spawns |
| GET | `/cafe/tables/:tableId/voice` | | `{ tableId, eligible, available, status }`; status is `AVAILABLE`, `NOT_A_MEMBER` or `NOT_CONFIGURED` |

## REST: Personal room

Every write carries `expectedVersion`. A stale write gets `409 MOCHI_WORLD_ROOM_CHANGED`
with the current room in `error.details.room`.

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/room` | | `{ layout: { id, width, height, tiles, legend, maxItems }, items: [{ placementId, itemId, x, y, rotation }], version, points, furniture: [{ id, name, footprint, layer, owned, pointsRequired, placed }] }`. Created on first visit, one per student |
| POST | `/room/items` | `{ itemId, x, y, rotation?: 0\|90, expectedVersion }` | `201`. See the error list below |
| PATCH | `/room/items/:placementId` | `{ x, y, rotation?, expectedVersion }` | Same validation as placing |
| DELETE | `/room/items/:placementId` | `?expectedVersion=` | Removes the item; it can be placed again |

**Errors from `POST /room/items`:**
- `403 MOCHI_WORLD_ITEM_LOCKED`: the student hasn't unlocked that furniture.
- `404 MOCHI_WORLD_NOT_FOUND`: no such furniture in the catalogue.
- `409 MOCHI_WORLD_ITEM_ALREADY_PLACED`: each owned item may be used once.
- `422 MOCHI_WORLD_INVALID_PLACEMENT`: off the floor, on a wall or on the door.
- `422 MOCHI_WORLD_OVERLAP`: overlaps an item in the same layer.
- `422 MOCHI_WORLD_ROOM_FULL`: the room already holds its maximum number of items.

Furniture is part of the reward catalogue (`catalogue.furniture`). It unlocks from the same
lifetime points as accessories (`STARTER` or a `POINTS` threshold), and reward claims list
newly unlocked furniture with `slot: 'room'`.

## REST: Phase 3

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/voice/status` | | `{ available }`. False unless LiveKit is configured. Never exposes credentials |
| GET | `/library` | | Own materials (summary, no source text) |
| POST | `/library` | `{ title, courseOfferingId?, sourceType: FILE\|PASTE, fileName?, mimeType?, text }` | `201`. See the error list below |
| GET | `/library/:materialId` | | Full material, source text and generated outputs |
| PATCH | `/library/:materialId` | `{ title }` | Rename |
| DELETE | `/library/:materialId` | | Deletes the material and its generation log |
| POST | `/library/:materialId/generate` | `{ kind: SUMMARY\|FLASHCARDS\|QUESTIONS }` | Replaces that output. See the error list below |

**Errors from `POST /library`:**
- `415 MOCHI_WORLD_UNSUPPORTED_FILE`: not `.txt`/`.md`/`.markdown`, wrong MIME type, or binary content.
- `400 MOCHI_WORLD_MATERIAL_TOO_SHORT`: under 200 characters.
- `413 MOCHI_WORLD_MATERIAL_TOO_LONG`: over 40,000 characters.
- `422 MOCHI_WORLD_COURSE_NOT_REGISTERED`: the course is not one of the student's registered courses.
- `409 MOCHI_WORLD_LIBRARY_FULL`: the student already has 100 materials.

**Errors from `POST /library/:materialId/generate`:**
- `503 MOCHI_WORLD_AI_NOT_CONFIGURED`: no AI provider is configured.
- `409 MOCHI_WORLD_GENERATION_IN_PROGRESS`: another generation is running for this student.
- `429 MOCHI_WORLD_RATE_LIMITED`: 12 per hour or 40 per day reached.
- `422 MOCHI_WORLD_NOT_GROUNDED`: the material lacks usable content.
- `502 MOCHI_WORLD_INVALID_OUTPUT`: the AI response was unusable after one retry.
- `503 MOCHI_WORLD_AI_BUSY` / `503 MOCHI_WORLD_AI_UNAVAILABLE`: provider-side failure.

### Generated output shapes

Every item carries `sourceQuote`, verified to occur verbatim in the material.
Outputs also include `generatedAt`, `model` and `discarded` (the number of ungrounded items removed).

- **`SUMMARY`:** `{ overview, keyPoints: [{ point, sourceQuote }] }`
- **`FLASHCARDS`:** `{ cards: [{ front, back, sourceQuote }] }`
- **`QUESTIONS`:** `{ questions: [{ question, options: [4] | null, answer, explanation, sourceQuote }] }`

## REST: Community library

Private materials stay private. A student shares one only by an explicit contribution, which
points at the private material (the text is not copied). Responses never include the
contributor's id or name; `origin` is always `STUDENT_CONTRIBUTION`.

| Method | Path | Body or query | Result |
| --- | --- | --- | --- |
| GET | `/community/courses` | | Catalogue courses `[{ id, code, name }]` (all generations, not only the student's own) |
| GET | `/community` | `?courseId&q&materialType&academicYear&season&sort=helpful\|recent&page` | `{ items, total, page, pageSize }`; 20 per page; `q` is a title search (at most 80 characters, matched literally) |
| GET | `/community/mine` | | Your contributions, including `status`, `materialId` and any moderator note |
| GET | `/community/bookmarks` | | Your bookmarked resources that are still visible |
| POST | `/community` | `{ materialId, courseId, title, description?, materialType, academicYear, season, permissionBasis: OWN_WORK\|PERMISSION, confirmRights: true, confirmNoRestricted: true }` | `201`. Only your own material; both confirmations must be `true` |
| GET | `/community/:resourceId` | | Resource, its text, `voted`, `bookmarked`, `mine`, and your own private study aids from it |
| PATCH | `/community/:resourceId` | Any of `{ courseId, title, description, materialType, academicYear, season }` | Contributor only; the text cannot change here |
| DELETE | `/community/:resourceId` | | Contributor withdraws it. Votes, bookmarks and other students' aids from it are deleted; open reports are resolved. Deleting the private material also withdraws it |
| PUT | `/community/:resourceId/vote` | `{ helpful }` | One helpful vote per student (unique index); not on your own resource |
| PUT | `/community/:resourceId/bookmark` | `{ bookmarked }` | Idempotent |
| POST | `/community/:resourceId/reports` | `{ reason: INAPPROPRIATE\|MISLEADING\|COPYRIGHT\|CONFIDENTIAL\|OTHER, note? }` | `201`. One open report per student per resource; 20 per day |
| POST | `/community/:resourceId/generate` | `{ kind }` | Generates a private summary, flashcards or questions for the caller only. Same limits and errors as library generation |

Values: `materialType` is `LECTURE_NOTES`, `SUMMARY`, `REVISION_SHEET`, `WORKED_EXAMPLES`,
`PRACTICE_QUESTIONS` or `OTHER`. `academicYear` is `YYYY/YYYY+1` from 2000 to the current year.
`season` is `WINTER`, `SPRING` or `SUMMER`. `description` is at most 600 characters and a
report `note` at most 500.

**Community errors:**
- `404 MOCHI_WORLD_RESOURCE_NOT_FOUND`: not visible to you (withdrawn, removed, hidden, or not yours to edit).
- `404 MOCHI_WORLD_NOT_FOUND`: the private material to share is not yours.
- `409 MOCHI_WORLD_ALREADY_SHARED`: this material is already shared.
- `409 MOCHI_WORLD_REMOVED_BY_MODERATORS`: moderators removed this material; it cannot be shared again.
- `409 MOCHI_WORLD_CONTRIBUTION_LIMIT`: 50 active contributions per student.
- `409 MOCHI_WORLD_OWN_RESOURCE`: you cannot vote for or report your own resource.
- `409 MOCHI_WORLD_RESOURCE_HIDDEN`: the action needs a visible resource.
- `409 MOCHI_WORLD_ALREADY_REPORTED`: you already have an open report on it.
- `429 MOCHI_WORLD_REPORT_LIMIT`: 20 reports per day.
- `422 MOCHI_WORLD_COURSE_NOT_FOUND`: not a catalogue course.
- `400 MOCHI_WORLD_INVALID_ACADEMIC_YEAR`: outside 2000 to the current year, or not consecutive years.

### Community moderation (coordinator only)

| Method | Path | Body or query | Result |
| --- | --- | --- | --- |
| GET | `/community-moderation` | `?view=REPORTED\|HIDDEN\|REMOVED` | Queue rows with `openReports` |
| GET | `/community-moderation/:resourceId` | | Resource, text (`null` once removed), the contributor's stated permission basis, and reports (reason, note, date, status; never the reporter) |
| POST | `/community-moderation/:resourceId/actions` | `{ action: HIDE\|RESTORE\|REMOVE\|DISMISS, note? }` | `HIDE`: visible → hidden. `RESTORE`: hidden → visible. `REMOVE`: permanent, deletes votes, bookmarks and study aids. `DISMISS`: resolves open reports. Each action resolves open reports. An action that does not fit the current state returns `409 MOCHI_WORLD_MODERATION_CONFLICT` |

## Socket.IO: study cafe

### Connection

- **Path:** `/api/mochi-world/socket` (websocket or polling).
- **Origin check:** same-origin only, plus `MOCHI_WORLD_SOCKET_ORIGINS`. Cross-site handshakes are refused.
- **Authentication:** the existing session cookie. The handshake reuses `requireFeatureUser`
  after reloading the session from the store.
- **Revalidation:** sessions are revalidated every 5 minutes and before sensitive events (marked *recheck* below).
- **Logout:** after a successful `POST /api/auth/logout`, every socket of that session immediately receives
  `cafe:session-ended` and is disconnected. If the student has no other live socket, their avatar
  is removed with no reconnect grace, and they are removed from table voice.

### Client-to-server events

Each event takes an acknowledgement and replies with `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

| Event | Payload | Rate bucket | Notes |
| --- | --- | --- | --- |
| `cafe:enter` | `{}` | action | Returns `{ snapshot }` (self, participants, tables). A repeat on the same socket is guarded |
| `cafe:leave` | `{}` | action | |
| `cafe:move` | `{ x, y }` | move | One orthogonal tile onto a walkable tile; walls and counters are refused (`INVALID_MOVE`). Moving while seated leaves the table (and its voice) |
| `table:join` | `{ tableId }` | action, recheck | Capacity, course and invitation rules; blocked pairs never share a table |
| `table:leave` | `{}` | action | Also revokes table voice |
| `table:configure` | `{ mode: OPEN\|COURSE\|PRIVATE, courseOfferingId? }` | action, recheck | Host only, while alone at a flexible table |
| `table:invite` | `{ participantId }` | action | Host of a private table |
| `table:focus:start` | `{ plannedMinutes 5–180 }` | action, recheck | Creates the shared announcement and the caller's Phase 1 session |
| `table:focus:join` | `{}` | action, recheck | Starts the caller's own Phase 1 session, linked by `sharedSessionId` |
| `table:voice:membership` | `{ tableId }` | action | As the REST voice membership route |
| `table:voice:token` | `{ tableId }` | action, recheck | Phase 3: see below |
| `safety:block` | `{ participantId }` | safety | Hides both students from each other, splits shared tables, removes the blocked student from voice |
| `safety:report` | `{ participantId, reason, details? }` | safety | Reasons: `HARASSMENT`, `SPAM`, `INAPPROPRIATE_NAME`, `DISRUPTIVE`, `OTHER`; 10 per day |

**Rate buckets (token bucket per socket):**

| Bucket | Burst | Refill |
| --- | --- | --- |
| move | 12 | 8/s |
| action | 8 | 1/s |
| safety | 4 | 1 per 5 s |

Repeated abuse disconnects the socket.

### Server-to-client events

| Event | Payload |
| --- | --- |
| `cafe:participant:joined` / `:updated` | Public participant (see below) |
| `cafe:self:updated` | Own public participant (focus or appearance changed) |
| `cafe:state` | Full snapshot, sent after a block changes visibility |
| `cafe:participant:moved` | `{ participantId, x, y, facing }` |
| `cafe:participant:left` | `{ participantId }` |
| `table:updated` | Public table (see below) |
| `table:invited` | `{ tableId, label, from }` |
| `cafe:left` | `{}`; sent to the student's other tabs |
| `cafe:session-ended` | `{ message }`; the socket is then disconnected |

### Public projections

A **public participant** is `{ participantId, name, appearance, equipped, x, y, facing, tableId,
connected, focus: { state, shared } | null }`. `participantId` is an opaque per-presence id.
Student ids, real names, goals, grades and schedules are never sent.

A **public table** is `{ id, label, kind, capacity, seatsTaken, mode, courseCode,
members: [participantId], hostParticipantId, invited, sharedSession: { id, plannedMinutes,
startedAt, participants } | null, voiceRoomVersion }`. Members are filtered per viewer, so
blocked students are omitted.

`sharedSession.participants` (Phase 3 fix) counts only table members whose **current** Phase 1
session is open and linked to this shared session. It goes down when someone completes, ends,
expires or leaves.

### `table:voice:token` (Phase 3)

The token is issued only to a current member of `tableId`. It returns
`{ url, token, room, identity, expiresAt }`.

**Token properties:**
- It is a LiveKit JWT valid for 30 seconds (`exp - nbf = 30`). It is used only to connect;
  LiveKit keeps an established connection alive on its own.
- `identity` is the opaque `participantId`.
- It grants exactly one room and allows publishing `MICROPHONE` only: no camera, screen or data,
  and no recording or admin grants.
- The room name is `mw-<mapId>-<tableId>-<voiceRoomVersion>`. `voiceRoomVersion` increments
  whenever anyone leaves the table, and the leaver is removed from the old room.

**Errors:**
- `VOICE_NOT_CONFIGURED`: LiveKit is not configured on the server.
- `VOICE_NOT_ALLOWED`: the caller is not seated at this table.
