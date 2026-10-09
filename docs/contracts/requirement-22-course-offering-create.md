# Requirement 22: course offering creation

Owner: Karen. Implementation handoff on `feature/22-course-offering-create`.
Scope: creation only. No listing, editing, deletion, duplication or publication
management endpoints; no Requirements 16, 18, 23, 24, 25 or 26 implementation.

## Sources and accepted strategy

Read-only references: ACL_Team_Rules.pdf v1.1, FINAL v1.3 shared authentication
integration contract, Final Schema.html, and the official requirements workbook.
Requirement 22 is Functional Requirements row 23, including its entire E23 cell.
The user's subsequent Scrum Master instruction authorizes canonical time strings,
manual slots, direct dependency-model validation, and a temporary demonstration UI.
Curriculum session counts are not generated or inferred from credit hours.

Action: "create a course offering and its lecture, tutorial and lab slots".

Notes: "A course offering is a catalogue course delivered in one academic term. It
includes the academic year and term, assigned instructor(s), eligible major/semester
groups, publication status, and all lecture, tutorial and lab groups. Every group
records its type, group number, day, start and end times, room, maximum capacity,
assigned-student count and system-calculated remaining capacity. A course without
a published offering in the selected term cannot be scheduled. Refer to the MET
and DMET Curriculum sheet."

## Creation interface

`POST /api/course-offerings`, Administrator only after shared security integration.
Request JSON (no query parameters):

```json
{
  "courseId": "100000000000000000000001",
  "termId": "200000000000000000000001",
  "eligibleGroups": [{ "major": "CSEN", "semester": 3 }],
  "isPublished": false,
  "slots": [{
    "type": "LECTURE",
    "groupNumber": 1,
    "instructorIds": ["300000000000000000000001"],
    "day": 1,
    "startTime": "09:00",
    "endTime": "11:00",
    "room": "C1",
    "maximumCapacity": 30
  }]
}
```

IDs above are illustrative: they must refer to existing database records.
`termId` maps to canonical `academicTermId`; year/season remain on AcademicTerm.
`isPublished` defaults to false, or accepts a Boolean explicitly on creation.
Slot types retain canonical uppercase values; no new status string is introduced.
Day is Monday=1 through Sunday=7. Times are zero-padded HH:mm, local Africa/Cairo,
with start strictly before end. No schema fields are renamed. Group/semester
numbers are positive integers and capacities are nonnegative integers.
At least one eligible group, slot and instructor per slot is required.
Recommended semester is not treated as hard eligibility. Slots may share group
numbers at nonconflicting times; there is no assumed one-of-every-type minimum.

Strict input rejects unknown fields, including assignedStudentCount and
remainingCapacity. The service initializes every new slot's assignedStudentCount
to zero. Remaining capacity is always calculated and is never persisted.

201 response: `{ "data": offering }`. The resource contains canonical `_id`,
`courseId`, `academicTermId`, eligibleGroups, isPublished, slots, createdAt and
updatedAt. Each returned slot includes its string `_id`, all canonical slot
fields and derived remainingCapacity. Timestamps are UTC ISO strings. `__v` is
not exposed. This document records the implemented interface for team review;
it is not a claim of separate Yasmin approval of every response field.

Errors: `{ "error": { "code", "message", "details"? } }`.
400 VALIDATION_ERROR, 404 COURSE_NOT_FOUND / ACADEMIC_TERM_NOT_FOUND /
INSTRUCTOR_NOT_FOUND, 409 COURSE_OFFERING_EXISTS / ROOM_CONFLICT /
INSTRUCTOR_CONFLICT, 413 PAYLOAD_TOO_LARGE, 500 INTERNAL_ERROR.
Field errors use details entries `{ field: "body.slots.0.endTime", message }`.
Unexpected errors never return stacks or connection details.

## Conflict and persistence behavior

The service validates course/term/instructor existence before any save, detects
conflicts within submitted slots and existing offerings in the selected term,
including unpublished offerings. Exact room identifiers and instructor IDs are
compared on the same day. Overlap uses half-open time intervals: adjacent meetings
are allowed. A slot with both conflicts reports ROOM_CONFLICT first.

Creation uses one canonical document save, with all embedded slots. A rejected
request writes no offering. The existing unique courseId+academicTermId database
index protects duplicates; E11000 becomes 409. Startup initializes that model's
indexes when MONGO_URI is supplied; no index reset or data migration is performed.

Checks and saves are serialized inside one service instance. This prevents
concurrent timetable conflicts within the default single Node process, but is not
a distributed lock. Multiple instances or other features writing offerings can
race on room/instructor booking. Same-course duplicates remain database-protected.

## Shared integration dependencies

`createApp({ protections })` accepts the ordered team's requireAuth,
requireActor('administrator'), and session CSRF/origin middleware. No protections
means POST returns 503 AUTH_INTEGRATION_REQUIRED. There is no unauthenticated demo
mode, alternate login system or runtime header-identity mechanism. Authentication
tests inject test-only protection middleware; they do not prove Gina's auth works.

The temporary page at `/admin/course-offerings` accepts existing IDs directly,
including instructor IDs; dependency lookup endpoints are unnecessary for creation.
Its feature-local fetch adapter must be replaced with the shared Axios client when
available. The CSRF input only forwards an existing token; it does not issue tokens.
It does not authorize the user. The default application cannot perform live UI
creation until the shared security middleware is wired in.

Supply MONGO_URI through local configuration; startup connects to MongoDB and
initializes CourseOffering. Existing Course, AcademicTerm and Instructor data must
already exist. No seed records, dependency creation endpoints or packages are added.
Team MongoDB collection-validator provisioning remains a shared dependency.

## Tests and verification limits

Run `node --test server/test/courseOfferingCreate.test.js` from the root.
Uses Node's existing test runner and real HTTP requests; no installed test package
is required. Test repository checks use actual canonical Mongoose validation,
but do not write MongoDB. The temporary frontend API helper is tested against the
HTTP endpoint with test-only protections. This is not a browser interaction test
or proof of live database durability. Run client build/lint through existing scripts.

Acceptance covers success, references, duplicates, invalid inputs, times,
capacities, room/instructor conflicts, count tampering, remaining capacity,
multiple slots/types/instructors, no partial saves, and security integration guard.

Note coverage: catalogue/term/year through references; instructors per slot;
eligibleGroups and isPublished persisted; all entered types/groups/fields retained;
assigned count owned by server; remaining capacity calculated. The downstream
published-offering scheduling restriction remains a consuming-service integration
obligation. No scheduling endpoint is added here. Curriculum counts remain manual,
as explicitly directed by the Scrum Master strategy.

## REQUIRES YASMINE DECISION

- Distributed timetable locking and cross-feature write coordination.
- Conflict comparison across distinct terms with overlapping teaching periods.
- Curriculum component-hour source and meeting-versus-section/count interpretation.
- Any stricter curriculum/season/major-placement restriction beyond current entry
  validation, including source discrepancies and odd-hour entries.

Shared middleware/client integration is a delivery dependency, not a request to
invent new authentication policy. Separate publication workflows remain out of scope.

## Current frontend handoff — 7 October 2026

The [Req22/23/25 frontend compliance follow-up](course-offerings-frontend-compliance.md)
supersedes the temporary frontend/adapter descriptions above. Resource calls now
live in client/src/api/courseOfferingsApi.js; the three DemoApi files are removed.
Shared http.js/auth/role-layout and form-library integration remain unavailable
and explicitly blocked pending Yasmin's shared handoff. Backend behavior and
canonical data conventions are unchanged. See the follow-up for current UI
behavior, safe verification results and remaining compliance gaps.
