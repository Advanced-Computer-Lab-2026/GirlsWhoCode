# Requirements 83–88: implementation reference and manual testing

This records the user's authorized implementation decisions and the actual interface
on `feature/sprint3-req83-88`. It is not a fictional pre-existing contract or a claim
of Yasmin approval. No canonical model, stored enum, package or shared authentication
interface is changed. No commit, push, merge or shared Atlas write was performed.

## Policy boundary

Workbook Req59 defines standard allowances of 34 / 30 / 28 / 24 hours for semesters
3–4 / 5–6 / 7 / 8+. Existing `creditHourAllowance` is reused. Probation at GPA >=3.70
reduces the allowance by 25%, rounded up; Req83 forbids extra hours. A stored
`academicStanding: probation` also prevents granting extra hours.

Req83 defines the absolute 34-hour cap, a three-hour increase for non-graduating
students, the graduating-within-one-year exception, and EGP 1,000/hour repeated /
800/hour new pricing. Existing Bachelor Project code classifies any recorded attempt
as repeated and excludes completed courses; this feature uses that same classification.

Req113 Extra Notes establish Coordinator acceptance of a graduation plan as evidence
of completion within one year. The user requires the plan also to be applicable and
current. No document defines that applicability/currentness check, an expiration
period, or what to do with old acceptance evidence. No such rule is invented here.

* No accepted plan: report graduation status **unconfirmed**, do not grant the
  exception, and explain that the policy for students without accepted plans needs TA
  confirmation. Do not claim they are non-graduating.
* Accepted plan: report the evidence, without marking it outdated. If a request needs
  more than three total extra hours, block with `PLAN_APPLICABILITY_UNCONFIRMED`.
* Requests within the three-hour ceiling proceed if all other checks pass, under the
  user's conservative implementation instruction. This is not an academic classification.
* Confirmed exception approvals up to 34 remain a specific blocker until the team/TA
  defines how current applicability is established. Req113's acceptance workflow is
  outside this implementation.

The check is repeated on approval. Rejection remains available even when eligibility
has changed or the schedule is no longer editable.

## References actually available

Read the workbook's Req83–88 descriptions and Extra Notes plus related Req59, 60,
73, 79, 90–92, 95–96, 103–114. Read `docs/Final Schema.pdf` (extra-hours,
graduation and integrity rules), `docs/AI_RULES_PROMPT.md`, and the Req76 contract.
Read the Downloads `ACL_Team_Rules.pdf` v1.1 and
`ACL_Shared_Authentication_Client_Integration_Contract_FINAL_v1.3.docx`.
The repository `docs/ACL_Team_Rules.pdf` is empty. No `TEAM_RULES.md`,
`SCHEMA_HANDOFF.md`, `API_CONTRACT.md`, or prior Req83–88 contract was found.

Use the actual routes/services/models, shared session loader, Axios client, CSRF
middleware, theme and controls. Existing historical differences between the PDF and
models are not an instruction to rename shared fields. Advanced libraries mentioned
in the older team rules but absent from this checkout were not installed.

## API

All paths are relative to `/api/extra-hours-requests`. Authentication is the existing
database-backed session loader. Active Advisor membership is required. Mutations are
protected by the existing global session-bound CSRF/origin middleware in `index.js`.
No client-provided role, student identity or price is trusted.

| Method/path | Actors and behavior |
| --- | --- |
| `GET /context?studentId=<MongoID>&termId=<MongoID>` | Assigned Advisor; student identity, published eligible courses, rates, current load/reservations, eligibility and policy notes |
| `POST /` | Assigned Advisor; create request, 201 |
| `GET /` | Coordinator: all; Advisor: their submissions; Advising Student: only their own Coordinator-approved requests, including cancelled/withdrawn and refunded history |
| `GET /filter-options` | Coordinator; all requesting Advisors from requests, including former Advisors |
| `GET /:requestId` | Same resource scope as list; wrong student/requester gets 404 |
| `POST /:requestId/decision` | Coordinator; approve/reject pending submitted request with note |

Create body:

```json
{
  "studentId": "830088000000000000000014",
  "termId": "83008800000000000000000a",
  "requestedCourses": [
    {"courseId": "83008800000000000000006c", "requestedHours": 2},
    {"courseId": "83008800000000000000006d", "requestedHours": 1}
  ]
}
```

