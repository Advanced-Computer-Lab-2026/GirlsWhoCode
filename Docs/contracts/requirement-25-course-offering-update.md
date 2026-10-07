# Requirement 25 — Course offering and slot updates

Owner: Karen; branch feature/22-course-offering-create. Source: Functional Requirements workbook row 26. Actor: Administrator. Dependency: 23 (view/select an offering). Sprint: 1. Marks: 2.

Exact action: "update a course offering or one of its lecture, tutorial or lab slots".

Complete Extra Comments / Notes:
"A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Updating a slot must not create a timetable conflict or reduce capacity below its assigned-student count. Refer to the MET and DMET Curriculum sheet."

## Sources and existing conventions

Reread the workbook/curriculum, Final Schema.html, Team Rules v1.1, FINAL v1.3 shared auth/client integration contract and course info.pdf; inspect repository Final Schema and Req22/23 contracts/models/code. The workbook is the available exact requirement source, rather than a separate requirements PDF. Preserve approved canonical courseCode, startTime/endTime and Boolean isPublished, despite older schema code/time conventions. No canonical model or previous endpoint contract changes.

The curriculum explicitly equates two contact hours with a meeting; Course lacks separate contact-hour fields, and no approved automatic mapping is established. This update neither generates slots nor imposes recommended-semester eligibility or bachelor-project restrictions.

## API

- PATCH /api/course-offerings/:offeringId?termId=<ObjectId>
  - Nonempty partial body: eligibleGroups and/or isPublished.
  - eligibleGroups uses Req22 major/semester validation; supplied array replaces that field only.
- PATCH /api/course-offerings/:offeringId/slots/:slotId?termId=<ObjectId>
  - Nonempty partial body: type, groupNumber, instructorIds, day, startTime, endTime, room, maximumCapacity.
  - Omitted properties retain their authoritative stored values.

Both require explicit 24-hex-character termId and path identifiers. No extra parameters/fields; no bulk replacement slots, slot addition/removal, course/term reassignment, count edits or computed-field writes. Course/term identity stays fixed so unique course+term identity and downstream references are preserved. Academic year/season remain on AcademicTerm; this feature does not edit catalogue, term or instructor documents.

200: { data: offeringDetails }, using the unchanged Req23 enriched detail shape and Req22 serializer. IDs remain strings, all slot IDs/other slots and creation timestamp are preserved, and remainingCapacity is calculated as maximumCapacity - assignedStudentCount. No User/account information is queried or returned.

Errors use { error: { code, message, details? } }:
- 400 VALIDATION_ERROR: invalid IDs/body/query, unknown fields, empty PATCH, invalid merged time order/duplicate instructors.
- 404 ACADEMIC_TERM_NOT_FOUND, COURSE_OFFERING_NOT_FOUND, SLOT_NOT_FOUND, COURSE_NOT_FOUND, INSTRUCTOR_NOT_FOUND.
- 409 CAPACITY_CONFLICT, ROOM_CONFLICT, INSTRUCTOR_CONFLICT, SLOT_IN_USE, OFFERING_IN_USE, STALE_OFFERING; duplicate-key races retain COURSE_OFFERING_EXISTS.
- 503 AUTH_INTEGRATION_REQUIRED when shared security is unavailable.
- Shared protection chain supplies 401/403; unexpected failures return sanitized 500 INTERNAL_ERROR.

## Business rules and persistence

Validate selected term and offering membership plus the existing Course reference. Validate slot fields using the existing Req22 full slot schema after merging the partial patch. Instructor IDs must exist. Capacity must stay at or above assignedStudentCount; counts remain server-owned. Conflict checking compares the candidate to all other slots in the same offering and all selected-term offerings, published or unpublished. Exclude only the target slot; same-day room/instructor overlaps use Req22 half-open intervals. Adjacent times and other terms are not conflicts.

Component type changes cannot invalidate assigned slots, schedule/template assignments, or slot-change requests whose componentType must still match; reject a type change if assigned students or such references exist. Same-type ordinary slot edits remain available. No cascade/reference rewriting.

A mutation shares Req22's per-service creation queue. The unchanged canonical capacity validator needs the server-read assignedStudentCount as Query validation context; it is never added to the database update. Persistence writes only permitted fields in one conditional findOneAndUpdate with runValidators and arrayFilters for the exact embedded slot. The filter matches the previous authoritative offering snapshot including slots/counts, publication, groups, identity and updatedAt. A changed snapshot returns 409 and writes nothing. It never replaces the slot array or writes assignedStudentCount/remainingCapacity. No canonical schema/version-field change.

### Resolved unpublishing policy — Option 2

