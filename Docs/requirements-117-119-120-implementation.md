# Requirements 117, 119 and 120: implementation and verification

## Outcome

All work is uncommitted on `feature/sprint2-req117-119-120`, based directly on `origin/main` commit `fddf6bab3bc9762be92ec2b6974f74ffb56fc35b`. Local `main` was not advanced. Extra Hours commit `b2c0946` remains an ancestor. Nothing was staged, committed, pushed or merged.

| Requirement | Status | Delivered | Explicitly unsupported |
| --- | --- | --- | --- |
| 117 | Partially complete overall; existing event producers integrated | Student notifications for standard schedule processing, eligible open group swaps, completed swaps, slot-change decisions, extra-hours decisions, wallet/verified gateway payments, posted deferred charges, refunds/deferred-charge cancellations, graduation-plan decisions and exit-exam decisions | Advising ready-for-review, processing and reopening depend on absent Requirements 80–82. Refunds require an already-cancelled eligible request; its upstream cancellation producer is absent. |
| 119 | Complete for the existing assignment and slot-change workflows | Initial Advisor assignment/reassignment, assigned student's slot-change submission, and pending-request withdrawal | A fresh end-to-end slot-change submission still requires an upstream Ready for Student Review schedule; implementing Requirement 80 was expressly excluded. |
| 120 | Partially complete overall; existing actionable request producers integrated | Coordinator notifications for submitted graduation plans, exit-exam requests, mandatory-course removal requests, general extra-hours requests, and the transactional Bachelor Project extra-hours creation helper | No pending actionable financial-reversal request exists. Bachelor Project's additional-course HTTP path has pre-existing pricing/identity wiring defects described below. |

These statuses describe implementation coverage. Actual MongoDB transaction/index/concurrency verification and browser viewport checks remain unverified.

## Historical financial recipient regression fix

The final audit found that a valid refund was blocked when its original student owner was now classified NORMAL. This is resolved in `workflowNotificationService.js`. Only the four established financial event types (verified payment, posted deferral, refund and deferred-charge cancellation) accept either NORMAL or ADVISING owners. Slot-change, extra-hours, graduation-plan and exit-exam advising decisions retain their ADVISING restriction; Advisor notifications also remain Advising-only.

Financial notification recipients must resolve from the existing Student record to a syntactically valid User ObjectId and an existing User with role STUDENT, all on the business transaction's session. A missing/malformed owner or staff account is rejected without redirecting delivery. An inactive existing student account still owns historical financial records; notification storage does not grant sign-in or read access. No recipient can be supplied by a client.

No refund, payment, deferral, amount, eligibility, financial-record or settlement service code was changed for this correction. Insert-only event deduplication and transactional error propagation remain intact. New database-free tests execute the real reversal service for both classifications, validate recipient failures, preserve request ownership/actor/cancellation guards, reject duplicate reversals, preserve read state on delivery replay, and restore mock transaction snapshots after notification/commit failures. Existing adapter and gateway tests now also cover financial events for NORMAL owners.

The exact `fddf6ba` reversal service is loaded in memory for four parity tests: refund and deferred-charge cancellation for NORMAL and ADVISING owners. All four now match the base financial outcomes, amount, wallet balance, settlement state, reversal contents and history; the fixed branch additionally creates one owner notification. The pre-existing random refund reference is intentionally excluded from comparison between distinct operations.

This correction changes exactly four files relative to the prior uncommitted state: `server/src/services/workflowNotificationService.js`, `server/test/workflowNotificationFlows.test.js`, new `server/test/historicalFinancialNotifications.test.js`, and this report. All earlier uncommitted files remain preserved.

## Specification confirmation and scope

Original source: `/Users/karenossama/Downloads/Advanced Computer lab/uni scheduling system.xlsx`, first sheet, Excel rows 118, 120 and 121. Statements match `server/evaluation/sources.json`. [The original gap analysis](requirements-117-119-120-gap-analysis.md) records the exact statements, comments, roles, relationships and branch history.

All three explicitly depend on Requirement 5's existing in-app list/mark-read functionality. Requirement 117 additionally requires relevance to the student's type and own requests. Requirements 119 and 120 have no additional acceptance-criteria comments. No email, polling interval, unread badge, new notification screen or additional approval workflow is specified by these rows.

The user's decisions authorize current workflow integrations, exclude implementing Requirements 80–82, and require documenting the missing actionable reversal request rather than inventing one. No additional workbook acceptance criterion contradicts those decisions. Unsupported events are not represented as complete.