Decision body:

```json
{
  "decision": "approved",
  "responseNote": "Eligibility and itemized cost checked.",
  "expectedUpdatedAt": "<UTC ISO timestamp from GET details>"
}
```

List query: `studentNumber` (exact university number, not Mongo ID), `advisorId`
(requesting Advisor Mongo ID), `decision`, `settlementOption`, `settlementStatus`,
`page` (default 1), `pageSize` (default 20, max 100). Filters combine server-side.
Sort is submittedAt descending, then _id descending. Search/filter changes reset
pagination; the URL retains list criteria. Reset clears all filters.

Allowed API decisions: `pending`, `approved`, `rejected`. Settlement options:
`wallet`, `payment_gateway`, `next_university_installment`; the filter-only sentinel
`not_chosen` matches stored null and is never persisted. Settlement statuses:
`not_started`, `awaiting_payment_choice`, `payment_pending`, `paid`,
`deferred_to_next_installment`, `failed`, `cancelled`, `refunded`.

Single success: `{data: resource}`. List: `{data: [], meta: {page,pageSize,total,totalPages}}`.
Error: `{error:{code,message,details?}}` (validation includes field-level details).
400 invalid input, 401 absent/inactive session, 403 forbidden actor/relationship,
404 missing/invisible resource, 409 eligibility/state/stale-data conflict. Unexpected
errors use the existing shared handler. Body/query/params are strict allowlists.

Request resource fields: `id`, `studentId`, `studentNumber`, `studentName`, `termId`,
`termLabel`, `requestingAdvisor:{id,name}`, `requestedCourses`, `requestedHours`,
`totalAmountPiasters`, `approvedAmountPiasters`, `currency`, `eligibility`,
`requestStatus`, `coordinatorDecision`, `settlementOption`, `settlementStatus`,
`responseNote`, `respondedAt`, `submittedAt`, `updatedAt`, `history`.
Each course exposes `courseId`, `courseCode`, `name`, `creditHours`, `requestedHours`,
`courseCategory`, `pricePerHourPiasters`, `amountPiasters`. Eligibility exposes the
recorded eligible boolean and checks: allowance, probation, requested/reserved/projected
hours, cap, accepted-plan evidence and policy note. Snapshots are historical;
approval revalidates them. Times serialize as UTC and display in Africa/Cairo.

## Money and status mapping

Existing numeric DB fields remain **EGP**: `costPerHour`, `calculatedCost`,
`approvedTotalCost`. The API multiplies by 100 and returns integer piasters with
`currency: EGP`: `pricePerHourPiasters`, `amountPiasters`, `approvedAmountPiasters`.
`totalAmountPiasters` sums the itemization. Invalid or non-piaster stored amounts
fail rather than silently rounding arbitrary precision. Clients cannot submit prices.
Example: stored EGP 800 -> API 80000 piasters -> displayed EGP 800.

Stored request/decision/settlement/category enums remain uppercase. API responses
map them to lowercase; validated decision/filter inputs map back to existing stored
enums. Null remains null. No migrations or enum additions are required.

## Persistence, guards and limits

Create and approve reread the student, term, editable advising draft, published
offerings, curriculum/prerequisites, course history, active requests and accepted-plan
evidence. Requested hours must be positive, no greater than the course's credit hours,
and produce an exact minor-unit amount. Duplicate courses and overlaps with an active
same-term request are rejected. Pending and approved requests reserve their requested
hours; cancelled/refunded/withdrawn/rejected requests do not. The reservation total
cannot be used to bypass the three-hour ceiling or 34-hour cap. Projected course load
counts each existing/requested course once at its full course credit hours.

Transactions use a conditional per-student `updatedAt` write to serialize this
feature's competing requests/decisions. No academic, workflow, schedule-assignment,
capacity or wallet fields are changed by that lock. Failed transactions roll it back.
Pending-state plus expectedUpdatedAt guards allow one Coordinator decision only.
Approval checks the current category/rates against the reviewed itemization; a changed
price requires rejection and a new request. History is appended atomically.

Approval sets `APPROVED`, approved cost and `AWAITING_PAYMENT_CHOICE`. It never adds
courses, activates hours, debits a wallet or creates a deferred charge. Existing schedule
authorization continues to require `PAID` or `DEFERRED_TO_NEXT_INSTALLMENT` and
course-specific authorization. Req90–92 settlement is outside this scope.

