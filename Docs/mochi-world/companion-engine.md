# Mochi's World: companion engine, Build mode and daily word puzzle

This document covers the companion game engine, contextual room interactions, Build mode, the
proposed extra companions and the daily word puzzle. Visual design and artwork are owned
separately; see `asset-contract.md`.

## 1. 3D companions: assessment and decision

**Decision: keep the existing 2D illustrated cats.** As the brief allows, no 3D animals were
introduced, because no source met the requirements.

| Requirement | What was found |
|---|---|
| Cat, duckling and puppy in **one consistent style** | No single permissive pack has all three. Quaternius *Ultimate Animated Animals* (CC0) has Shiba Inu and Husky but no cat or duck; the *Farm Animal Pack* (CC0) has a pug but no duck. Kenney *Cube Pets* (CC0) has a cat in a cube style. No CC0 or CC-BY animated duckling was found. |
| Warm, textured storybook style (not generic low-poly) | Every permissive candidate is flat-shaded, generic low-poly: the style the brief says to avoid. |
| Idle, walk, sit, sleep, eat, play, happy, petted clips | The closest is Vuena's *Low Poly Cat* (Sketchfab, CC BY 4.0; also published as CC0 in a GitHub repository, not verified here). It has idle, walk, run, jump, eat, sit and sleep, but no play, happy or petted clips, and no matching duck or puppy. Quaternius and Kenney animals have only locomotion and idle clips. |
| 6 coats, 4 eye colours, 6 accessories | Would need re-texturing and new attachment bones on every model, which is new 3D art work. |

The engine is still ready for a renderer change. `client/src/features/mochi-world/room/companionEngine.js`
keeps behaviour (paths, activities, timing) separate from drawing. Its `ACTIVITIES` table maps
each activity to a sprite row plus an effect, so a future renderer only needs to implement the
same states.

**Dependency cost, if suitable models are produced later:** `three` (about 150 KB gzip),
optionally `@react-three/fiber` and `@react-three/drei`. That adds a second (WebGL) canvas next
to the 2D scene. Lazy-load it for the Home tab only, and keep the 2D cats as the fallback for
low-power devices and reduced motion.

## 2. Contextual room interactions (Live mode)

The room is the main interface. In Live mode:

| Click | Companion walks there, then | Notes |
|---|---|---|
| Feeding station | eats (uses the treat chosen in Feed, else any owned food) | No food: opens Feed and explains how to earn more. |
| Bed | curls up on the bed and sleeps until woken | Clicking the bed or the companion again wakes it. |
| Wardrobe | sits; the Wardrobe panel opens | |
| Bookshelf | sits; the Learning Library opens | |
| Study desk | sits; the Study planner (focus timer) opens | |
| Toy basket, cat tree | plays (bounce and ball) | |
| The companion | is petted (hearts), or wakes up | |
| Floor | walks to that tile | |

- **Pathfinding:** breadth-first search on the tile grid. Furniture blocks walking; rugs do not.
  The companion stands on a free tile next to the object and faces it. If no tile is reachable,
  a message suggests rearranging the room in Build mode.
- **Affordances:** hovering an object shows a soft dashed outline and the action
  (for example "Feeding station: Feed"). Nothing is labelled permanently.
- **Keyboard:** arrow keys walk, Enter uses the adjacent object, and P pets. A room-objects menu
  appears only when focused with Tab. Actions are announced in a polite live region.
- **Animation states:** idle, walking, sitting, sleeping (slow breathing and "z"s), eating,
  playing, happy and petted. They are composed from the existing idle, walk and sit sheet rows
  plus canvas effects, with a soft contact shadow. No new artwork was required.

## 3. Build mode

Build mode is a separate mode, entered with the Live/Build switch or the Build tab.

- The catalogue shows owned and locked items. Locked items are disabled and show their points
  requirement. Each item shows whether it is in the room or stored.
- **Placing:** pick an item. A ghost preview snaps to the grid under the pointer. Invalid spots
  (walls, door, overlap on the same layer, capacity) turn red and cannot be placed. With the
  keyboard, arrow keys move the preview (kept inside the room) and Enter places it.
- **Editing:** drag to move. Dropping on an invalid spot returns the item and announces why.
  R rotates, Delete stores, arrows nudge. Undo and redo work with buttons, Ctrl+Z and Ctrl+Y
  anywhere on the page, but not in text fields.