## Requirement 117

### Existing work and gaps

Main already contained authenticated, paginated notification list/read endpoints, recipient ownership filters, the Notification model, and a responsive NotificationsPage accessible through existing navigation. It did not produce the requested business-event notifications.

Gina's unmerged `feature/req-117-clean-start-20261016` branch (`dbd2fd4`, earlier `57b12ba`) contained partial standard schedule and swap delivery, deduplication/index readiness and tests. Those changes were selectively adapted, retaining current main's service logic rather than replacing files with old versions.

### Implemented behavior

- Standard schedule assignment/reassignment creates `SCHEDULE_PROCESSED` for that Normal Student's User identity in the assignment transaction. Event identity includes schedule ID and version, distinguishing legitimate reassignment from replay.
- Swap submission creates `GROUP_SWAP_OPEN` only for eligible Normal Students in desired destination groups. It reuses the existing eligible-swap service checks, including processed schedules and matching registered courses. The message does not disclose requester identity. Completing a swap notifies both participants, after conditional schedule/request updates, in the same transaction.
- Slot-change approval/rejection creates one `SLOT_CHANGE_DECIDED` notification for the owning Advising Student after guarded writes; other students and staff do not receive it.
- Extra-hours decisions create `EXTRA_HOURS_DECIDED` for the owning Advising Student, including rejection, after the conditional decision succeeds. Read visibility of the underlying extra-hours record remains unchanged.
- Wallet payment notifications follow ledger and trusted evidence persistence. Gateway notifications follow verified successful settlement and evidence persistence. Checkout creation, failed/pending/cancelled/expired/unknown provider results and payment choice do not claim successful payment. Repeated success callbacks emit no additional notification.
- Deferral notifications follow authoritative installment posting and ledger creation. Refund/deferred-charge cancellation notifications follow the completed reversal, in its transaction. They do not create a new reversal request or change refund policy.
- Graduation-plan and exit-exam decision notifications contain only a generic outcome and an entity reference. Private draft contents, staff response notes and financial details are not copied into notification text.
- Repeated decisions are rejected using pending/submitted state conditions. Graduation decisions also use the plan version and history-based event identity; a later legitimate rejection/correction/resubmission decision remains distinct.

### Remaining limitations

No synthetic events or placeholder endpoints were added for absent Requirements 80–82. Their future authoritative transitions must deliver notifications in their own transactions. Existing refund execution requires an eligible cancelled ExtraHoursRequest; no new cancellation producer was added.

Existing payment/deferral execution gates and billing/provider configuration were preserved. Notification integration does not enable payment execution in an otherwise disabled deployment. No real gateway or billing environment was exercised.

## Requirement 119

### Existing work and gaps

Gina's unmerged `feature/req-119-advisor-notifications` branch (`f463377`, implementation `951fb17`) contained assignment/reassignment delivery with transaction-stable event identity and tests. Current main had slot-change submission/withdrawal, which did not exist when her report was written, but lacked their notifications and her assignment integration.

### Implemented behavior

- Reused Gina's assignment notification integration: the newly assigned active Advisor receives `ADVISING_STUDENT_ASSIGNED`; the previous Advisor and student do not.
- Submission creates `SLOT_CHANGE_SUBMITTED` for the student's current active assigned Advisor using the existing submission transaction.
- Withdrawal conditionally updates the student's own PENDING request and creates `SLOT_CHANGE_WITHDRAWN` within a new encompassing transaction. Already approved, rejected or withdrawn requests cannot produce another withdrawal event.
- Recipient lookup comes from Student.assignedAdvisorId, constrained to an active Advisor with active membership. An unassigned student or inactive Advisor does not redirect delivery to another account.
- No new frontend screen was required: the existing notification page renders all three event types and calls real list/read endpoints.

## Requirement 120

### Existing work and gaps

Gina's unmerged `feature/req-120-coordinator-notifications` branch (`0616279`) supplied transactional graduation-plan submission delivery and tests. Its report documents the team's existing exactly-one-active-Coordinator routing policy. Other submission paths on main had no event delivery.

### Implemented behavior

