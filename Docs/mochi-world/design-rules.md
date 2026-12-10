# Mochi's World: design rules

## Phase 1: focus sessions

- **States:** `ACTIVE → PAUSED | BREAK → ACTIVE`. The closed states are `COMPLETED`,
  `ENDED_EARLY` and `EXPIRED`. All time comes from the server clock.
- **Focus time:** only `ACTIVE` time counts, capped at `plannedMinutes`. Pauses and breaks
  (1–30 min) are never credited.
- **One open session per student:** a unique partial index on `openLock` enforces this. Retrying
  with the same `requestId` returns the original session.
- **Concurrent tabs:** each transition is a compare-and-set on `version`. A stale tab gets `409`
  and the current state.
- **Completion:** allowed once focus reaches the plan. It credits `plannedMinutes` exactly once.
- **Early end:** credits whole focused minutes and is not reward-eligible.
- **Unattended timers:** a session paused or on a break for more than 30 min expires. A session
  not completed within 15 min of reaching the plan also expires. Expiry is applied lazily, as of
  when it happened.
- **Reward eligibility:** only `COMPLETED` sessions of at least 15 planned minutes.
- **Disclaimer:** recorded time is what the timer measured. It is never claimed to prove study.

## Phase 1: calendar and suggestions

- **Calendar:** values are stored in UTC. Days are midnight to midnight in Africa/Cairo (DST-aware).
  Weeks run Monday 00:00 to Monday 00:00 Cairo time. A session counts on the day and week it ended.
- **Candidate windows:** suggestions use only gaps between known classes, minus the transition
  buffer, plus the student's declared availability.
- **Never assumed free:** time before the first or after the last class, and class-free days.
- **Missing timetable:** if the timetable is missing or invisible, `timetableVerified: false` is
  returned and no gaps are inferred.
- **Official schedules:** accepting a suggestion creates a personal plan item. Official schedules
  are only read.

## Phase 1 and 2: rewards (exactly once)

1. A reward-eligible completion inserts the milestone `focus-session:<id>:completed` into
   `mochi_world_study_milestones`. A unique `idempotencyKey` makes this happen at most once, and
   repeats repair a crash between writes.
2. Claiming writes a `RewardGrant` with the same unique key, then marks the milestone consumed
   with a conditional update. Concurrent claims grant once (verified on MongoDB).
3. Points are 1 per focus minute plus a 5-point completion bonus (catalogue-configurable).
   Items unlock as `STARTER` or at a `POINTS` threshold. Unlocks are checked on the server.

## Phase 2 and 3: study cafe

- **Single process:** cafe state is in memory and server-authoritative. Clients send intents and
  the server validates every move (one orthogonal tile, walkable) and every table rule. Avatars may
  share a tile.
- **Privacy:** only the companion name, look, position and coarse focus state are shared, under
  an opaque per-presence `participantId`.
- **Presence:** a disconnect shows the avatar as away for a 20-second reconnect grace, then
  removes it. Logout skips the grace (Phase 3).
- **Tables:** general tables are open. Flexible tables can be set to open, course-only
  (registered students of that course) or private (invitation only). Capacity holds under
  concurrent joins.
- **Shared focus:** this is an announcement at a table. Each participant who joins gets an
  ordinary Phase 1 session linked by `sharedSessionId`, so there are no parallel timers, no
  duplicated credit, and statistics and rewards are unchanged. The participant count is derived
  from members' live Phase 1 states (Phase 3 fix).
- **Safety:** blocking is mutual for visibility, never seats blocked students together, and
  splits them if already together. Reports are stored for staff (10 per student per day).
  Socket events are rate limited per socket.
- **Authentication:** handshakes reuse `requireFeatureUser`. The session is reloaded from the
  session store on each revalidation (every 5 minutes and before sensitive events), so a session
  destroyed elsewhere is detected. Logout through the app revokes the session's sockets
  immediately.

