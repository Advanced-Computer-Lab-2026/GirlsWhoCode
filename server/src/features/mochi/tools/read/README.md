# Mochi academic read tools — Req. 133

These are read-only tools with strict shared term input and student-only actors.
They reuse the existing timetable, registered course, and academic-term services.
They reload active account/profile ownership before retrieval and again before
returning data. Existing schedule visibility is reused (normal: processed
standard; advising: review-ready or processed advising; never draft).

## Integration contract for Salma and Gina

- Export: `import { readTools, revalidateReadPermission } from './tools/read/index.js'`.
- Registry: register the array with the existing proposal tools only once the
  production chat service supports protected read results. Do not simply enable
  them in the current proposal-only runtime.
- Each successful result includes `data.provenance`, shaped exactly like the
  existing history `provenanceSchema` (protected, references with resource,
  recordId, permission). Collect the server-generated references of every
  successful academic read involved in a turn, deduplicate them server-side,
  and persist them via existing history append options; do not accept
  references from the LLM or client. Strip this metadata from provider-facing
  data if desired. Never classify an academic answer as public.
- Call `revalidateReadPermission({ownerId, conversationId, reference})` from
  the owner-checked history pipeline alongside existing action revalidation.
  It fails closed on unknown references, inactive/changed accounts, wrong
  schedule ownership, missing/hidden schedules and snapshot changes. The
  reference uses the actual schedule ID and a digest of authorized timetable
  data, term, and role. The existing history service still withholds cards.
- Tool output includes actual term, schedule, offering and assigned slot IDs.
  Registered-courses output also includes course IDs and total credit hours.
  Schedule sessions use Monday=1 through Sunday=7 and Cairo local time,
  including HH:mm labels. Review-ready schedules are provisional.
- Optional term selection: use exactly one active term by Cairo calendar date;
  explicit term must exist. `TERM_SELECTION_REQUIRED` means ask for the
  intended academic term instead of guessing. Coordinate surfacing this safe
  error and term selection information in the agent.
- Free periods: known gaps between classes only. Class-free days are listed as
  such, not as verified whole-day availability. Missing/hidden, empty or
  incompletely assigned schedules never produce free periods. No arbitrary
  campus-hours or personal-availability assumptions.
- Schedule/course cards use the shared card shape and preview row fields.
  Navigation targets are fixed `MY_SCHEDULE` and `MY_COURSES`, with
  `params: {termId}` so routing cannot silently use the wrong term. Gina must
  approve these production DTOs and validate the term parameter; the current
  preview-only frontend rejects non-empty params and cannot render these cards
  as production results yet. Cards are omitted when a full result cannot fit
  the preview's 12-row limit; the tool still returns authoritative data.
- The existing registry has a 32 KiB result cap; tools fail closed at 24 KiB.
  The agent has a smaller total provider-input budget, so Salma should verify
  realistic schedule payloads with the complete registry before production.
- No existing domain services, shared schemas, routes, models, credentials or
  UI files are edited. Live provider/database integration remains pending.

Run from repository root (existing project dependencies installed):

    node --test server/src/features/mochi/tools/read/studentScheduleCore.test.js server/src/features/mochi/tools/read/studentScheduleTools.test.js
    node --test server/src/features/mochi/contracts.test.js server/src/features/mochi/agent/toolRegistry.test.js

Tests use synthetic fixtures and no real student data or provider calls.

## Req. 134
Five advising-student-only tools are registered in the shared readTools array.
Academic history and graduation plans accept an optional term; preferences and
slot requests default to the unique active term. Wallet returns the latest
20 authorized transactions and pagination metadata. Free-text notes and
payment references are excluded from model-facing data. Protected history
revalidation reloads the owned snapshot and rejects changed or inaccessible
records. Only accepted graduation plans are returned.
