# Requirement 91 independent implementation review

Reviewed against `server/evaluation/sources.json`, requirement 91: full approved
amount from a sufficiently funded wallet or sandbox gateway; no split payment or
stored card/CVV/password; activation only after successful payment. Existing
uncommitted work on `feature/req-91-extra-hours-immediate-payment-complete` was
preserved. This review supersedes the original completion report's retry claims.

## Previously correct

- Wallet debit, request settlement, ledger and unique verified evidence use one
  snapshot/majority transaction, with balance/request concurrency checks.
- Hosted checkout uses server-owned approved amount and currency. Student routes
  enforce session, Advising Student role, ownership, strict inputs and CSRF.
- Paymob callbacks require timing-safe SHA512 HMAC verification followed by
  authenticated provider inquiry. Redirect parameters never settle payments.
- Durable unique request/order/evidence keys prevent local duplicate creation and
  settlement. Ambiguous creation retains its reservation; the app does not retry
  the non-idempotent intention POST or switch a reserved gateway order to wallet.
- Financial execution defaults off and can only be activated with explicitly
  scoped fictional records, required indexes and the verified local replica set.

## Fixes completed

1. Persist the configured merchant on every attempt and validate it on checkout
   reuse, inquiry and settlement. Reject noncanonical or unsafe provider IDs and
   inquiry responses whose transaction ID differs from the requested ID.
2. Save checkout/order details even when a callback arrives before the creation
   response, without overwriting the callback's pending, failed or successful
   state. Persist only allowlisted checkout fields. Recheck request eligibility
   before returning a checkout link after a slow creation call.
3. Hide expired, failed, cancelled, uncertain, already processed, held and revoked
   checkouts. A processed single-use token is not presented as a retry option.
   A delayed verified success for the original unchanged request still settles
   once, even after expiry or a lost creation response.
4. On authenticated reversal, partial refund, second successful capture, changed
   captured request or mismatched ledger, commit an integrity hold before returning
   an error. Block verified evidence and new course authorization without inventing
   a refund, rewriting historical settlement or performing another financial action.
   Existing course slots are not assigned or removed. Clearing a hold/refunding
   requires an authorized reconciliation process outside this requirement.
5. Read the payment status and all supporting records in one database snapshot.
   Verify actual request state, ledger type/method/amount/currency/reference/time,
   unique evidence, original gateway attempt and absence of pending/succeeded
   reversal/conflicting records before exposing verified payment details.
6. Keep the existing Req94 verifier contract, now with those stronger checks.
   The separate Req94 branch was not changed or integrated.
7. Display integrity holds in the student payment/details views and common payment
   presentation. Prevent these records from authorizing course selection or draft
   validation. Ordinary wallet and Req92 records retain their existing behavior.
8. Send the provider's required non-shipping billing fields with documented `NA`
   placeholders, using only the authenticated account name/email and validated
   international phone number. These placeholders are not student address records.
9. Extend disposable transaction tests for expiry, lost responses, callback-before-
   response, concurrent callback/inquiry, merchant rotation, revoked requests,
   multiple captures, full/partial reversal, snapshot consistency and evidence
   tampering. Mock provider identifiers are unique across transport instances.

## Verification

Actual counts and outcomes are recorded in `Reports/req-91-audit-final-review.txt`.
Raw logs are separate `Reports/req-91-audit-*` files; earlier reports are preserved.
The isolated runner owns and verifies a temporary loopback MongoDB process and
replica set, starts with zero requests, exercises normal Advisor creation and
Coordinator approval, then student wallet, mocked Paymob checkout and Req92 Pay
Later in Chrome. It never reads `.env` to select a shared database. All provider
responses/credentials/transactions used here are explicitly fictional.

## Exact source/document files changed during this review

Earlier uncommitted implementation files not listed here were preserved.

```text
server/src/models/ExtraHoursGatewayAttempt.js
server/src/models/ExtraHoursPaymentEvidence.js
server/src/models/ExtraHoursRequest.js
server/src/services/extraHoursHostedPaymentService.js
server/src/services/paymobSandboxProvider.js
server/src/services/req91PaymentRuntime.js
server/src/services/extraHoursPaymentEvidenceService.js
server/src/services/extraHoursWalletPaymentService.js
server/src/services/advisingCourseSelectionService.js
server/src/services/advisingDraftValidationService.js
server/src/services/advisingExtraHoursAuthorizationPolicy.js
server/src/services/extraHoursPolicy.js
server/src/services/studentExtraHoursService.js
client/src/pages/ExtraHoursImmediatePaymentPage.jsx
client/src/features/extra-hours/PaymentStatus.jsx
client/src/features/extra-hours/StudentExtraHoursDetails.jsx
client/src/features/extra-hours/studentPresentation.js
server/test/fixtures/req91ProviderFixture.js
server/test/req91FullWorkflowReplicaSet.integration.test.js
server/test/paymobSandboxProvider.test.js
server/test/extraHoursWalletPayment.test.js
server/test/helpers/req92DemoBrowser.mjs
client/test/extraHoursImmediatePaymentPage.test.js
client/test/extraHoursListPresentation.test.js
Docs/contracts/requirement-91-immediate-payment-completion.md
Docs/contracts/requirement-91-independent-review.md
```

New audit evidence is under `Reports/req-91-audit-*`; no earlier report was replaced.

## Remaining external dependencies and limits

This is a locally verified implementation, **not a declaration of full Req91
completion or production readiness**. Remaining gates:

- Verify the real merchant's test credentials, integration/owner/merchant IDs,
  intention response format, required billing data, hosted checkout, HMAC callback,
  transaction inquiry and HTTPS return/callback delivery. No actual Paymob payment
  was initiated. No live credential was read or modified.
- Obtain and test authoritative order finality and provider-side single-capture
  guarantees before allowing another checkout after failure/expiry/ambiguity.
  Local unique keys prevent our app from creating another order, but cannot stop
  a provider from capturing twice on an existing order. A second verified capture
  creates a review hold and never activates twice. No undocumented capture-lock,
  cancellation or retry API has been invented.
- Paymob's order/reference inquiry returns the latest transaction, not proof that
  every possible earlier capture is absent. It cannot alone authorize reservation
  release, a wallet switch or replacement intention. These paths fail closed.
- Provision reviewed production indexes/transactions, trusted wallet/billing data,
  public callback/proxy/session configuration and explicit financial activation.
  The current activation intentionally rejects shared/production databases.
  Any older attempt lacking a pinned merchant must fail closed until an authorized
  reconciliation establishes its identity; do not guess or auto-backfill it.
- Integrate and test the Req94 receipt consumer separately; the producer supplies
  genuine verified method, transaction reference, amount/currency and settlement
  timestamp, and refuses held, reversed or inconsistent evidence.
- Repository production dependencies have existing security advisories (see audit
  JSON). No dependency/lockfile was changed; several fixes involve unrelated major
  upgrades, which are outside this payment review.

Primary provider references reviewed:

- https://developers.paymob.com/paymob-docs/intention-apis/create-intention
- https://developers.paymob.com/paymob-docs/developers/transaction-callbacks
- https://developers.paymob.com/paymob-docs/developers/transaction-inquiry-apis/transaction-inquiry/by-order-id-or-reference
- https://github.com/PaymobAccept/Paymob-AI-Integration-Skill/blob/main/universal-prompt.md

No branch switch, staging, commit, push, merge, PR, Atlas access or real payment
occurred. Both original Requirement 117 reports remain unchanged.