## Phase 3: table voice

- **Provider:** LiveKit (Apache-2.0, maintained), using `livekit-server-sdk` on the server and
  `livekit-client` in the browser. The client SDK is loaded only when a student joins voice.
- **Channels:** one LiveKit room per table per occupancy generation (`voiceRoomVersion`).
  Tokens are issued only to current table members, last 30 seconds and are audio-only.
  Recording grants are never given, and the server never starts LiveKit egress.
- **Consent:** joining requires a click and a consent dialog. Students always join muted and
  rejoin muted after any reconnect. The browser asks for microphone permission only when the
  student presses Unmute.
- **Controls:** mute, unmute, deafen (also mutes) and leave. Speaking indicators come from
  LiveKit active-speaker events.
- **Revocation:** leaving the table (by button, moving away, leaving the cafe, disconnecting past
  the grace period, or a block) removes the participant from the room through LiveKit
  `RoomService.removeParticipant`. The room generation also rotates, so a still-valid token for
  the old room cannot rejoin the table's conversation. Logout removes the avatar, which triggers
  the same path.
- **Graceful degradation:** a denied or missing microphone gives "you can still listen". If
  voice is unconfigured or unreachable, the cafe works normally and shows that voice isn't set up.
- **No simulation:** with no credentials, voice reports `NOT_CONFIGURED`. Nothing pretends to
  connect.

## Phase 3: AI learning library

- **Provider:** reuses `createLLMProvider()` from Mochi (Groq, `MOCHI_*` and `GROQ_API_KEY`
  configuration). No tools are passed to the model.
- **Input:**
  - `.txt`/`.md` uploads (read as text in the browser) or pasted text.
  - Extension, MIME type and binary content are checked on the server.
  - 200–40,000 characters; 100 materials per student.
  - The route has its own 192 KB JSON limit, so non-Latin scripts fit.
- **Untrusted content:** the material is wrapped in a random, per-request boundary that is
  stripped from the text. The system prompt tells the model to treat the material as data, ignore
  instructions inside it, use no outside knowledge, and never claim access to official GUC
  materials.
- **Grounding:**
  - Output must be JSON matching a strict schema. Each item must include a verbatim
    `sourceQuote`.
  - Items whose quote is not in the material are dropped, and the count is shown to the student.
  - If nothing grounded remains, or the model says the material is insufficient, the request
    fails with `NOT_GROUNDED` instead of saving invented content.
- **Data minimisation:** only the material text and the student-chosen course code are sent. No
  student ids, names, grades, schedules or other records are sent.
- **Ownership:** every query is scoped by the session `studentId`. Another student's material
  returns `404`.
- **Limits:** one generation in flight per student, 12 per hour and 40 per day (logged in
  `mochi_world_study_generations`).
- **Failures:** provider errors, rate limits and timeouts map to `503`, and unusable output to
  `502`. The material is always kept. Without AI configuration, the library still saves, lists,
  renames, deletes and shows past outputs, and generation returns `503 MOCHI_WORLD_AI_NOT_CONFIGURED`.
- **Focus sessions:** the Study tab has a "Study with your materials" panel under the focus timer
  for reviewing summaries, flashcards and questions during a session.

## Community library

- **Private by default:** nothing in a student's library is visible to anyone else until the
  student shares that one material. Sharing references the private material; the text is not
  duplicated, and votes, bookmarks, reports and generated aids live in their own bounded
  collections with unique indexes.
- **Consent and rights:** sharing requires choosing "I wrote this myself" or "the author gave me
  permission" and ticking two confirmations: the right to share with GUC students, and that it is
  not an exam paper, instructor material or other confidential or copyrighted content shared
  without permission. The server rejects the request unless both are `true`.
- **Clearly unofficial:** every resource is labelled a student contribution, not reviewed or
  endorsed by the university. Contributors are never named or identified.
