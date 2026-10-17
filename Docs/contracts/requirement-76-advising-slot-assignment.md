# Requirement 76 — Initial/additive advising slot assignment

Source: `uni scheduling system.xlsx`, Functional Requirements row 77.
Actors: Advisor / Coordinator. Dependency: 75. Sprint 2; 4 marks.

Action: "assign a student's lecture, tutorial and lab slots for a selected course".

Complete extra notes:

> The action must prevent overlapping slots and must update remaining capacity atomically so two users cannot take the same final seat.

## Integration boundary

Req62 creates an empty ADVISING DRAFT. Req63/71 add mandatory/selected courses;
those course-addition implementations are not present in the inspected main.
Req70 intentionally excludes already-selected and mandatory courses. Req75 relies
on Req70 and consequently cannot serve as the selected-course source for Req76.
Req76 reads actual Schedule.courseAssignments and reuses Req75's pure
serializeAvailableSlots function without changing its endpoint or eligibility rules.

Shared trusted session identity and active advising membership are required.
Advisors may write only their currently assigned advising students; Coordinators
may act on advising students under the existing staff role scope. Students and
Administrators cannot use these endpoints. Other staff schedule/history reads
retain their broader existing permissions.

## API

- `GET /api/students/:studentId/draft-slot-assignments?termId=...`
  returns `{data:{student,termId,scheduleId,updatedAt,courses}}`.
  Each course includes courseOfferingId, courseCode, name, isPublished,
  assignedSlotIds and available slots, remainingCapacity/isFull and conflict flags.
  No seats are reserved by this read.
- `POST /api/students/:studentId/draft-slot-assignments/:offeringId?termId=...`
  body `{slotIds:[...],expectedUpdatedAt:"UTC ISO timestamp"}`.
  IDs represent NEW additions only; no replacement/removal fields are accepted.
  Response 200 `{data:{scheduleId,termId,courseOfferingId,assignedSlotIds}}`.

400 invalid/duplicate input; 401 missing/inactive session; 403 wrong role or
cross-Advisor mutation; 404 missing advising student/term; 409 missing/noneditable
draft, course not selected, unpublished offering, full/inconsistent capacity,
clash, stale state or already-assigned slot. Mutations require the existing
session-bound CSRF token and origin protection. Unexpected failures remain sanitized.

Only existing ADVISING DRAFT courses can receive IDs belonging to their published
offering. Existing assigned IDs are preserved; they are never replaced or removed.
The command does not add courses, process/reopen schedules or alter visibility.
Schedule.version (the processing version) is not incremented by slot assignment.

## Capacity and concurrency

The service rereads student ownership, term, draft, offerings and assigned slots
inside a MongoDB transaction. It checks half-open timetable overlaps and capacity.
An offering snapshot conditional update increments only assignedStudentCount for
the newly assigned embedded slots. Remaining capacity is always derived.
The schedule update condition includes DRAFT/ADVISING, updatedAt and the complete
courseAssignments snapshot. Failed conditional writes abort the whole transaction,
including preceding capacity changes. MongoDB write-conflict retry revalidates from
fresh data; no sequential-save fallback or automatic browser mutation replay exists.

Tests use injected transactional snapshots/rollback and production-query assertions,
not a real shared database. Actual replica-set concurrent-write testing remains a
manual isolated-environment verification item.

## Approved component policy

Exactly one group per component type present in the offering is required. A group
is identified by (type, groupNumber); if it has multiple meetings, all those slot
IDs must be assigned. No absent component is invented. Missing components,
multiple groups of one type and incomplete meeting bundles are rejected before
capacity changes. Existing groups are preserved; only wholly missing components can be added,
never replacement or removal. Adding any slot of an already-assigned component
returns COMPONENT_ALREADY_ASSIGNED. Every meeting of a new group is assigned
together in the same transaction. This is the user's approved working
rule, not a readiness transition or curriculum-hour inference.

Published offerings are also checked for room/instructor conflicts against all
same-term offerings. This read does not establish global serialization with other
features inserting/editing independent offering documents. Shared multi-writer
coordination remains an architecture limitation.

## Website

Existing staff scheduling review → Assign Slots. Options come from the saved draft,
not the Eligible Courses or Available Slots tabs. Empty drafts explain Req63/71.
Success refreshes the existing weekly calendar; errors preserve selections.
Req62/70/73/75 panels remain unchanged.

## Weekday display correction

Team rules in docs/AI_RULES_PROMPT.md and the Req22 contract define Monday=1,
Sunday=7. Canonical slots store only the numeric day; Req75 and the weekly API
pass that same number through without a shift. A Saturday-first calendar label
array caused the mismatch. Calendar, course list, staff/student preference labels,
available-slot labels and PDF now use Monday-first labels. No stored weekday,
assignment, capacity or preference was migrated. Frontend labels share
client/src/lib/weekdays.js; regression tests also cover the PDF's labels.

## Existing component protection

The UI checks only actual assigned groups and disables every alternative of an
already-assigned component. Missing components start unselected. Selected new
groups are labeled not yet saved. Full, overlapping or unpublished groups cannot
submit; backend checks remain authoritative. No Req77/78 operation is provided.


## Manual acceptance checklist (isolated transaction-capable database only)

1. Use the approved isolated replica-set backend on 5001 and Vite on 5173.
2. Log in as the student's currently assigned Advisor, or as Coordinator. Open
   `/advisor/students/:studentId/scheduling-review` or the Coordinator equivalent.
3. Select the correct term and Assign Slots. Verify student identity and saved
   draft courses. An empty draft must explain Req63/71; selecting an eligible
   course in Req75 alone must not create an assignment.
4. Choose a saved course and one group per required component. All meetings in
   a chosen group must be selected together. Inspect times, rooms and seats.
5. Assign once; verify success feedback and refreshed weekly schedule. Reload
   and confirm persisted IDs/counts. Existing assignments cannot be replaced here.
6. Verify missing-component, full-slot, timetable-conflict, stale-draft and
   cross-Advisor errors leave schedule and counts unchanged. Race the final seat
   from two authorized isolated sessions: only one transaction may commit.
7. Successful write tests need existing legitimate draft courseAssignments from
   Req63/71 (or approved isolated fixtures). Req76 does not create those records.

No shared-database write or authenticated browser verification was performed.