- Adapted Gina's transactional final graduation submission implementation to current graduation planning, preserving current course/prerequisite/exit-exam validation and private draft behavior. Private saves do not notify. Final creation and existing-draft submission create `GRADUATION_PLAN_SUBMITTED`; later legitimate resubmission has a distinct event identity.
- Exit-exam creation creates `EXIT_EXAM_SUBMITTED` transactionally. A per-student version write serializes competing submissions so a retried transaction rechecks active requests.
- Mandatory-course removal creates `MANDATORY_COURSE_REMOVAL_SUBMITTED` atomically with the request, retaining existing eligibility, assigned-Advisor and duplicate-pending rules.
- General extra-hours submission creates `EXTRA_HOURS_SUBMITTED` in its existing transaction. The Bachelor Project creation helper sends the same category only if it actually creates an extra-hours request in the assignment transaction.
- Coordinator resolution dynamically selects exactly one ACTIVE Coordinator, as in Gina's implementation. No hardcoded account, email or recipient supplied by a client is used. No active Coordinator returns `COORDINATOR_UNAVAILABLE`; ambiguity returns `COORDINATOR_AMBIGUOUS`. Both abort actionable submission instead of silently losing its event.

### Unresolved dependencies

Requirement 102 implements an immediate Coordinator/Administrator reversal, with no pending request needing Coordinator action. Reversal-request metadata is written on a completed reversal. No new pending request/approval route, student refund action or financial transition was invented; this part of Requirement 120 remains blocked.

The existing Bachelor Project additional-course HTTP path still passes `req.user._id` despite feature middleware exposing `req.user.id`, and does not supply `getCostPerHour`. Its pricing preparation fails without that provider. This task attaches the notification to its transactional request helper but does not present that HTTP path as repaired or verified. The independently implemented general extra-hours submission path is integrated. Repairing the Bachelor path also needs review of its request/approval policy compatibility; it is not a notification-only change.

## Shared delivery, permissions and frontend

- One insert-only shared delivery helper uses `$setOnInsert` so replay preserves existing message/read state/timestamp.
- An additive partial unique index covers `(recipientUserId, channel, dedupeKey)` for string keys. Startup awaits Notification initialization and explicit index creation before listening, including deployments with autoIndex disabled. No index synchronization/drop, duplicate deletion or database migration was executed.
- Event delivery uses the business mutation's MongoDB session. A notification/recipient/index/commit failure is not swallowed. Rollback tests use in-memory transaction snapshots and do not prove MongoDB atomicity.
- Existing authentication, role gates, ownership/deadline checks and CSRF infrastructure are retained. Real HTTP notification tests verify all supported User roles, inactive/anonymous denial, foreign-recipient isolation, idempotent read timestamps, strict query/body validation and malformed IDs.
- The existing NotificationsPage retains the application's shared slate-blue/orange/warm-neutral theme tokens and desktop/mobile layout. It now handles invalid timestamps, loading on page/retry changes, stale/aborted responses, account changes, long-message wrapping and overlapping mark-read actions. A stale response from a previous account cannot mark a new account's visible notification read.
- UI tests execute the actual component with a controlled hook runtime and the actual Axios API module with an in-memory transport, including CSRF-token fetching. They test all 18 emitted event types, load/retry/empty/error/read/pagination states, cancellation, escaping, account switching and URL encoding. They are not browser end-to-end or visual viewport tests.

## Verification

| Check | Result |
| --- | --- |
| Full database-free backend regression | **1,376 passed, 0 failed**, 18 suites; private DB and live integration files explicitly excluded |
| Focused refund/deferred-charge/notification regressions after recipient correction | **297 passed, 0 failed** |
| Frontend notification component/API suite | **27 passed, 0 failed** |
| Full frontend regression | **272 passed, 5 failed** out of 277 |
| Full frontend lint | **21 errors, 12 warnings**, all reproduced on base `fddf6ba` |
| Changed notification page/test lint | **Passed**, no errors or warnings |
| Production frontend build | **Passed** |
| Changed/new server JavaScript syntax checks | **Passed** |
| Tracked and new-file whitespace checks | **Passed** |

The five frontend failures are in `client/test/studentProfileReturnNavigation.test.js`: profile return/deep link, list without a profile parameter, profile request cancellation, failed deep link, and Coordinator Students navigation. Each fails because its controlled React hook runtime does not provide `useRef` used by StudentManagementPage. The same five failures were independently reproduced against an isolated source archive of `fddf6ba` using the same installed dependencies. No unrelated page/test fixes were mixed into this task.

An isolated source archive also reproduced the same 21 lint errors and 12 warnings on `fddf6ba`. They occur in unrelated existing UI, directory, Bachelor Project, graduation-plan, exit-exam, password-reset and student-management files. Changed notification files pass targeted lint.