The user-approved conservative policy protects ANY existing schedule that references
this offering, regardless of state. DRAFT, READY_FOR_STUDENT_REVIEW and PROCESSED
all block unpublishing with 409 OFFERING_IN_USE and no write. The repository checks
schedule references without a state filter; no ACTIVE enum or canonical model change
is introduced. PUBLISHED template references independently block unpublishing.
Publishing or same-state updates proceed normally. Unpublishing without schedule or
published-template references is allowed. The temporary pending-policy response has
been removed; there is no remaining DRAFT mapping decision for this feature.

The local queue is not a distributed lock. Conditional writes protect the same offering against concurrent updates/count changes, but room/instructor checks across different offerings and reference checks across collections can still race with other processes/features. The existing shared locking/transaction strategy must be agreed with scheduling owners before multi-writer production verification; no alternate shared locking infrastructure is invented here.

## Security/frontend

PATCH reuses the existing injected mutation protection chain: shared requireAuth, Administrator authorization, CSRF and origin validation. Defaults remain fail-closed. GET protection and POST creation behavior stay unchanged. No production test-header identity.

Shared middleware and client/src/api/http.js remain absent. The temporary feature-local PATCH adapter forwards credentials, an existing in-memory CSRF token, AbortSignal, and structured envelopes/errors; it does not issue tokens, retry mutations, or implement auth. The Req23 detail page embeds a simple editor for groups/publication and selected slots. Only changed permitted fields are submitted. Authoritative counts remain read-only. A successful response updates detail and the cached list; navigation/submission is disabled during a mutation. Validation and conflict errors are visible. No delete/duplicate/scheduling controls.

## Acceptance mapping

| Mandatory note | Implementation / test coverage |
|---|---|
| Catalogue course in one term | IDs stay fixed; term-scope and Course existence checks; malformed/missing/wrong-term tests |
| Academic year/term | Req23 academicTerm projection retained in update responses/detail |
| Assigned instructors | per-slot instructor IDs/existence/name projection retained |
| Eligible major/semester groups | strict partial offering update; omitted fields preserved |
| Publication status | Boolean update/display; all-schedule and published-template unpublish guards |
| All lecture/tutorial/lab groups | individual-slot patches preserve all unrelated slot data and IDs; tests for all three types |
| Every group field | canonical slot schema; tests for type/number/day/time/room/instructors/capacity/counts |
| System remaining capacity | serializer only; browser count/computed-field tampering rejected; no stored computed field |
| Published prerequisite for scheduling | no scheduling path/bypass; existing isPublished preserved/exposed |
| No timetable conflict/capacity below count | room/instructor/sibling/self-exclusion/adjacency/other-term and capacity boundary tests |
| Curriculum reference | inspected; no inferred/generated curriculum behavior |

Run Node tests for courseOfferingCreate, courseOfferingView and courseOfferingUpdate, frontend build, changed-file ESLint, and git diff --check. Fixtures use actual HTTP and canonical Mongoose validation with injected repositories/model query stubs. No Atlas connection, startup/index initialization or shared data mutation is performed. Authenticated browser/live MongoDB verification remains separate; not claimed complete.

## Final local verification — 7 October 2026

All 144 backend tests pass: Requirement 22 (48), Requirement 23 (31), and
Requirement 25 (65). Frontend production build and ESLint for all three changed
frontend files pass. Full client lint has one pre-existing error in the unchanged
shared button.jsx (react-refresh/only-export-components); no shared UI change is
included. No workspace defines a check script. Diff whitespace checks pass.

Schedule-state tests inspect the canonical repository query and prove that DRAFT,
READY_FOR_STUDENT_REVIEW and PROCESSED references all produce 409 OFFERING_IN_USE
without a persistence call. No pending-policy code remains. The tests use injected
repositories/model stubs and localhost listeners only, with no MongoDB connection.

This completes the local Requirement 25 implementation under the authorized
fail-closed integration boundary. Shared authentication/CSRF/client wiring, live
integration verification and merge remain team delivery dependencies; local test
results do not establish integrated course-level Done. Yasmin still coordinates
cross-process timetable/reference write protection with the scheduling owners.

## Current frontend handoff — 7 October 2026

The [Req22/23/25 frontend compliance follow-up](course-offerings-frontend-compliance.md)
supersedes the temporary frontend/adapter descriptions above. Resource calls now
live in client/src/api/courseOfferingsApi.js; the three DemoApi files are removed.
Shared http.js/auth/role-layout and form-library integration remain unavailable
and explicitly blocked pending Yasmin's shared handoff. Backend behavior and
canonical data conventions are unchanged. See the follow-up for current UI
behavior, safe verification results and remaining compliance gaps.
