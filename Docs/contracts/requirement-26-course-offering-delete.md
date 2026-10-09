# Requirement 26 — Course offering and slot deletion

Owner: Karen. Branch: feature/22-course-offering-create. Implementation decisions
approved by Karen in this conversation on 7 October 2026; these apply to Req26
only and do not approve shared architecture changes.

## Authority

Current available source: Downloads/Advanced Computer Lab/uni scheduling system.xlsx,
Functional Requirements row 27, all columns. Administrator; dependency 23;
Sprint 1; 2 marks.

Exact action: "delete a course offering or one of its lecture, tutorial or lab slots".

Complete Extra comments / Advising rules you MUST follow:
"A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. An offering or slot with assigned students cannot be deleted until those assignments are moved or removed. Refer to the MET and DMET Curriculum sheet."

Also read: ACL Team Rules v1.1 (2 October 2026), Shared Authentication/Client
Integration Contract FINAL v1.3 (4 October 2026), Final Schema.html, repository
Final Schema.pdf, course info.pdf, MET/DMET Curriculum, READMEs, Req22/23/25 contracts,
frontend compliance handoff, canonical models and existing implementation/tests.
No newer scheduling workbook or separate scheduling requirements PDF was found.
Karen confirmed this available workbook is current for this implementation.
AGENTS.md, TEAM_RULES.md, SCHEMA_HANDOFF.md, API_CONTRACT.md and feature-contract
TEMPLATE.md are unavailable; their contents are not inferred.

Final Schema explicitly prohibits deleting assigned offerings/slots or invalidating
schedules, requests, financial records or audit history. Remaining capacity is
calculated, not persisted. The curriculum's two-contact-hours-per-meeting note does
not define new deletion restrictions. Retain canonical day/startTime/endTime and
uppercase slot/schedule/template enums despite generic weekday/startMinute/endMinute
and lowercase status instructions. No schema migration or curriculum inference.

## Interface and security

- DELETE /api/course-offerings/:offeringId?termId=<ObjectId>
- DELETE /api/course-offerings/:offeringId/slots/:slotId?termId=<ObjectId>

Administrator only, through the existing injected requireAuth, actor authorization,
CSRF and origin mutation chain. No production identity headers, independent auth,
user/role body fields or privilege bypass. Missing shared protection integration
remains fail-closed with 503 AUTH_INTEGRATION_REQUIRED. Shared session/auth/CSRF
middleware is still absent from this branch; test stand-ins never enter startup.

Strict Zod validates params/query/body into req.validated. IDs are 24 hexadecimal
characters normalized to lowercase. Explicit termId is mandatory; unsupported query
fields and nonempty bodies are rejected. An absent body or empty object is accepted;
there are no browser-supplied counts, force flags or cascade options.

Success: 204 No Content, with no body, for either resource.
Errors: { error: { code, message, details? } }.
- 400 VALIDATION_ERROR: malformed/missing IDs, unknown input or invalid JSON.
- 404 ACADEMIC_TERM_NOT_FOUND, COURSE_OFFERING_NOT_FOUND (including wrong term),
  SLOT_NOT_FOUND.
- 409 OFFERING_IN_USE / SLOT_IN_USE: assignments or protected reference.
- 409 FINAL_SLOT_REQUIRED: deleting the final remaining slot.
- 409 STALE_OFFERING: authoritative snapshot changed before persistence.
- Shared protections provide 401/403. Unexpected failures produce sanitized
  500 INTERNAL_ERROR; no raw exceptions/credentials are returned.

## Approved deletion policy

Hard deletion only; no soft-delete fields, cascades, reference rewriting or implicit
unpublishing. Published and unpublished offerings are equally eligible when all
other conditions pass. Course, term, instructor and dependent records are retained.

Entire offering: every embedded slot must have assignedStudentCount exactly zero,
and no identifiable protected offering dependency may remain.
Individual slot: its assignedStudentCount must be zero; another slot must remain;
no identifiable protected dependency may refer to the target slot. Assignments and
references to other slots alone do not block it. Capacity/remaining-capacity values
are not deletion authorization inputs.

