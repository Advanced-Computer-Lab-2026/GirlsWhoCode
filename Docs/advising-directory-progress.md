# Requirements 50–53: feature preparation

## Schema alignment on 5 October 2026

Directory search, sorting and projections now use canonical Student.studentNumber and User.gucEmail. Workflow test fixtures use the current lowercase status values; advisingReason remains the uppercase canonical enum. The service continues to validate enums from the actual Student model. schemaCompatibility.test.js checks query fields against the actual Mongoose schemas without connecting to MongoDB, and verifies rejection of an obsolete workflow value.

This does not approve the proposed feature API or add authentication, routes or network calls. Current shared advising-student routing belongs to the assignment feature and must be coordinated when adding reads. Frontend components remain unmounted; no functional test page is delivered by this alignment.

This work is not integrated and does not complete the requirements.

## Implemented locally

- Internal read service using canonical Student and User models, with explicitly limited projections.
- All advising students are included, including inactive students and students assigned to other advisors. Inactive inclusion is a provisional product decision.
- Trimmed, case-insensitive literal partial name/email search; exact university-number search preserving leading zeros.
- Advisor, major, single advising reason and workflow-status filters combine using AND.
- Stable student-number / Mongo-ID pagination with default size 20 and maximum 100.
- Display components for results, loading/error/empty states, pagination, selection callbacks and a summary with a return callback.
- Workflow update time is used directly; display uses Africa/Cairo. Null blocking step displays None.

## Integration still required

1. Agree the feature API contract with Yasmin: paths, strict Zod query/params validation, database-to-API names and centrally owned status mappings. The service returns internal database names; component props are a separate local view model.
2. Use the shared database connection and trusted session loader. Authorize active advisors before any service invocation. Do not restrict the directory to assigned students or assume administrators have access.
3. Add controllers, routes and the approved response adapter. No endpoint is mounted by this change.
4. Connect through the shared Axios client and resource API module, with obsolete-request cancellation. Compose the page and register its route centrally using the shared role layout.
5. Connect the feature-local search/filter controls and state to resource hooks. Replace the native input/select controls with approved shared controls/form integration when available. These dependencies are absent; no packages were installed. Changing/clearing criteria already resets page 1 and selection/return preserves criteria in memory.
6. Resolve pending-request categories, lifecycle meaning and term scope. The query helper throws if a pending-request filter is requested; it must not silently ignore it. Models for several candidate request types are still absent.
7. Implement details fetching and feature-specific authorized sections. This summary shell does not grant access to slot-change requests or private graduation plans. It does not implement academic history (54).
8. Confirm whether the full Student workflow enum is suitable for the schedule-status filter. The service validates against the canonical model but does not invent a narrower enum or status precedence.

## Validation

Run pure helper checks with:

`node --test server/src/services/advising-directory/query.test.js client/src/features/advising-directory/presentation.test.js client/src/features/advising-directory/directoryState.test.js`

These cover query construction and presentation helpers only. MongoDB execution, database-backed authorization, persisted reload, HTTP response mapping, rendered UI interactions and a frontend build still require integration/dependencies. No packages, lockfiles, models, authentication or shared routes are changed.

Before completion, exercise active-advisor access to another advisor's student, denial for unauthenticated/inactive/non-advisor users, malformed query rejection, combined/cleared filters, empty and failed reads, stable page boundaries, and details restrictions. Retain the AI conversation for the course chatlogs.

## Feature-local interaction work

`useAdvisingDirectoryState` owns only criteria, the draft search text and selected ID. Search applies on submit; filters apply immediately to the last submitted search. Records remain owned by the future resource hook. Return preserves criteria while the page stays mounted; reload/deep-link persistence is not implemented.

`AdvisingDirectory` accepts this state and dispatch, filter `options`, list `results`, and `details`. It composes controls, results and summary without registering a route or issuing network calls. A future page should keep the state hook mounted while switching list/details views.

- Options are arrays of `{ value, label }` keyed by `advisorId`, `major`, `advisingReason`, `workflowStatus`. Missing options disable that selector. Empty string means no filter and must be omitted by the eventual API adapter. Options must not be derived only from the visible page.
- Results use `{ status, students, meta }`; details use `{ status, studentId, student }`. Status is `idle`, `loading`, `success` or `error`. These are internal view props, not a shared API contract. A failed lookup can supply success with a null student. Retry callbacks belong to the resource layer.
- The resource layer must mark changed criteria loading, cancel obsolete requests and prevent stale results. The summary additionally checks the requested student ID before displaying returned data.
- Student view props include `assignedAdvisorId`: explicit null means Unassigned, while an unresolved name displays Not available. The internal read projection now retains the assignment ID to support this distinction.
- Selection/return moves focus to the view heading. Actual browser accessibility and layout verification are still outstanding.
- No sample students are embedded in the app. A populated database is the intended source once connected. Isolated test fixtures still serve edge-case testing; do not alter shared evaluation records for destructive or failure tests.

Remaining standards difference: native feature-local input/select controls currently replace missing shared controls and React Hook Form integration. This is temporary preparation, not approval to add shared infrastructure or dependencies. Pending-request UI remains absent until its definitions are agreed.