- **Organisation:** by catalogue course (`Course`), so students find material from previous
  generations even for courses they are not registered in, with academic year, term and
  material type. Title search is literal and case-insensitive.
- **One vote per student:** a unique `(resource, student)` index. Repeated or concurrent votes
  count once, and contributors cannot vote for their own resources.
- **Private AI aids:** generation from a shared resource uses the same grounded pipeline, limits
  and data minimisation as the private library. The result is stored for that student only and
  never changes the shared resource.
- **Contributor control:** only the contributor edits details or withdraws. Withdrawing (or
  deleting the private material) removes it for everyone, with its votes, bookmarks and other
  students' aids; the private copy stays.
- **Reports and moderation:** students report with a reason (inappropriate, misleading,
  copyright, confidential, other). Coordinators review a queue at
  `/coordinator/community-library` and can hide, restore, remove or dismiss. Reporters are not
  shown to coordinators or contributors. A hidden resource is visible only to its contributor,
  with the moderator's note. A removed resource cannot be shared again.
- **Untrusted content:** shared text is rendered as plain text (never HTML), and is sent to the
  AI inside the same random boundary as private materials.
- **No file hosting:** only text (`.txt`/`.md` or pasted, up to 40,000 characters) can be
  shared, so there is no public file storage or download.

## Personal room

- **One room per student.** It is created on first visit and stored in `mochi_world_student_rooms`
  (unique `studentId`), so the layout follows the account across devices.
- **Server validation.** Every place, move or remove re-validates the whole layout on the server:
  - ownership comes from lifetime reward points (`403` if locked);
  - each item can be placed once (`409 ITEM_ALREADY_PLACED`);
  - footprints must lie on floor tiles (not walls or the door);
  - items in the same layer may not overlap (floor-layer rugs can sit under objects);
  - the room holds at most `maxItems` items.
- **Rotation** is 0 or 90 degrees; 90 swaps the footprint's width and height.
- **Concurrency** uses compare-and-set on `version`. A stale write gets `409 ROOM_CHANGED` with the
  current room, and the client applies it.
- **Furniture belongs to the reward catalogue.** It unlocks with the same points as accessories
  and never spends points.
- **Art is configuration only.** Rendering never affects validation (see
  [asset-contract.md](asset-contract.md)).

## Renderer

- One logical grid: 32 px per tile, with every art pixel drawn as 2×2 logical px. The canvas backing
  store is a whole multiple of 32 px per tile, so art always scales by an integer factor.
- Directional, animated cat sheets are listed in `SHEETS`. A missing image falls back to a
  token-coloured placeholder.
- The same sheets and layer order draw the cafe, the room and the wardrobe previews.
- Pose comes from server state: seated avatars sit facing their table, and recently moved
  avatars walk for 320 ms; everyone else idles.
- Decorations are visual only. Collision comes solely from the server map.

## Skins, food and feeding

- **Skins.** Coats listed in `catalogue.appearanceUnlocks` unlock with lifetime points (grey 100,
  calico 350, tabby 600); other coats and all eye colours are free. Points are never spent.
- **Food is consumable.** Each granted study milestone adds `perMilestone` portions of every food
  unlocked at the ledger total at grant time (kibble from the start, fish at 100 points, cake at
  400). Portions are stored on the reward-grant record, so a milestone's food is granted exactly
  once.
- **Owned quantity** = portions granted − portions eaten (`consumedFood` on the companion).
  Feeding uses compare-and-set on the companion version, so a portion can never be eaten twice.
- **No punishment.** Nothing decays and there is no hunger. Feeding is optional, and inactivity
  or breaks never remove anything.

## Relaxation games

- There are two games, memory match and a sliding puzzle. They run entirely in the browser.
- They never send anything to the server, never count as study time and never earn rewards.
- While a focus session is ACTIVE, the Relaxation section asks the student to pause or take a
  break first. Paused and break time is not focus time.