| Resource | Entire offering guard | Individual slot guard |
|---|---|---|
| Schedule | courseAssignments.courseOfferingId | same assignment contains offering ID and assignedSlotIds target |
| StandardScheduleTemplate | courseAssignments.courseOfferingId | same assignment contains offering ID and assignedSlotIds target |
| SlotChangeRequest | courseOfferingId | matching offering and currentSlotId or replacementSlotId |
| CalendarIntegration | eventMappings.courseOfferingId | same mapping contains offering ID and slotId |
| StudentSchedulingPreference | preferredGroups.courseOfferingId | matching groupNumber is referenced and no other slot with that groupNumber remains |
| GraduationPlan | same COURSE assignment has courseId and targetAcademicTermId matching unique offering | no slot identity: no slot guard |

Schedule DRAFT, READY_FOR_STUDENT_REVIEW and PROCESSED all block. Template DRAFT and
PUBLISHED both block. Slot-change PENDING, APPROVED, REJECTED and WITHDRAWN all block.
Calendar mappings remain protected regardless of connection/sync status. Preference
records identify groupNumber without a component type, so another remaining slot
with that stored number preserves the identifiable group. No preferences are
rewritten. Graduation-plan status does not exempt its exact course/term dependency.
Queries use $elemMatch where necessary to avoid combining different array entries.

SwapRequest refers to source/desired/completed templates; protecting those templates'
current offering/slot assignments protects this established dependency chain. No
swap, schedule, request, calendar, preference or plan record is mutated.

## Identifiability limits and shared decisions

MandatoryCourseRemovalRequest, ExtraHoursRequest and student academic records use
catalogue course/term fields; they do not establish a direct offering/slot foreign
key. ExtraHoursFinancialRecord identifies its request and financial records, not an
offering/slot. Matching catalogue/term data alone does not block deletion or authorize
rewriting these records. Direct schedule assignments are still protected even when
addedByExtraHoursRequestId identifies the originating request.

ScheduleActivityHistory stores scheduleId/version but no past assignment snapshot.
Old SwapRequest completion snapshots retain group details, not historical offerings
or slots. Once no stored identifier establishes a past target dependency, this
feature cannot reconstruct one. No historical record is changed.
Notification.relatedEntityType has no approved offering/slot vocabulary on this
branch. ID coincidence in relatedEntityId is not treated as a dependency. Mixed
extra-hours snapshot/history values likewise have no approved offering/slot mapping.
Stronger historical/generic-reference preservation requires a Yasmin/schema-owner
contract and appropriate source data; no mapping or field is invented here.

## Persistence and concurrency

Deletion uses the existing per-service mutation queue also used by creation/updates.
It reads the explicit term and offering, checks authoritative assignments/final slot,
then queries protected references immediately before persistence.

Both persistence operations compare the authoritative snapshot: _id, courseId,
academicTermId, slots including counts, eligibleGroups, isPublished and updatedAt.
A mismatch yields 409 with no deletion. Offering deletion is findOneAndDelete;
slot deletion uses a conditional findOneAndUpdate with $pull for only the target
embedded _id and runValidators=true. Other slot identities/counts remain unchanged.

This is NOT full cross-collection atomicity. Another feature/process can insert a
reference between the reference query and conditional write without changing the
offering snapshot. The local queue and even a standalone transaction cannot provide
foreign-key enforcement without participation by reference writers. Multi-writer
production activation remains blocked on a shared synchronization decision from
Yasmin and the reference-writing owners. No global lock, new transaction protocol,
shared field or canonical model change is introduced or claimed tested here.

Req25 Option 2 and publication policy are unchanged; no UNPUBLISH_POLICY_PENDING or
ACTIVE enum is introduced. Requirement 24 is outside scope.

## Frontend