Existing pending-work readers discover new pending requests from the canonical
collection. This feature does not redefine global student workflow summaries.
The per-student lock coordinates this feature's writers; it does not establish global
serialization with other features changing independent offerings/schedules/plans.
Real replica-set competing-write testing remains manual. No new indexes were added;
large-data query tuning would require a separately reviewed schema/index change.

## Automated verification

From the repository root:

```sh
node --test server/test/extraHours83to88.test.js
node --test server/test/*.test.js
node --test client/src/features/extra-hours/formSchemas.test.js client/src/features/advising-directory/*.test.js
npm run build --workspace=client
npm run lint --workspace=client
```

All server tests use in-memory database mocks. HTTP tests bind loopback only.
Recorded results: 550/550 server tests passed (including 16 new extra-hours tests);
16/16 client tests passed (including five new extra-hours tests). Production build,
lint of all changed client files, syntax checks and `git diff --check` passed. Full
client lint reported 10 errors and 10 warnings in untouched files. The optional
fixture script's remote-URI refusal was verified (expected exit 1, no connection).
Mock transaction tests verify service behavior/rollback and competing commands, not
MongoDB's real transaction engine. No browser/replica-set execution is claimed.
The root package has no `check` script. Full client lint currently reports unrelated
errors in untouched Sidebar, BachelorProjectAssignmentForm, AdvisingDirectoryPage,
GraduationPlanPage, MyAssignedAdvisorPage and ResetPassword files.

## Exact manual testing instructions — local isolated database only

1. Provide an existing local MongoDB replica set named `rs0` on port 27017 (or
   substitute its actual set name). Use **only** database `acl_req83_88_manual`.
   Do not run the app against shared Atlas. The fixture script refuses remote hosts,
   credentials, other database names and URIs not explicitly passed on the command line.
2. From the repo root, insert disposable test fixtures:

   ```sh
   node server/test/fixtures/extraHoursManualFixtures.js 'mongodb://127.0.0.1:27017/acl_req83_88_manual?replicaSet=rs0'
   ```

   This optional script has not been run against a database by the agent. It reads no
   .env, never deletes records, and inserts only missing fixture IDs. Reruns preserve
   your requests and manual edits. The data is for these six requirements, not a complete
   university seed: drafts deliberately have no slot reservations and must not be processed.
3. Start the backend in one terminal, overriding the database explicitly:

   ```sh
   MONGO_URI='mongodb://127.0.0.1:27017/acl_req83_88_manual?replicaSet=rs0' PORT=5000 CLIENT_ORIGINS='http://localhost:5173' npm run dev-server
   ```

   The existing server/.env must supply a SESSION_SECRET of at least 32 characters.
   The explicit MONGO_URI overrides dotenv's default. Stop any other server on port
   5000 before starting this isolated instance.
4. In another terminal run `npm run dev-client`, and open `http://localhost:5173`.
   All fixture accounts use disposable local password **`Req83-88-LocalOnly!`**:

   | Account | Email |
   | --- | --- |
   | Advisor A | `req83.advisor@guc.edu.eg` |
   | Advisor B | `req83.other-advisor@guc.edu.eg` |
   | Coordinator | `req83.coordinator@guc.edu.eg` |
   | Standard student | `req83.student@student.guc.edu.eg` |
   | Probation student | `req83.probation@student.guc.edu.eg` |
   | Accepted-plan student | `req83.plan@student.guc.edu.eg` |
   | Other advising student | `req83.other@student.guc.edu.eg` |

5. **Req83:** Log in as Advisor A. Directory -> student `83-00001` -> **Request extra
   hours**, or open `/advisor/students/830088000000000000000014/extra-hours/new`.
   Select `2026/2027 WINTER`. Confirm current load/standard allowance 24, graduation
   unconfirmed and TA note. Select `REQ83C8` (new, 2h) and `REQ83C9` (repeated, 1h).
   Request 2h and 1h respectively. Expect EGP 1,600 + 1,000 = **2,600**, 3 extra hours,
   projected load 27. Submit; verify pending decision, not-started settlement and reload.
