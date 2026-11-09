# Extra Hours student navigation - Requirements 90 and 92

## Cause and scope

The ADVISING_STUDENT sidebar had no Extra Hours item. This checkout only exposed /student/extra-hours/:requestId/payment-choice and /student/extra-hours/:requestId/deferred-payment, with no student request index/discovery page. The IDE-referenced client/src/features/extra-hours/ExtraHoursDetails.jsx is not present on this branch. Existing model/staff workflow and payment services were reused; no replacement approval/request creation workflow was fabricated.

The normal sidebar now links to /student/extra-hours. It remains Advising Student-only, matching the existing route guard and navigation styling. Payment and nested review URLs keep the sidebar item active through the existing prefix behavior. Staff/student role controls elsewhere are unchanged.

## Read-only backend

GET /api/student-extra-hours?page=1 uses the shared active-account/session authentication and requires an explicit ADVISING student profile. Student identity comes only from req.user.studentId; supplied studentId/query ownership overrides are rejected. Both the list and count queries filter that owner. Page size is 20, with stable newest-first ordering, validated page values and strict empty body/params. There are no mutation commands. The middleware's no-store response policy is retained.

Only display fields are returned: request ID, term, course labels/requested hours, submitted date, actual request/Coordinator/settlement/payment-choice state and actual approved amount. Internal eligibility snapshots, other students, staff notes, user IDs and status-history payloads are not exposed. Term/course labels use the existing referenced models. Missing labels/amounts are marked unavailable, not invented.

Request rows reuse the Requirement 90 eligibility guard, exported without changing its payment-choice rules. Eligible unconfirmed rows link to Choose Pay Now / Pay Later. Already-confirmed eligible rows link to the saved timing view. Confirmed approved Pay Later rows also link to installment review, including recorded deferrals that need read-back verification. Pending/rejected/withdrawn/cancelled/paid/failed/refunded or inconsistent timing states get accurate explanations instead of an active fresh-choice link. An approved record still in NOT_STARTED is not silently promoted to AWAITING_PAYMENT_CHOICE. Final eligibility/ownership is always revalidated by the destination APIs.

The list never creates approvals, requests, payment choices, installments, ledger records or financial submission flags. It neither enables immediate payment nor claims a paid receipt. A recorded deferred status is described as recorded; billing verification remains the existing review service's responsibility.

## Browser use and account eligibility

Refresh the normal frontend after the change; restart the normal backend if it is not already watching source changes. As your existing Advising Student account, click Extra Hours in the sidebar, or visit /student/extra-hours. For an eligible row choose Choose Pay Now / Pay Later. For an already selected Pay Later row choose Review Pay Later installment. Empty, pending, rejected or ineligible states explain why no selection is available. Refresh/pagination reload server records, with loading/errors and cancellation of obsolete reads.

The actual existing logged-in account was NOT inspected: the task prohibits shared Atlas access, no authorized local identity/session was supplied for that account, and personal browser cookies/profiles were not accessed. Its eligibility is therefore unknown. The authenticated page will display its actual owned records through the normal application; no record or approval is created to force eligibility.

Requirement 92's shared-environment confirmation remains disabled. The existing local activation flag only permits the validated isolated local fictional database, with explicit provisioning, unique indexes and transaction checks. Navigation and saved payment choice do not bypass those checks or activate hours. Shared financial activation needs its own reviewed authorization/deployment configuration; no shared installments or financial records were written.

## Verification

- Backend unit/HTTP tests cover status/action presentation, owner-scoped pagination/count, rejected owner injection, anonymous/normal-student/staff denial and mutation rejection. Existing Requirement 90 tests retain original payment-choice behavior.
- Frontend tests cover Advising Student-only navigation, actual list rendering/links/empty state/amount precision and the actual role-guarded route, including denial to anonymous users, Normal Students and Advisors.
- Real isolated MongoDB/normal-app tests verify list ownership against a second student, reject studentId injection, and confirm a student cannot use staff-only advising-credit-hours APIs.
- The installed-browser test now follows the NORMAL sidebar Extra Hours link, finds its actual owned eligible request, follows the existing choice link, selects Pay Later, confirms deferral, refreshes persisted data and rejects a duplicate. The earlier selector quoting error was corrected in the test harness before the successful run.
- The user's port 5000 listener was detected and left untouched. The real normal-app test now selects its own temporary API port and isolated browser proxy/cache/profile. It never sends fixture credentials to an unknown app or reads shared database configuration.

Results: full backend 691 passed, three opt-in database suites skipped in that run and executed separately; real MongoDB/demo/normal-app suites 26 passed, zero skipped. Full frontend: 155 passed, zero failures. Normal production build, targeted client/Node lint, syntax and whitespace checks passed. Test data is synthetic, owned and disposable; no shared Atlas was accessed. Both Requirement 117 reports and all prior uncommitted Requirement 92 work are preserved. No commit/push/merge/PR is part of this change.

## Files touched by this navigation task

- client/src/components/layout/navigation.js
- client/src/App.jsx
- client/src/api/studentExtraHours.js
- client/src/pages/StudentExtraHoursPage.jsx
- client/test/studentExtraHours.test.js
- client/test/extraHoursDeferredPaymentIntegration.test.js
- server/src/routes/studentExtraHoursRoutes.js
- server/src/services/studentExtraHoursService.js
- server/src/services/extraHoursPaymentChoiceService.js
- server/src/index.js
- server/test/studentExtraHours.test.js
- server/test/helpers/req92DemoBrowser.mjs
- server/test/req92NormalAppReplicaSet.integration.test.js
- Docs/contracts/extra-hours-student-navigation.md
