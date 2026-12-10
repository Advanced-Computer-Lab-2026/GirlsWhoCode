# Mochi's World: setup, testing and limitations

## Environment variables (server `.env`; never sent to the browser)

| Variable | Required for | Notes |
| --- | --- | --- |
| `MOCHI_WORLD_SOCKET_ORIGINS` | Cafe, when the client is served from another origin | Comma-separated extra allowed origins. Same-origin always works (the Vite dev proxy forwards `/api/mochi-world/socket`) |
| `MOCHI_ENABLED`, `MOCHI_PROVIDER`, `MOCHI_MODEL`, `GROQ_API_KEY` | AI learning library generation | The same configuration as Mochi Copilot (`MOCHI_ENABLED=true`, `MOCHI_PROVIDER=groq`, a Groq API key). Without it, the library works except generation (`503`) |
| `MOCHI_WORLD_VOICE_ENABLED` | Table voice | Must be `true` to turn voice on |
| `LIVEKIT_URL` | Table voice | `wss://<project>.livekit.cloud` (LiveKit Cloud) or your self-hosted server's `wss://` URL |
| `LIVEKIT_API_KEY` | Table voice | LiveKit API key |
| `LIVEKIT_API_SECRET` | Table voice | LiveKit API secret (at least 32 characters). It stays on the server and is used only to sign 30-second tokens and to remove participants |

If any voice value is missing or malformed, voice is reported as not configured, and the cafe
and everything else keep working.

## What you need to provide for voice

Voice uses LiveKit. Credentials cannot be created from this repository, so you need to:

1. **Get a LiveKit server.** Either:
   - create a free LiveKit Cloud project at <https://cloud.livekit.io>, then go to
     *Settings → Keys* and create an API key; or
   - self-host `livekit-server` (open source) with a TLS domain, because browsers require
     `wss://` outside localhost.
2. **Configure the server.** Put these three values in the server `.env`:
   - `MOCHI_WORLD_VOICE_ENABLED=true`
   - `LIVEKIT_URL=wss://<your-project>.livekit.cloud`
   - `LIVEKIT_API_KEY=<key>`
   - `LIVEKIT_API_SECRET=<secret>`
3. **Restart the API server.** `GET /api/mochi-world/voice/status` should return `{ "available": true }`.
4. **Check the deployment.** The deployed page must be served over HTTPS (or `localhost`), or
   browsers will block microphone access.

No recording or egress feature needs to be enabled. Mochi's World never uses one.

## Running the tests

These are all from `server/`:

```bash
# Mochi's World unit, HTTP, socket and library tests (no database, no network)
node --test test/mochiWorldPolicy.test.js test/mochiWorldService.test.js test/mochiWorldHttp.test.js \
  test/mochiWorldCompanion.test.js test/mochiWorldCafeSocket.test.js test/mochiWorldLibrary.test.js \
  test/mochiWorldRoom.test.js

# Client sprite/animation tests (from client/)
node --test src/features/mochi-world/cafe/sprites.test.js src/features/mochi-world/relax/games.test.js

# MongoDB integration: ONLY against a disposable loopback MongoDB (replica set).
# It creates a random database and drops it. It refuses non-loopback URIs and never reads .env.
MOCHI_WORLD_TEST_MONGO_URI="mongodb://127.0.0.1:27199/?replicaSet=mwtest&directConnection=true" \
  node --test test/mochiWorldMongo.integration.test.js
```

Voice tests use a fake LiveKit `RoomService` and locally signed tokens, verified with
`TokenVerifier`. No LiveKit server is contacted. Library tests use a fake provider. No AI
provider is contacted.

## Results recorded on 2026-12-09 (Phase 3 completion)

| Suite | Result |
| --- | --- |
| Mochi's World unit, HTTP, socket and library (6 files) | 43 tests, 43 passed (31 from Phases 1–2 still pass) |
| MongoDB integration (disposable loopback replica set, 3 tests: Phase 1, 2 and 3 stores) | 3 passed; test database dropped (verified no leftover databases) |
| Full server suite (`node --test` in `server/`) | All 27 pre-existing baseline failures unchanged, and no new test failures from this work. Bare `node --test` also executes 10 non-test scripts and fixtures, which fail as files. One flaky pre-existing test (`googleCalendarProvider.test.js`, "AES-GCM … detects tampering") fails intermittently with no related changes (4 of 12 isolated runs) |
| Client suite (`node --test` in `client/`) | Not completed: the run stalled after 143 results (no new output for over 10 minutes, apparently a test that never exits) and was stopped. The Phase 2 run had 127 failing entries, all pre-existing. Phase 3 client changes are covered by lint and the production build only |
| Client lint (`eslint src/features/mochi-world src/api/mochiWorld.js`) | Clean |
| Client production build (`npm run build`) | Passes. The cafe chunk is 63 KB; the LiveKit SDK is a separate 614 KB chunk loaded only on joining voice |

