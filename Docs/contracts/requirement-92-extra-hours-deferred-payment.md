# Requirement 92 — deferred extra-hours payment

Status: connected read-only eligibility and review UI. Actual installment posting and successful deferral are blocked by missing project billing infrastructure. This is not a completed end-to-end financial workflow.

## Branch and dependencies

Requirement 91 checkpoint 7199328 was verified as an ancestor of origin/feature/req-91-extra-hours-immediate-payment after fetching. Work switched to the existing synchronized feature/req-92-extra-hours-deferred-payment branch. No Requirement 91 merge, commit, push or PR operation was performed. The two untracked Requirement 117 reports were preserved.

Requirement 90's choice model, atomic confirmation service, protected API and frontend page already exist on this branch. Its core service/routes match the current Requirement 90 branch, so no cherry-pick or merge was needed. Only a confirmed PAY_LATER/PAYMENT_PENDING link was added to its page. The newer 83–88 approval/details integration is present on the Requirement 90 branch but not this older Requirement 92 branch; it was not copied wholesale because it is unrelated approval work. Production integration must provide real Coordinator-approved requests from that upstream workflow; this implementation never seeds approvals or backfills choices.

The repository requirement data (server/evaluation/sources.json, requirement 92) requires confirmation to create an outstanding deferred charge linked to the next installment, then immediately authorize the approved extra hours/courses, with no wallet or gateway charge. Requirement 92 records dependency 89. Choosing PAY_LATER under Requirement 90 does not itself post or settle anything.

## What exists and what is missing

- ExtraHoursRequest stores server-approved EGP cost, course/hour itemization, confirmed payment timing, settlement method and status.
- ExtraHoursFinancialRecord supports DEFERRED_CHARGE/SUCCEEDED, NEXT_UNIVERSITY_INSTALLMENT, amount, deferredChargeReference, installmentReference and installmentDueDate. These are ledger fields; they neither identify a real upcoming installment nor post a billing line.
- Existing course-selection/draft-validation authorization consumes DEFERRED_TO_NEXT_INSTALLMENT for an active Coordinator-approved request, matching course/hour limits and prior consumption. No automatic slot assignment is required or added.
- There is no installment, invoice, tuition or billing model; no upcoming-installment lookup; no authoritative student/term/due-date selection rules; and no charge-posting API/service. Full source searches and available Git history for billing/installment files and commits found no such mechanism. No teammate ownership of a missing billing producer was established, so no owner is assumed.
- Local mongod, mongosh, Docker and podman executables and mongodb-memory-server packages are unavailable. No shared/Atlas database was substituted.

## Implemented read contract

GET /api/extra-hours-payments/:requestId/deferral-eligibility is now mounted. It reloads active session identity, requires an explicit ADVISING student profile, scopes request/financial reads by ownership, validates strict IDs and empty query/body, and returns no-store responses. Other students' requests and absent requests share generic 404 responses. The router has no POST/PUT/PATCH/DELETE confirmation command.

Eligibility requires SUBMITTED, Coordinator APPROVED, confirmed PAY_LATER with a valid Date, a finite positive exact-piaster approved cost, PAYMENT_PENDING and unset settlementOption. Pending/successful PAYMENT_ATTEMPT or DEFERRED_CHARGE records block fresh deferral. Failed/cancelled ledger records alone are not successful posting evidence. Valid requests remain BLOCKED, with readyForConfirmation false, because the next-installment lookup and posting transaction are absent. Request flags, synthetic installment references and academic-term dates cannot satisfy those dependencies.

Stored approvedTotalCost and financial-record amount follow the existing EGP convention (also used by walletService and Requirement 90). The read API retains approvedAmount in EGP and additionally returns approvedAmountPiasters as a safe integer. For example, EGP 600.25 is 60025 piasters. Invalid sub-piaster amounts, non-finite values and unsafe precision are rejected by eligibility rather than silently rounded. Currency is fixed to EGP, not taken from client input. Raw settlementStatus and paymentChoice are allowlisted for read-only state display. Installment reference/due date remain null; none is fabricated.