6. **Req84:** In a separate browser profile log in as Coordinator. **Extra Hours** ->
   **View request**. Check student, requesting Advisor, term/date, itemization, total,
   eligibility snapshot, decision and settlement status/option. Reload and verify persistence.
7. **Req85:** Search exact student ID `83-00001`; expect its request. Search `no-such-id`;
   expect a helpful empty state. Reset filters; the request returns.
8. **Req86:** Combine Advisor A + pending + not chosen + not started. Expect the request.
   Change decision to approved; expect no matches. Reset. After approval in step 10,
   combine approved + awaiting payment choice + not chosen; expect the approved request.
9. **Req87 rejection:** Open the pending request. Submit a blank response note; expect
   validation. Choose Reject with a note; save. Reload and confirm rejected, note retained,
   no approved total and settlement still not started. The Advisor can submit a replacement
   request after rejection; repeat step 5 to create it.
10. **Req87 approval:** Open the replacement in two Coordinator tabs. Approve in one
    with a note. Expect EGP 2,600 approved total and awaiting payment choice. Try rejecting
    from the stale second tab; expect 409/reload guidance. Verify assignments, seats and
    wallet are unchanged (the schedule remains a 24-hour draft).
11. **Req88:** Log in as standard student -> **Extra Hours** -> approved request. Verify
    both courses, credit/requested hours, rates, subtotals, total, response and settlement
    explanation. Rejected and pending requests must not appear. Reload. Log in as the
    other student and paste the approved detail URL: expect not found/access denied.
12. **Eligibility blockers:** As Advisor A, open probation student `83-00002`
    (`...0015`); no submission should be allowed. On `83-00003` (`...0016`), select
    `REQ83C10` and request 4h. The accepted-plan evidence must be reported but submission
    must fail with current applicability unresolved, without calling the plan outdated.
    On `83-00004` (`...0017`), Advisor A must be denied; Advisor B can use it to test a
    4h request without a plan, which must fail with the TA-confirmation explanation.
13. **Competing requests on actual Mongo:** Before creating any request for `83-00004`,
    log in as Advisor B in two tabs. Prepare the same 2h new-course request in both,
    then submit together. Exactly one request may persist; the other must conflict.
    Also confirm unauthorized roles/anonymous requests and missing CSRF are denied
    using the existing authenticated client or developer tools. Do not disable middleware.
14. **Absolute cap:** On the isolated database only, change an unused fixture student's
    semester to 3 (standard allowance 34), reload their request page and try requesting
    any positive extra hours. Expect the absolute 34-hour maximum error. Restore that
    local fixture field afterward if needed. No shared records should be edited.

No application process or real database was started by the agent. Browser layout,
authenticated session behavior and real transaction races still require these manual
checks. Retain the conversation for the course AI chatlogs, excluding private secrets.

## Changed files

Backend: `server/src/services/extraHoursPolicy.js`, `extraHoursService.js`;
`server/src/validation/extraHoursSchemas.js`;
`server/src/controllers/extraHoursController.js`;
`server/src/routes/extraHoursRoutes.js`; route registration in `server/src/index.js`.

Frontend: `client/src/api/extraHours.js`; `client/src/pages/ExtraHoursPages.jsx`;
`client/src/features/extra-hours/{ExtraHoursCreate,ExtraHoursList,ExtraHoursDetails,ExtraHoursItems}.jsx`;
`client/src/features/extra-hours/{useExtraHoursResource,presentation,formSchemas}.js`;
route registration in `client/src/App.jsx`, navigation in
`client/src/components/layout/navigation.js`, creation link in
`client/src/features/advising-directory/AdvisingStudentSummary.jsx`.

Verification: `server/test/extraHours83to88.test.js`,
`client/src/features/extra-hours/formSchemas.test.js`, optional local fixture script
`server/test/fixtures/extraHoursManualFixtures.js`, and this reference document.

## Requirement 88 approved-history visibility correction

The requirement says “view a Coordinator-approved extra-hours request” and does not
limit viewing to active requests. Student list and detail authorization therefore
require the session-linked student ID and APPROVED decision, without requiring
SUBMITTED request status. Pending/rejected requests and other students' records
remain inaccessible. Cancelled/withdrawn requests and cancelled/refunded settlements
are visible as history, with their actual statuses. This read scope does not change
settlement processing, active reservations or schedule authorization.
