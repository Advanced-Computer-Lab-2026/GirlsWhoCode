# Mochi's World: documentation index

Mochi's World is a student-only study space at `/student/mochi-world`, available to
`normal_student` and `advising_student`. It is built in three phases on branch
`feature/mochi-world-phase1`. It is isolated from Mochi Copilot's chat runtime and from
TeamUp. The only reuse is of shared auth, academic read services and (Phase 3) the Mochi
LLM provider.

| Phase | Scope | Status |
| --- | --- | --- |
| 1: Academic foundation | Study goals, server-authoritative focus sessions, timetable-aware suggestions, statistics, reward milestone contract | Implemented |
| 2: Companion and cafe | Companion customisation, exactly-once rewards, realtime study cafe (Socket.IO), tables, shared focus, block/report, voice-prep interfaces | Implemented |
| 3: Voice and learning library | Optional LiveKit table voice, AI learning library (summaries, flashcards, practice questions), logout socket revocation, shared-focus count fix, report/block dialogs | Implemented. Voice needs external LiveKit credentials (see setup) |

Tokyo/Frankfurt database migration work is deferred and not part of any phase.

## Documents

- [API and socket contracts](api-and-socket-contracts.md): every REST route and socket event, all phases.
- [Design rules](design-rules.md): focus-session, calendar, suggestion, reward, cafe, voice and AI rules.
- [Requirements audit and functional verification](requirements-audit.md): completion matrix, browser journeys, defects and screenshots.
- [Artwork asset contract](asset-contract.md): sprite sizes, naming, frame order, layers, anchors, decorations and room art.
- [Setup, testing and limitations](setup-testing-and-limitations.md): environment variables, LiveKit and AI setup, test commands and results, known limitations.

`server/src/features/mochi-world/README.md` is the original Phase 1 module note. It is kept
unchanged. Where it differs from these documents (for example, history pagination now uses
`cursor`), these documents describe the current behaviour.

## Code map

| Area | Location |
| --- | --- |
| Composition root | `server/src/features/mochi-world/index.js` (`createMochiWorld`, mounted in `server/src/index.js`) |
| Phase 1 | `service.js`, `sessionPolicy.js`, `planner.js`, `academicContext.js`, `store.js`, `models.js`, `rewards.js`, `time.js`, `validation.js`, `router.js` |
| Phase 2 | `companion/` (catalogue, service, safety, models, store) and `cafe/` (map, engine, socket transport, rate limiter) |
| Phase 3 | `voice/voice.js` (LiveKit) and `library/` (models, grounded generator, service) |
| Personal room | `room/` (layout, store, service); client `client/src/features/mochi-world/room/` |
| Relaxation games | `client/src/features/mochi-world/relax/` (pure logic in `games.js`) |
| Art Pack V2 renderer | `client/src/features/mochi-world/cafe/sprites.js` (configuration), `renderer.js` |
| Client | `client/src/features/mochi-world/` (panels, `cafe/`, `library/`), `client/src/api/mochiWorld.js` |
| Tests | `server/test/mochiWorld*.test.js`, `server/test/helpers/mochiWorld*.js` |

## MongoDB collections (all new, prefixed `mochi_world_`)

`study_goals`, `focus_sessions`, `study_plan_items`, `study_preferences`, `study_milestones`
(Phase 1); `companions`, `reward_grants`, `student_blocks`, `participant_reports` (Phase 2);
`study_materials`, `study_generations` (Phase 3); `student_rooms` (personal room). Existing collections are only read.