- **Cancel and save:** Cancel discards the draft. Save sends the whole layout in one request.
  Live mode is disabled while there are unsaved changes.
- **Server:** `PUT /api/mochi-world/room/layout` `{ expectedVersion, items: [{ placementId?, itemId, x, y, rotation? }] }`.
  It uses the same `validateLayout` as single moves and the same compare-and-set `version`.
  A new entry must be owned (403 `MOCHI_WORLD_ITEM_LOCKED`). Existing entries keep their
  `placementId`. An item whose unlock no longer applies may stay where it is or be stored, but
  never moved. Stale versions return 409 with the latest room.
- The client preview (`room/buildMode.js`) mirrors the server rules. The server remains
  authoritative.

New starter furniture: `feeding-station`, `wardrobe` and `toy-basket` (all 1×1). The catalogue
now has an `interaction` field (presentation metadata only).

**Artwork needed:** illustrated `furniture-{id}.png` and `-r90.png` at 128 px per tile for these
three items. Until then they render as token-coloured blocks in the room and as icons in the
catalogue. `cafe/sprites.test.js` lists them in `PENDING_ARTWORK` and fails once art is
registered, as a reminder to remove them from that list.

## 4. Progression and the proposed extra companions

Unchanged: the server-authoritative timer, points (`perFocusMinute: 1`, `completionBonus: 5`)
and the reward ledger. Feeding, sleeping, playing, decorating and all relaxation games award no
points. The browser test checks that points are unchanged after every one of them.

**Proposal, not approved:** Duck at 180 points and Puppy at 350, as an appearance trait
`species` using the existing appearance-unlock ledger. Nothing is purchased, lost or revoked,
and animals never get sick or disappear. It is isolated behind
`MOCHI_WORLD_EXTRA_COMPANIONS=true` (server, default off), in
`companion/catalog.js` (`COMPANION_SPECIES`, `withCompanionSpecies`, `runtimeCatalogue`).
**Keep the flag off** until the thresholds are approved and duck and puppy artwork exists.
With the flag on, the wardrobe would list the species, but the client still draws a cat.

## 5. Daily word puzzle (Relaxation)

The puzzle is the third game, alongside Memory match and the Sliding puzzle.

- Five letters, six guesses, one puzzle per Cairo calendar day, the same for every student.
  The answer stays on the server until the puzzle is finished.
- Duplicate letters use standard scoring: exact matches first, then each remaining answer letter
  marks at most one other guess letter as present (`words/puzzle.js`, unit tested).
- Guesses must be in the ENABLE word list (8,636 five-letter words, public domain). Invalid words
  do not use a turn. The 557 answers are common, family-friendly words. Credits are in
  `client/scripts/mochi-world-art/CREDITS.md`.
- Progress is stored per student per day in `mochi_world_word_puzzles` (unique
  `{studentId, day}`; guesses appended with a compare-and-set `version`, so two tabs cannot
  spend the same turn).
- API: `GET /api/mochi-world/word-puzzle` and `POST /api/mochi-world/word-puzzle/guesses` `{ guess }`.
  Errors: 422 `MOCHI_WORLD_NOT_A_WORD`, 409 `MOCHI_WORLD_PUZZLE_FINISHED`,
  409 `MOCHI_WORLD_PUZZLE_CHANGED`.
- **Accessibility:** physical and on-screen keyboards. Every tile and key announces its state.
  State is shown by colour and border style (solid for correct, dashed for misplaced). Results
  are announced in a live region. Reduced motion disables the shake. Fits a 390 px screen.
- No rewards, and no third-party branding or assets.

## 6. Tests

- Server: `server/test/mochiWorldGames.test.js` covers duplicate-letter scoring, the dictionary,
  day rotation, persistence, Cairo day rollover, stale-turn rejection, layout save (atomic,
  locked, overlap, wall, forged id, stale version) and the species flag.
- Client: `client/src/features/mochi-world/room/engine.test.js` covers draft validation parity,
  undo and redo, paths, walk-to-object with a single arrival action, and sleep and wake.
- The browser demo used a disposable local database. It covers placement by pointer and
  keyboard, invalid feedback, collision, undo and redo, save, cancel, every room interaction,
  locked furniture, forged requests, and the full word puzzle on desktop and mobile.
