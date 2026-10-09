# Course Offerings frontend compliance — Requirements 22, 23 and 25

Karen; feature/22-course-offering-create; 7 October 2026. This follow-up changes
frontend composition, resource modules and frontend integration tests only.
Requirements 24 and 26, backend business logic, canonical models, startup, package
manifests/lockfile, environment configuration and database data are outside scope.

## Authority and requirement rows

Read the supplied ACL project instructions, uni scheduling system.xlsx Functional
Requirements rows 23/24/26 (all columns), MET and DMET Curriculum, ACL_Team_Rules.pdf
v1.1, ACL_Shared_Authentication_Client_Integration_Contract_FINAL_v1.3.docx,
Final Schema.html, repository Final Schema.pdf, course info.pdf, READMEs and the
three existing feature contracts. No newer approved versions were found in the
specified Downloads folder. No separate scheduling requirements PDF was present.
AGENTS.md, docs/TEAM_RULES.md, docs/SCHEMA_HANDOFF.md and docs/API_CONTRACT.md were
not found; their absence was reported and their location requested. Available
PDF/contract sources do not establish that the missing editable sources exist.

All three requirements have actor Administrator, Sprint 1, and 2 marks each.
Requirement 22 depends on 16 and 18; 23 depends on 1; 25 depends on 23.

Exact actions:
- 22: "create a course offering and its lecture, tutorial and lab slots"
- 23: "view course offerings for an academic term and select an offering to view all of its details and slots"
- 25: "update a course offering or one of its lecture, tutorial or lab slots"

The complete notes for BOTH 22 and 23 are:
"A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Refer to the MET and DMET Curriculum sheet."

The complete notes for 25 are:
"A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Updating a slot must not create a timetable conflict or reduce capacity below its assigned-student count. Refer to the MET and DMET Curriculum sheet."

The curriculum says two contact hours equal one meeting and semester eight defaults
to bachelor projects for non-Advising students. No approved automatic contact-hour
mapping exists in Course; manual slot entry remains unchanged.

## Infrastructure audit and approval boundaries

Present: React/Vite, centrally registered routes in App.jsx, Tailwind/theme tokens,
Lucide, shadcn Button, native controls and strict backend Zod validation.
Absent: client/src/api/http.js, Axios dependency/configuration, auth Context,
Administrator role layout/guards, components/shared and components/layout,
shared loading/empty/error/status components, shared Input/Dialog,
React Hook Form and Sonner dependencies. Zod is a server dependency, not a declared
client dependency. No browser interaction testing framework is installed.

No shared replacement, authentication system, dependency installation, route prefix
change, shared theme change or schema migration is implemented here. Shared
client/auth/layout/guard ownership, React Hook Form/Zod/Sonner dependencies and
additional shared primitives require Yasmin's approved handoff. Forms retain native
constraints and server validation until that handoff; full frontend compliance
remains blocked at these boundaries.

Conflict: the generic instructions/Team Rules describe startMinute/endMinute;
current Final Schema, canonical CourseOffering model and feature contracts use
numeric day and HH:mm startTime/endTime. Preserve those canonical fields and
uppercase slot enums. Likewise, preserve the current theme rather than replace it
with the guide's described teal theme. Shared mappings/theme decisions belong to
Yasmin.

## Audit findings and corrections

22 previously kept the entire creation form in its page, showed raw JSON on
success, lacked a direct path into its saved offering and repeated group/slot
markup. The page now composes CreateCourseOfferingForm; reusable feature fields
serve creation and updates. Creation displays an authoritative result with counts
and a link that loads the stored offering and its term through GET.

23 previously used native action buttons and inconsistent borders, displayed day
numbers, had repeated detail-table markup, lacked home navigation and did not
cancel a pending request immediately when the term input changed. The list and
full details are separate meaningful feature components. Actions reuse shadcn
Button, native fields use theme tokens/focus styles, weekdays are readable, tables
have captions/header scope and a keyboard-focusable horizontal-scroll region.
Empty-term and out-of-range-page messages differ. Pagination remains server-side;
both published and unpublished offerings remain visible.

