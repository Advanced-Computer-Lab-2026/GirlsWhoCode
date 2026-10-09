# Requirement 23 — Administrator course offering views

## Authority and scope

Functional Requirements workbook row 24: dependency 1 (login), actor Administrator.
Action: "view course offerings for an academic term and select an offering to view all of its details and slots".

Mandatory notes:
"A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Refer to the MET and DMET Curriculum sheet."

The user approved the read endpoints and readable enrichment while preserving Requirement 22 identifiers. No scheduling, creation changes, duplication, editing or deletion is included. Unpublished offerings are visible to Administrators. Publication restrictions on scheduling are not bypassed by a read endpoint.

The curriculum sheet was inspected: two contact hours represent one lecture/tutorial/lab, and semester eight defaults to bachelor projects for non-Advising students. Reads display existing catalogue identity and stored slots; they do not generate groups, reinterpret recommended-semester eligibility, infer contact hours from credit hours, or change curriculum data.

## Routes and validation

- `GET /api/course-offerings?termId=<ObjectId>&page=1&pageSize=20`
- `GET /api/course-offerings/:offeringId?termId=<ObjectId>`

Both require an explicit 24-hex-character termId and verify that the term exists. Detail also validates offeringId and scopes the lookup to the selected term. IDs are normalized to lowercase for lookup. Unsupported query/path fields are rejected. Pagination uses positive integer strings, defaults page=1/pageSize=20, and caps pageSize at 100. Unsafe integer/offset values are rejected. GET accepts no nonempty JSON body.

The list includes published and unpublished offerings, sorted by `_id` ascending, with database skip/limit and a term-filtered total count. A valid empty term returns data=[] and totalPages=0; a page past the end returns data=[] while retaining the total. As with ordinary offset pagination, concurrent data changes can change page boundaries; the count and page are not a transactional snapshot.

## Response

List: `{ data: [offeringDetails], meta: { page, pageSize, total, totalPages } }`.
Detail: `{ data: offeringDetails }`.
Both return 200.

Each offeringDetails preserves:
- `_id`, `courseId`, `academicTermId`: Mongo ObjectId strings;
- `eligibleGroups`: `{ major, semester }[]`;
- `isPublished`: Boolean;
- `createdAt`, `updatedAt`: ISO timestamps;
- `slots`: all embedded slots, preserving their stored order.

Read enrichment:
- `course`: `{ _id, courseCode, name }`;
- `academicTerm`: `{ _id, academicYear, season }`;
- each slot `instructors`: `{ _id, fullName }[]`, aligned with `instructorIds`.

Every slot includes `_id`, `type`, `groupNumber`, `instructorIds`, `day`, `startTime`, `endTime`, `room`, `maximumCapacity`, `assignedStudentCount`, `remainingCapacity`, and readable instructors. Types and season retain canonical enum values. Day retains the canonical numeric model value. Times retain canonical HH:mm fields; no shared field rename is introduced.

remainingCapacity is calculated by the existing serializer as maximumCapacity - assignedStudentCount. It is never persisted. Reference IDs are never replaced by populated objects. Only explicitly projected related fields are exposed; User/account records are never queried. If legacy/shared data has a dangling course or instructor reference, its canonical ID remains and the missing readable object is null; the UI identifies it as unavailable without inventing a name.

## Errors and protection

Envelope: `{ error: { code, message, details? } }`.
- 400 VALIDATION_ERROR: missing/malformed IDs, invalid pagination, unsupported fields.
- 404 ACADEMIC_TERM_NOT_FOUND: selected term does not exist.
- 404 COURSE_OFFERING_NOT_FOUND: selected offering does not exist in that term.
- 500 INTERNAL_ERROR: sanitized unexpected server/database failure.
- Shared authentication supplies 401 for an unavailable/invalid session and 403 for a non-Administrator.
- Without injected shared read protections, 503 AUTH_INTEGRATION_REQUIRED.

Production has no header-based identity or authentication replacement. The existing application/router factories accept a separate readProtections chain for the team's requireAuth and requireActor('administrator'). GET does not add mutation CSRF requirements; existing POST protections are preserved. Test-only protection fixtures are not registered by server startup.

## Frontend and verification

Temporary page: `/admin/course-offerings/view`; existing creation page stays `/admin/course-offerings`.
It accepts a term ID because no approved term lookup API is available, lists offerings with identity/publication, paginates, fetches selected detail, displays eligible groups/year/season/all slots/instructors/capacities, and returns to the list. It handles loading, empty pages and structured errors. AbortSignal cancels obsolete/unmounted requests.

The feature-local fetch read adapter is temporary because client/src/api/http.js is absent. It forwards cookie credentials and abort signals, preserves envelopes/errors, and supplies no identity or mutation CSRF token. Replace it with the approved shared client when available without creating alternative session infrastructure.

Run `node --test server/test/courseOfferingCreate.test.js server/test/courseOfferingView.test.js`, `npm run build --workspace client`, `npm run lint --workspace client`, and `git diff --check`.
Tests use injected repositories and localhost HTTP; they neither connect to MongoDB nor mutate shared data. Each read fixture asserts zero writes and unchanged offering data. Tests cover all required offering/slot fields, visibility, term isolation, list/detail errors, pagination, security, response envelopes, and temporary adapter behavior. Requirement 22 tests remain regression coverage.

Live MongoDB and authenticated browser E2E verification are separate integration checks. Missing shared auth/client and the previously reported MongoDB DNS issue are not bypassed here. No database connection/index initialization is run by these tests.

## Current frontend handoff — 7 October 2026

The [Req22/23/25 frontend compliance follow-up](course-offerings-frontend-compliance.md)
supersedes the temporary frontend/adapter descriptions above. Resource calls now
live in client/src/api/courseOfferingsApi.js; the three DemoApi files are removed.
Shared http.js/auth/role-layout and form-library integration remain unavailable
and explicitly blocked pending Yasmin's shared handoff. Backend behavior and
canonical data conventions are unchanged. See the follow-up for current UI
behavior, safe verification results and remaining compliance gaps.