Existing /admin/course-offerings/view page composes OfferingDeleteActions beside
existing details/update UI. Resource DELETE functions live in courseOfferingsApi.js;
no DemoApi adapters or component-level network calls are introduced.

The current temporary resource transport remains because shared http.js/Axios is
absent. It forwards cookies, AbortSignal and existing in-memory CSRF tokens, including
bodyless DELETE, handles successful 204 before JSON parsing, preserves structured
errors and never retries mutations. It does not issue tokens or authenticate users.

Delete Offering and Delete Slot have distinct, target-identifying destructive
confirmations. Cancel receives focus on opening; Escape cancels when idle; cancellation
returns focus to the originating action. Confirmation and pending controls prevent
duplicate submission; a synchronous request coordinator closes the pre-render click
race. Unmount cancels callbacks. Update controls also disable during deletion.

No optimistic removal: after server 204, offering deletion clears selection, removes
the acknowledged offering from cached list state and refetches the current/clamped
page. Slot deletion retains the offering/other slots, removes only the acknowledged
slot from displayed/cached state, then GET reloads full details and refreshes its list
entry. Read refresh failures preserve the known deletion success and show the read
error; they do not suggest the DELETE failed or restore deleted data. Success returns
focus to the page heading. Loading/pending/status/error and visible return paths reuse
the current feature patterns, shadcn Button and theme tokens. 401 clears protected data;
403/network errors do not imply logout.

Shared http.js/auth Context/role layout/guards, Sonner and React Hook Form remain
absent and require Yasmin's approved shared handoff. No dependencies are installed.

## Verification strategy

Node tests exercise the real service/repository/controller/routes with canonical-model
query stubs, injected records, conditional persistence and independent HTTP reloads.
Fixtures never connect to MongoDB or initialize indexes. Reference filters are
executed against stored-shape fixtures, including unrelated and cross-array entries.
Tests cover assignments, final slot, all schedule/template/request states, calendar
mappings, preferred groups, course/term plan dependencies, malformed/unsupported input,
security, no guessed notifications, unchanged dependencies and concurrent snapshot
changes. Existing Req22/23/25 and frontend tests remain regression coverage.

Frontend tests exercise actual resource/workflow functions and static React rendering
of confirmations/disabled controls/errors. They verify no parsing of 204, CSRF without
body, no retries, no state acceptance before server success, duplicate guarding,
cancellation, cached-list removal/page adjustment and remaining-slot preservation.
They do not claim browser interaction E2E, actual shared session integration, live
MongoDB durability or cross-collection concurrency verification.

Run all four server test files and both frontend test files, client production build,
changed-file and full frontend ESLint, and git diff --check. No workspace currently
provides npm run check. Leave all changes unstaged for Karen's manual review/commit.
No Git write, startup/index/environment change or shared Atlas operation is authorized.
Retain this conversation for course AI chatlogs and exclude secrets from exports.

## Actual local verification — 7 October 2026

- Combined six-file Node test run: 239 passed, zero failures/skips (215 backend,
  24 frontend). Backend: Req22 48, Req23 31, Req25 66, Req26 70.
- After the final focus-return correction, both frontend files reran: 24 passed.
- Client production build: passed after the final frontend correction.
- Changed frontend files/new frontend test ESLint: passed.
- Changed backend files/new backend test: ESLint no-undef/no-unused-vars passed
  using the installed client binary with no config lookup (no server lint config).
- Full client lint: the only failure remains the unchanged shared button.jsx:56,
  react-refresh/only-export-components. No shared component fix is included.
- No root/client/server npm run check script exists.
- Git diff whitespace checks: passed, including checks of new files.

The sandbox initially denied localhost listeners; the same safe test command was
rerun with approval outside the sandbox. No database connection was made. Static
rendering/function tests do not verify real-browser focus/interaction or live database
persistence. Full integrated Done still requires shared foundation/concurrency
handoff, live integration evidence and reviewed merge. All files remain unstaged;
no commit or push was performed.