Commands used include `node --test` over discovered `server/src` and `server/test` `*.test.js` files excluding every `private` directory and every `.integration.` file; `node --test client/test/*.test.js client/src/features/advising-directory/*.test.js`; `npm run lint --workspace=client`; `npm run build --workspace=client`; targeted ESLint; `node --check`; and `git diff --check`. No package installation or lockfile change was needed. The correction was verified with MongoDB connections blocked by a temporary preload guard outside the repository, in addition to excluding private/live integration tests. Correction outputs are `/tmp/gwc-historical-backend.log`, `/tmp/gwc-historical-focused.log`, `/tmp/gwc-historical-frontend.log` and `/tmp/gwc-historical-build.log`. Earlier raw outputs are in `/tmp/gwc-server-regression-final.log`, `/tmp/gwc-client-regression-final.log`, `/tmp/gwc-notification-client.log`, `/tmp/gwc-client-lint-final.log`, `/tmp/gwc-client-build-final.log`, `/tmp/gwc-notification-final-review.log`, `/tmp/gwc-baseline-profile.log` and `/tmp/gwc-baseline-lint.log`.

### Database-test selection incident

The first broad discovery command incorrectly included `server/test/private/courseOfferingsPersistence.test.js`, whose filename does not include `.integration.`. It connected to the fixed private localhost database `karen_course_offerings_test` at port 27018. It failed while validating the first course fixture (`curriculumPlacements.0.faculty` missing), before that fixture insertion. Its registered teardown ran the harness's owned-fixture cleanup and closed the connection. That cleanup issues deletes for registered synthetic course-offering fixtures; the test output does not establish whether any pre-existing registered fixtures were present and removed. Its manifest/cache path is `server/.cache/karen-course-offerings-test/`.

This was an execution mistake: the suite should have been excluded without database approval. It never targets Atlas or financial collections, and no shared Atlas or real financial records were touched. No attempt was made to restore, reseed or run additional database tests. The corrected final backend run excludes the entire private directory. The earlier failing run is not represented as the final regression result.

### Unverified integration

No approved isolated replica set was provisioned. Actual MongoDB transaction rollback, write-conflict retries, concurrent upserts, installed-index compatibility, account routing under concurrent reassignment and full browser workflows remain unverified. New transactions require a replica set or sharded MongoDB deployment. Existing duplicate notification keys, index conflicts or index permissions can prevent startup; no data cleanup was attempted. These require an approved disposable database before further fixture/index testing.

## Files created or modified

Shared backend: `server/src/index.js`, `server/src/models/Notification.js`, `server/src/services/studentFeatureService.js`, new `workflowNotificationService.js`, and new `coordinatorNotificationService.js`.

Requirement 117 integrations: `server/src/services/studentScheduleService.js`, `swapRequestService.js`, `staffSlotChangeDecisionService.js`, `extraHoursService.js`, `extraHoursWalletPaymentService.js`, `extraHoursHostedPaymentService.js`, `extraHoursDeferralService.js`, `extraHoursFinancialReversalService.js`, `graduationPlanService.js`, and `exitExamService.js`.

Requirement 119 integrations: `server/src/services/advisingStudentService.js` and `slotChangeRequestService.js`.

Requirement 120 integrations: `server/src/services/graduationPlanService.js`, `exitExamService.js`, `mandatoryCourseRemovalSubmissionService.js`, `extraHoursService.js`, and `bachelorProjectExtraHoursService.js`.

Frontend: modified `client/src/pages/NotificationsPage.jsx`; new `client/test/notifications.test.js`.

New backend tests: `server/test/historicalFinancialNotifications.test.js`; `server/src/services/advisorNotifications.test.js`, `coordinatorNotifications.test.js`, `swapRequestNotifications.test.js`; `server/test/notificationStartup.test.js`, `notificationAuthorization.test.js`, and `workflowNotificationFlows.test.js`.

Updated backend regression fixtures/coverage: `server/src/services/studentFeatureNotifications.test.js`, `slotChangeRequestService.test.js`, `swapRequestWithdrawal.test.js`; `server/test/extraHours83to88.test.js`, `extraHoursWalletPayment.test.js`, `extraHoursDeferralService.test.js`, and `staffSlotChangeDecision.test.js`.

Documentation: this report and `docs/requirements-117-119-120-gap-analysis.md`.

No `.env`, dependency manifest, lockfile or existing Gina branch was modified. The feature branch remains at `fddf6ba` with all implementation, tests and reports unstaged/uncommitted for review.