Baseline failures are in `coordinatorNotifications`, `courseOfferingAddSlot`,
`extraHoursConfirmation`, `extraHoursConfirmationWiring`, `installmentBilling`,
`notificationStartup`, `requirement71Complete`, `requirement74Complete` and
`sharedPayNowEligibility`. They were confirmed to fail identically without any Mochi's World
changes.

### What the Phase 3 tests cover

- **Voice authorisation:**
  - only current table members get tokens;
  - tokens are microphone-only, carry no recording or data grants, use the opaque participant
    identity, last 30 seconds, and never contain the secret;
  - unconfigured voice returns `VOICE_NOT_CONFIGURED` while the cafe still works.
- **Room transitions:** leaving a table removes the leaver from LiveKit and rotates the room.
  Former members are refused, and joining another table gives a different room.
- **Blocking:** a blocked tablemate is removed from voice and refused new tokens.
- **Logout:**
  - sockets get `cafe:session-ended` immediately;
  - the avatar is removed with no grace period;
  - voice is revoked;
  - the old cookie can no longer connect.
- **Destroyed sessions:** a session destroyed elsewhere is detected on the next protected action.
- **Shared-focus count:** it drops when a linked Phase 1 session ends.
- **Library:**
  - ownership (read, rename, delete and generate across students → `404`);
  - unregistered course → `422`;
  - invalid uploads (PDF, wrong MIME type, binary content, too short, too long);
  - grounding (ungrounded items dropped);
  - prompt fencing (fresh random boundary; injected closing tags cannot escape);
  - no tools or student ids sent;
  - provider failure, provider rate limit, unusable output (one retry), insufficient material,
    AI not configured;
  - in-flight lock and hourly limit;
  - HTTP CSRF and owner-field rejection.

## Results recorded on 2026-12-09 (runtime verification, renderer V2 and personal room)