25 previously repeated group/slot markup and native buttons, used technical field
names, showed errors only in a summary, and permitted time inputs with second
precision despite an HH:mm API. Its editor now reuses feature fields and Button,
labels are readable, times use minute steps, field errors link through aria-invalid
and aria-describedby, and unpublishing has an explicit confirmation. IDs/counts
remain non-editable. Only changed allowlisted fields are sent. Slot addition/removal
controls exist only for unsaved creation inputs, not Requirement 25.

All three resource adapters are consolidated in client/src/api/courseOfferingsApi.js.
The five named functions are createOffering, listOfferings, getOffering,
updateOffering and updateSlot. The private transport retains temporary fetch because
the approved shared http.js does not exist; it is not a shared client replacement.
The three old *DemoApi.js files were removed after all 144 existing backend/API
integration tests passed against the consolidated resource boundary. Tests now
import the real resource module; no backend business rule changed.

Transport preserves same-origin paths, cookie credentials, in-memory existing
CSRF-token forwarding on mutations, AbortSignal, envelopes, structured failures,
page=1/pageSize=20 defaults and explicit termId. It does not issue tokens, trust
identity headers, notify a nonexistent auth Context or retry mutations. Unreadable
or incomplete response envelopes produce sanitized INVALID_RESPONSE errors.
Temporary CSRF input is masked and grouped under a session-integration disclosure.
Missing backend security still returns AUTH_INTEGRATION_REQUIRED; no live mutation
is enabled by frontend controls alone.

Reads use a feature request hook/coordinator. Starting a new read cancels the old
one; term edits, return navigation and unmount cancel obsolete reads. Controller
identity additionally suppresses late success/error/loading updates if a transport
ignores abort. Mutations have synchronous duplicate-submission guards and abort on
unmount. Controls disable during pending mutations. A protected 401 clears the
feature's records/token; 403 and network failures do not imply logout. Cross-feature
session-expiry notification remains the shared auth/client owner's responsibility.

Successful PATCH responses replace selected detail and its cached list entry using
the authoritative response, retaining unrelated list rows and pagination metadata.
Reload offering performs another GET and remounts the editor while loading. A safe
HTTP test verifies both offering and slot updates agree with subsequent independent
detail reads from the injected repository. Cancelling a mutation cannot roll back
a server write; there is no automatic replay.

All existing backend interfaces and Option 2 remain unchanged: ANY referencing
schedule, including DRAFT, READY_FOR_STUDENT_REVIEW and PROCESSED, plus a PUBLISHED
template reference blocks unpublishing with 409 OFFERING_IN_USE. No pending-policy
code, duplicate, deletion or scheduling behavior is introduced.

## Verification and remaining delivery work

Executed on Node 24.15.0:
- node --test server/test/courseOfferingCreate.test.js server/test/courseOfferingView.test.js server/test/courseOfferingUpdate.test.js client/test/courseOfferingsFrontend.test.js
  - 157 passed: Req22 48, Req23 31, Req25 66, frontend 12; zero failures/skips.
- npm run build --workspace client: passed.
- ESLint on every changed/new frontend JS/JSX file and the frontend test: passed.
- npm run lint --workspace client: fails only at the pre-existing, unchanged shared
  button.jsx export (react-refresh/only-export-components).
- No root/client/server check script exists.
- git diff --check: passed.

Frontend checks cover all resource calls, session/CSRF forwarding, 400/401/403/409/503
failures, no retries, network/cancellation/malformed envelopes, safe partial form
payloads, loading completion, obsolete-response suppression and actual static React
rendering of labels/errors/details/read-only counts/empty states/pending controls.
These are not browser interaction tests. Backend fixtures validate actual canonical
Mongoose models and exercise localhost HTTP without any MongoDB connection, startup
or shared database/index change. Reload evidence is from injected repositories,
not live MongoDB durability. Live authenticated browser/database verification and
merge remain team delivery dependencies; this is not integrated course-level Done.

No Git write operation is authorized for this pass. Leave everything unstaged for
Karen to review and stage/commit personally. Retain the AI conversation for course
AI chatlogs; do not include tokens or other secrets in exports.
