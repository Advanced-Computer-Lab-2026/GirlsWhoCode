# Requirement 90: extra-hours payment choice

Implemented independently of Requirements 83–89 and 91–94. No approval workflow,
wallet, checkout, installment charge, activation, or notification is implemented here.

## API and page

- `GET /api/extra-hours-payments/:requestId/choice`
- `POST /api/extra-hours-payments/:requestId/choice` with exactly
  `{ "choice": "PAY_NOW" }` or `{ "choice": "PAY_LATER" }`
- `/student/extra-hours/:requestId/payment-choice` is a separate, Advising
  Student-only page. Requirement 88 can link to it later; its page was not changed.

Both endpoints reload the active account and student profile through
`requireFeatureUser`, restrict access to Advising Students, and scope queries to
the authenticated student. Missing and other students' requests return 404.
POST uses the existing CSRF and strict request-validation middleware. IDs,
approval, cost, settlement status and payment method cannot be supplied in the body.

Only `SUBMITTED` requests with `coordinatorDecision: APPROVED`, a finite positive
`approvedTotalCost`, and `AWAITING_PAYMENT_CHOICE` can be confirmed. Viewing never
initializes or changes a request. Invalid approval, price and settlement states
return 409; malformed input returns 400.

## Compatibility and persistence

The existing `ExtraHoursRequest` schema and all available source usages were
inspected before editing. There is no Requirement 87 implementation or matching
branch among the available local/remote-tracking references. Unpublished teammate
work cannot be verified from this checkout. The schema change adds only nullable
`paymentChoice` and `paymentChoiceConfirmedAt` fields; existing documents and
submission defaults remain compatible. No teammate workflow was edited.

Payment timing is separate from `settlementOption`, whose existing enum describes
payment methods. Confirmation does not set a method, including for Pay Later.

No settlement enum was added. `PAYMENT_PENDING` already exists, has no production
writer/processor in the available source, and is explicitly rejected by the
existing extra-hours authorization policy and its tests. Both confirmed choices
use it to mean that a timing choice is recorded but financial settlement remains
pending. `AWAITING_PAYMENT_CHOICE` remains unchanged until POST confirms a choice.
`PAID` and `DEFERRED_TO_NEXT_INSTALLMENT` are never written here. Future settlement
work should read `paymentChoice` rather than infer a method from timing.

One MongoDB `findOneAndUpdate` atomically checks the request owner, active request
status, Coordinator approval, the cost read from the server, initial settlement
status, and both unset choice fields. It sets choice, timestamp and
`PAYMENT_PENDING`, and appends `PAYMENT_CHOICE_CONFIRMED` to the existing history.
The normal Mongoose `updatedAt` timestamp also changes. No other record changes.

Same-choice retries return the original choice and timestamp without another
history event while settlement is pending. Opposite choices return 409. Lost
conditional updates reread with ownership and eligibility checks before returning
the winning same choice or a conflict. Already settled or subsequently withdrawn
requests reject even same-choice retries.

## Integration still needed

Requirement 87 must supply genuine Coordinator-approved requests with a positive
approved cost and `AWAITING_PAYMENT_CHOICE` status. This implementation does not
set approvals, backfill pending requests, or seed production data. Tests use
approved-request fixtures only. Requirement 88 can later provide the page link.
Subsequent payment and deferral processing belongs to later requirements.

## Verification commands

```powershell
node --test --test-isolation=none server/test/extraHoursPaymentChoice.test.js
node --test --test-isolation=none client/test/extraHoursPaymentChoice.test.js
node --test server/test/advisingExtraHoursAuthorizationPolicy.test.js server/test/requirement71Complete.test.js
npm run lint --workspace=client
npm run build --workspace=client
git diff --check
```

Backend tests cover both choices, auth and roles, ownership, eligibility and price,
strict body validation, CSRF, duplicate/conflicting/concurrent confirmations,
concurrent approval/ownership/cost/settlement changes and guarded non-payment writes.
A real Mongoose query test verifies casting and the generated MongoDB filter and
update at the mocked collection boundary. Concurrency uses an atomic in-memory
fixture, not a live MongoDB integration test. Frontend tests execute the component
with controlled hooks/API responses and render its real JSX; no browser E2E test
or real payment provider is used.

Verified on 7 November 2026: 39 Requirement 90 backend tests, 13 frontend tests,
and 29 existing extra-hours authorization/course-selection regression tests pass.
The production frontend build, changed frontend files' lint, backend syntax checks
and `git diff --check` pass. Full frontend lint fails on 10 errors and 10 warnings
in unchanged files (`Sidebar`, `BachelorProjectAssignmentForm`,
`AdvisingDirectoryPage`, `GraduationPlanPage`, `MyAssignedAdvisorPage`, and
`ResetPassword`). Vite tests/build required subprocess permissions after the
initial sandbox attempts failed with `spawn EPERM`; reruns passed. There is no
configured backend lint/build script. No `.env` was edited and tests did not
connect to a production database.
The existing two Requirement 117 report files were preserved.
