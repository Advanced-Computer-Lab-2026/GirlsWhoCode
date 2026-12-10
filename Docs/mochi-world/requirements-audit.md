# Mochi's World: requirements audit and functional verification (2026-12-09)

Visual design is frozen. Every interface here is provisional and functional; artwork and
styling will be redesigned separately.

## How this was verified

- **Database:** a disposable local MongoDB replica set (127.0.0.1:27199), seeded with
  `seed_auth_test.js` and `seedEvaluation.js`. The shared evaluation database was not used.
- **Active term:** none of the seeded terms covers 2026-12-09, so in the disposable copy only,
  the 2025/2026 SPRING term's dates were moved to cover today. On the real evaluation data the
  same date has no active term: courses and suggestions then correctly report "There is no
  single active academic term".
- **Students:** `layla.nasser@student.guc.edu.eg` (A) and `youssef.adel@student.guc.edu.eg`
  (B), in separate Playwright browser contexts. They share the course CSEN503.
- **Timers:** focus sessions were shortened by moving their start time back in the disposable
  database (start and focus start only). They were then completed through the UI.

## Completion matrix

"Before" is what the audit found at the start of this task; "Now" is after this task's work.

| # | Requirement | Before | Now | Evidence |
| --- | --- | --- | --- | --- |
| 186 | Persistent companion and personal room | COMPLETE | COMPLETE | Companion and room layout survive refresh and a second device (journey E) |
| 187 | General and course-specific study goals | COMPLETE | COMPLETE | CSEN503 weekly goal created in the UI (journey A) |
| 188 | Timetable-aware study suggestions | UNVERIFIED (no active term in seed data) | COMPLETE | Timetable verified (8 class slots). Suggestions use declared availability outside classes; one was accepted into the plan |
| 189 | Start focus sessions | COMPLETE | COMPLETE | Course- and goal-linked session started |
| 190 | Pause, resume, end and take breaks | COMPLETE | COMPLETE | ACTIVE → PAUSED → ACTIVE → BREAK → ACTIVE → COMPLETED in the UI. "End early" is covered by automated tests |
| 191 | Session history and accumulated study time | COMPLETE | COMPLETE | My progress: history list, today, week and lifetime totals |
| 192 | Unlock clothing, skins, food and furniture through study | PARTIAL: skins were free and food did not exist | COMPLETE | Points from sessions unlock clothing, coats (skins), food types and furniture |
| 193 | View owned/locked items and milestone progress | PARTIAL: accessories only | COMPLETE | My progress → Rewards and milestones: all 4 categories, next unlock and progress |
| 194 | Equip owned clothing and skins | PARTIAL: any coat could be chosen | COMPLETE | Locked coats are disabled in the UI and refused by the server (`403`) |
| 195 | Feed the companion with owned consumables | MISSING | COMPLETE | Feeding kibble 1→0 and fish 2→1; the Feed button is disabled at 0 (journey F) |
| 196 | Decorate the room with owned furniture | COMPLETE | COMPLETE | Place, rotate, move, and refusal of duplicates and invalid spots (journey E) |
| 197 | At least two playable relaxation games | MISSING | COMPLETE | Memory match and sliding puzzle, both played to completion (journey G) |
| 198 | Weekly and course-specific statistics | COMPLETE | COMPLETE | Week by day and by course (CSEN503 30 min, general 1 h) |
| — | Multiplayer study cafe | COMPLETE | COMPLETE | Journey B |
| — | Customisable cat avatars | COMPLETE | COMPLETE | Name, coat (owned), eyes and accessories, shown in the cafe |
| — | Real-time movement and presence | COMPLETE | COMPLETE | B's canvas changed when A moved; presence counts on both sides |
| — | General and course-specific tables | COMPLETE | COMPLETE | Table A set to "CSEN503 only"; B (registered) joined |
| — | Private invitation-only tables | UNVERIFIED | COMPLETE | Uninvited join refused; host invite → B's invitation alert → joined (journey C) |
| — | Shared focus sessions | COMPLETE | COMPLETE | "Focusing together (2)". The join button is hidden for participants |
| — | Optional real voice chat | UNVERIFIED | COMPLETE | Verified with a local LiveKit server, three Chrome students and synthetic audio: 29 of 29 checks (see setup-testing-and-limitations.md) |
| — | Community library (voluntary sharing, course/year/term/type, search, preview, bookmarks, one vote, private AI aids, edit/withdraw, reports, coordinator moderation) | — | COMPLETE | 19 of 19 browser checks on a disposable database, plus integration and HTTP access-control tests |
| — | AI lecture summaries | COMPLETE | COMPLETE | Real Groq calls; key points quote the notes (journey D) |
| — | Flashcards | COMPLETE | COMPLETE | 8 cards, none discarded |
| — | Practice questions and explanations | COMPLETE | COMPLETE | 5 questions with explanations. The first attempt failed on provider output and the UI allowed a retry |
| — | Private saved learning materials | COMPLETE | COMPLETE | Uploaded `.txt`, saved with course, reopened after refresh with all outputs |
| — | Blocking and reporting | COMPLETE | COMPLETE | Journey H |