## Frontend

The Advising Student-only route /student/extra-hours/:requestId/deferred-payment is linked after confirmed PAY_LATER. It loads current server eligibility with an abort signal, displays approved cost, timing, outstanding amount explanation and missing installment details. The review acknowledgement is local and never creates a financial record. Confirmation remains disabled even if an unsupported response claims readiness. Refresh hides stale values, resets review acknowledgement and rereads; errors are visible with retry. Obsolete/unmounted reads cannot populate another request.

Recorded deferred, paid, failed, cancelled and reversed states prevent offering another deferral. A recorded deferred status is explicitly labelled unverified at the installment layer; this page does not issue a paid receipt or assert billing verification. Normal Students/anonymous users are excluded by the route guard and backend checks. The resource API is GET-only, with no billing, wallet, gateway or confirmation request.

## Required posting contract before execution can be implemented

The actual billing owner must supply the authoritative upcoming-installment selection and a transaction-capable posting mechanism, including student linkage, installment identity, currency, due date, open/closed rules and charge identity. No due date, installment schedule or outstanding-balance structure is invented here.

If billing records live in the same MongoDB deployment, the approved implementation must post the outstanding charge, create the matching successful DEFERRED_CHARGE ledger record, and conditionally transition the owned request from PAYMENT_PENDING/unset method to DEFERRED_TO_NEXT_INSTALLMENT/NEXT_UNIVERSITY_INSTALLMENT in one session transaction. A conditional request claim and unique posting identity must exclude duplicate/concurrent deferral and immediate-payment writers. The amount comes from the server-approved cost and must remain exact in EGP/piasters. Append status history only with the committed outcome. Insufficient billing context, posting failure or transaction failure must leave request, installment and ledger unchanged. Never debit a wallet or initiate a gateway charge.

If billing is an external system, MongoDB transactions cannot atomically post there. A durable idempotency/reconciliation protocol and shared schema decision are needed before writing an execution service. An adapter that simply returns success would not satisfy the requirement.

Actual success must authorize existing course/hour selection only after the billing posting commits. Until there is such a producer, this work does not write DEFERRED_TO_NEXT_INSTALLMENT, create a ledger success record, or change authorization rules.

## Validation and outstanding tests

Readiness tests mock persistence and forbid database connections, financial writes and all wallet operations. They cover authentication, ownership, approval, PAY_LATER, exact amounts, missing installment blockers, conflicting payments, repeated/concurrent reads and rejected mutation methods. Frontend tests exercise the actual review page with controlled hooks/read API, refresh/errors, aborts, terminal states, disabled submission and real route guards. Pure authorization tests verify rejection before settlement and acceptance of a synthetic recorded deferred status; they do not prove installment recording.

Real successful posting, duplicate/concurrent posting, rollback and verified post-commit authorization tests cannot run or be meaningfully implemented against a nonexistent billing mechanism. They are outstanding, not reported as passed using mocks. Once the billing contract exists, provision a dedicated disposable loopback MongoDB replica set with synthetic billing data, isolated credentials and an owned disposable database. Test the actual posting service, same-request and shared-installment races, immediate-payment conflicts, rollback at every write, committed refresh state and zero wallet/gateway operations. Never load application .env or shared Atlas configuration for those tests.

No mutation endpoint should be enabled until billing integration, real transaction validation and explicit approval are complete. Requirement 92 remains incomplete for those reasons.

Validation results: 221 backend tests passed across deferral readiness/authorization, Requirement 90 choice, existing authorization and Requirements 71/72/74/79; 37 frontend tests passed across the panel, integrated review page and Requirement 90 choice. Production build with --configLoader runner, changed frontend source lint, backend syntax checks and git diff --check passed. Full frontend lint reported 10 errors and 10 warnings in unchanged Sidebar, BachelorProjectAssignmentForm, AdvisingDirectoryPage, GraduationPlanPage, MyAssignedAdvisorPage and ResetPassword files; unrelated code was not modified. No actual installment posting or real database transaction test ran.