| Suite | Result |
| --- | --- |
| Mochi's World server suites (7 files, including `mochiWorldRoom`) | 47 tests, 47 passed |
| Client sprite tests (`sprites.test.js`) | 4 passed |
| MongoDB integration (disposable loopback replica set; Phase 1, 2, 3 and room stores) | 4 passed, and the test database was dropped. This ran before the final block-ordering fix in `cafe.js`, which the integration tests do not cover |
| Full server suite (bare `node --test` in `server/`) | 2214 tests: 2157 passed, 37 failed. The 37 are the 27 pre-existing baseline failures listed above plus the 10 non-test scripts and fixtures that `node --test` runs as files. None are in Mochi's World or new |
| Client lint (Mochi's World and its API module) | Clean |
| Client production build | Passes. The cafe chunk is 65 KB; the LiveKit SDK stays a separate lazy chunk (614 KB) |

### Runtime verification

The real API server and Vite dev client ran against a disposable local MongoDB replica set
(127.0.0.1:27199, seeded with the auth test accounts; the shared evaluation database was not
used). Two seeded students were signed in, in two separate Playwright browser contexts.

| Area | Observed result |
| --- | --- |
| Presence and movement | Each student saw "1 other student"; moving A changed B's canvas |
| Tables | Both students sat at one table (2/4); leaving dropped it to 1/4 for both |
| Shared focus | A started a shared session and B joined it ("Focusing together (2)"); the count dropped when B left |
| Rewards | A completed a 26-minute shared session (start time moved back in the disposable database). 25 minutes were credited and 30 points granted (25 + 5 shared bonus). Points stayed at 30 after repeated reloads, so the grant was exactly once |
| Companion persistence | Name, coat, eyes and equipped scarf survived reloads; locked items stayed locked |
| Report | B reported A through the dialog; the report was stored with its reason, details and `OPEN` status |
| Block | A blocked B at a shared table through the confirmation dialog. Both stopped seeing each other, and B was removed from the table. **A defect was found and fixed here:** B's own client still showed B seated, because the snapshot was sent before the table was split. After the fix, B's screen showed the table as 1/4 with "Sit here". A regression assertion was added to the socket tests. Unblocking from the Companion tab worked |
| Reconnection | With B offline, A saw "(away)" next to B; when B came back online, both returned to "1 other student" with no re-entry |
| Logout | B signed out through Account menu → Sign out → Logout. A saw B leave within 109 ms, B was sent to `/login`, and the old cookie got `401` from the API |
| AI learning library | Real Groq calls on synthetic notes about virtual memory. Summary in 2.4 s with 5 key points; 8 flashcards; 5 practice questions. Every item quoted the material verbatim and none was discarded |
| Personal room | Placing the desk worked. A chair on a wall was rejected ("must be placed on the floor"), and a chair overlapping the desk was rejected ("overlaps Study desk"). A valid chair placement and a move worked. A second, freshly signed-in context for the same student saw the identical layout |
| Academic (Study tab) | A goal was created; the weekly goal already counted the 25 credited minutes. Statistics, suggestions (correctly reporting no verified timetable) and courses (correctly reporting no single active term in the seed data) all responded |
| Renderer V2 | Drawn with synthetic test sheets that were not shipped: all four directions, walk frame advance, sit frames, accessory layer hidden behind the body when facing up, and anchor on the tile's bottom centre |

### Voice: verified end to end with real audio

The earlier "not verified" note is out of date. Voice was tested with a local
`livekit-server` (v1.13.11, official Windows binary, checksum verified), a disposable
database, and three students in separate headless Chrome contexts. Each fake microphone
played a distinct tone (440, 660 and 880 Hz), and reception was measured with an FFT of the
received track and RTP statistics, not the UI alone. The final run, with the 30-second token
lifetime, passed **29 of 29** checks, including:

- muted by default; A and B at one table hear each other; C at another table hears neither;
- mute stops RTP packets at the listener; deafen; leave and rejoin; speaking indicators;
- leaving the table, blocking and logout remove the participant from LiveKit; the room rotates;
- a LiveKit outage is reported while the cafe keeps working, and audio returns after a restart;
- denied microphone: clear message, stays muted, can still listen;
- the token's lifetime is 30 seconds. LiveKit itself still accepted an expired token for about
  60 seconds past `exp` (its clock-skew leeway), then rejected it. Revocation does not depend
  on expiry: removal and room rotation take effect immediately.

To test it yourself:
1. Run `livekit-server --dev --bind 127.0.0.1 --keys "<key>: <secret of at least 32 characters>"`.
2. Set `MOCHI_WORLD_VOICE_ENABLED=true`, `LIVEKIT_URL=ws://127.0.0.1:7880`, and the key and
   secret in `server/.env`.
3. Open two browsers at one table on `localhost` and join voice from both.

## Results recorded on 2026-12-09 (community library and final verification)

All runs used a disposable loopback replica set; the shared evaluation database was not used.

| Suite | Result |
| --- | --- |
| Mochi's World server suites (`server/test/mochiWorld*.test.js`, with `MOCHI_WORLD_TEST_MONGO_URI`) | 61 tests, 61 passed. New: community integration (4), community HTTP access control, voice token (3) |
| Client sprite and relaxation-game tests | 8 passed |
| Client lint (Mochi's World, its API module, navigation) | Clean |
| Client production build | Passes |
| Community library in the browser (two students and a coordinator) | 19 of 19 checks |
| Live voice with synthetic audio (30-second tokens) | 29 of 29 checks |

## Results recorded on 2026-12-09 (structural completion audit)

| Suite | Result |
| --- | --- |
| Mochi's World server suites (7 files) | 49 tests, 49 passed (includes the new skin, food and feeding tests) |
| MongoDB integration (disposable loopback replica set) | 4 passed, including the food ledger aggregation, concurrent feeding and skin persistence. Test databases were dropped |
| Client sprite and relaxation-game tests | 6 passed |
| Full server suite (bare `node --test`) | 2216 tests: 2159 passed, 37 failed. These are the same 27 baseline failures plus 10 non-test scripts; nothing in Mochi's World |
| Client lint (Mochi's World and its API module) | Clean |
| Client production build | Passes |
| Full client suite | Not rerun (it stalled previously) |

Browser journeys A–H and the requirement matrix are in [requirements-audit.md](requirements-audit.md).

## Known limitations

- **Cafe and voice state are single-process and in memory.** Running several API instances needs
  sticky sessions and a shared adapter (for example the Socket.IO Redis adapter) plus shared
  cafe state. A restart clears cafe presence. Focus sessions are unaffected because they live in
  MongoDB.
- **Logout revocation covers the app's logout route.** A session that expires or is removed
  directly from the session store is detected at the next periodic revalidation (every 5 minutes)
  or before the next sensitive action, not instantly.
- **Room rotation reconnects remaining members.** When someone leaves a table, remaining voice
  members reconnect to the new room and are muted again, by design. Removing the leaver uses the
  LiveKit API. If LiveKit is unreachable at that moment, the rotation still prevents the old
  token from joining the new room, but the leaver's existing connection to the old room stays
  until it drops.
- **Voice has not been exercised against a real LiveKit server here.** No LiveKit server could
  be started in this environment (see above). Token contents and the revocation calls are verified with the
  official SDK's verifier and a fake RoomService. An end-to-end check with real credentials (two
  browsers at one table) should be done once the variables above are set.
- **Library uploads are plain text only (`.txt`/`.md`).** PDF, DOCX and slides are refused with
  a message to paste the text instead. Parsing them would need new dependencies and a larger
  attack surface.
- **Grounding checks verify quotes, not meaning.** Each item is verified to quote the material
  verbatim, but the model's paraphrase in the answer or explanation can still be wrong. The UI
  says outputs may contain mistakes.
- **The library rate limit counts all attempts.** The hourly and daily limits count every
  generation attempt, including failed ones, to bound provider cost. The in-flight lock is per
  process.
- **Home and Study cafe have their game layout and artwork.** The planner, learning library,
  relaxation and progress sections keep their functional layout for now.
- **No moderation workflow yet.** Reports are stored but there is no staff UI to review them.
- **The personal room is single-room and visual only.** It has no visitors, and the
  cat does not walk inside it. Art sources and licences are in [asset-contract.md](asset-contract.md).