## Navigation (six sections, one page)

The six sections are tabs on the existing route `/student/mochi-world`. No new routes and no
changes to the rest of the website.

1. **Home:** companion (name, coat, eyes, accessories, feeding, blocked students) and My room.
2. **Study planner:** focus session, study with your materials, goals, planner and
   availability.
3. **Study cafe.**
4. **Learning library.**
5. **Relaxation:** two games. While a focus session is running, games are replaced by a prompt
   to pause or take a break first, so game time never overlaps counted focus time.
6. **My progress:** statistics and history, plus rewards and milestones.

## User journeys (browser results)

| Journey | Result |
| --- | --- |
| A. Course goal → suggestion → focus → reward → use | **Pass.** CSEN503 goal; suggestion Fri 10:15–11:00 accepted; 30-minute session credited 30 minutes and was reward-eligible; 35 points and 1 kibble; kibble fed to the companion |
| B. Two students: see, move, table, shared focus | **Pass** |
| C. Private table and invitations | **Pass**: refused while uninvited ("This table is invitation only."), invited, joined |
| D. Upload → summary → flashcards → questions → revisit | **Pass** (questions needed one retry after a provider-output failure) |
| E. Unlock furniture → place → rotate/move → refresh | **Pass**: plant unlocked at 100 points; desk at (2,3) rotated 90°; identical after refresh |
| F. Feed with owned food; quantity updates | **Pass** |
| G. Both games; no study time, no rewards | **Pass**: both games completed. Week minutes, sessions, points and food were identical before and after |
| H. Block, report, logout revoke access | **Pass**: report saved; block removed B from the table and from each other's view; after logout the old cookie got `401` |

## Defects found and fixed during this audit

1. **Stale room ownership after a reward claim** (Home). The room loaded in parallel with the
   companion's claim, so newly unlocked furniture stayed locked until refresh. Now a claim that
   grants something refreshes the page sections.
2. **Duplicate unlock announcements under concurrent claims.** A concurrent claim that granted
   nothing could still report the same unlocks. Claims now report only their own grants (unit
   test added).
3. **Reward toasts suppressed** when the claiming effect was superseded. Toasts now always show.
4. **Mis-encoded separators** ("Â·", "â€“") in Study planner and session history text were
   corrected.
5. **Stale wording**: cafe messages pointed to the "Study tab" and "Companion tab"; they now
   name the new sections.
6. **Food under concurrent claims.** Food tiers depended on a points total read once per
   claim. It is now re-read per milestone (see the remaining limitation below).

Rechecked from the previous round: shared-focus button visibility (correct), block unseating
(correct), session invalidation on logout (correct).

## Remaining defects and limitations

Three defects listed here earlier are now fixed and verified (2026-12-09):

- **Food tier under simultaneous claims:** eight concurrent claims of three milestones now grant
  exactly 3 kibble and 1 fish (MongoDB integration test "concurrent reward claims grant once").
- **AI failures:** failed generations record a stable reason, and the student sees a
  plain-language explanation (library unit test, and in the browser: "AI study tools are switched
  off … Your saved materials still work").
- **Plan to focus:** "Start focus" on an accepted plan item prefills the focus form and the
  session is linked by `planItemId` (service test, and in the browser).

Remaining:
- **Evaluation data has no active term today.** Course goals, course tables and timetable
  suggestions need an active term in the real data.
- **Cafe state is in memory and single-process** (unchanged; see limitations).
- **Full client suite** was not rerun, because it previously stalled. Client coverage is lint,
  the build, and the sprite and game tests.

## Screenshots

These are in [`screenshots/`](screenshots/). They show the provisional UI with synthetic
seeded accounts.

| Section | File |
| --- | --- |
| Home (companion, feeding) | `sec-home.png` |
| Home (room after placing, rotating and moving) | `sec-home-room.png` |
| Study planner | `sec-planner.png` |
| Study cafe (course table, shared focus; A and B) | `sec-cafe.png`, `sec-cafe-a.png`, `sec-cafe-b.png` |
| Study cafe (private table after invitation) | `sec-cafe-private.png` |
| Learning library | `sec-library.png` |
| Relaxation (both games solved) | `sec-relaxation.png` |
| Relaxation (blocked while a session is running) | `sec-relax-blocked.png` |
| My progress | `sec-progress.png` |
