# Requirement 91 — immediate extra-hours payment

Audit and implementation: 9 November 2026. Branch:
`feature/req-91-extra-hours-immediate-payment-complete`, based on fetched
`origin/main` at `1617777`. Main and both existing Requirement 91/94 branches
were preserved. All implementation changes remain unstaged and uncommitted.

**Classification: wallet implemented and locally verified; Paymob sandbox
integration implemented and verified with fictional transport, but not verified
against an actual merchant sandbox. Overall Requirement 91 is not yet fully
complete or production-ready.** External verification/configuration and safe
recovery of an expired/ambiguous provider order remain deployment dependencies.

## Specification and prior work

The authoritative `server/evaluation/sources.json` requirement 91 requires an
Advising Student to choose wallet or a sandbox gateway, pay the approved amount,
require sufficient wallet funds without split payment, store no card numbers/CVVs/
gateway passwords, and apply approved hours/courses only after successful payment.
Requirements 83–88 provide the Advisor/Coordinator workflow; 90 establishes the
confirmed timing choice; 92 remains a separate installment operation.

The previous branch at `7199328` was inspected, including wallet commit `2bce4c6`
and gateway foundation `515fcae`. Reused wallet transaction/CAS/precision behavior,
protected wallet router/schema, read-only eligibility policy/service/router/schema
and their tests. The original branch remains unchanged. The previous gateway
contract assumed provider-side idempotent initiation; the hosted implementation
instead records a durable one-time creation claim and preserves uncertain results
without repeating creation. Its tests were expanded around the current runtime.
The disabled preview UI was replaced with a working, separately routed Pay Now
review page; no existing UI implementation or teammate styling was overwritten.

The repository does not mandate a vendor. The previous contract recommends
Paymob; this implementation supplies its Egypt sandbox hosted-checkout adapter.
There was no existing configured Paymob adapter or credential dependency to reuse.
Official sources inspected:

- [Create Intention](https://developers.paymob.com/paymob-docs/intention-apis/create-intention)
  for checkout creation, test-mode integration identity and merchant correlation.
- [Processed callbacks](https://developers.paymob.com/paymob-docs/developers/transaction-callbacks)
  for server callback handling rather than browser redirect settlement.
- [Paymob's HMAC reference](https://github.com/PaymobAccept/Paymob-AI-Integration-Skill/blob/main/skills/paymob-integration/references/hmac-verification.md)
  for field ordering, SHA-512 and timing-safe comparison.
- [Transaction inquiry](https://developers.paymob.com/paymob-docs/developers/transaction-inquiry-apis/by-transaction-id)
  and [order/reference inquiry](https://developers.paymob.com/paymob-docs/developers/transaction-inquiry-apis/transaction-inquiry/by-order-id-or-reference)
  for authenticated provider evidence and manual reconciliation.

No actual payment account, API credential, merchant dashboard or external payment
API was accessed. Documentation browsing is separate from payment testing.

## Acceptance checklist

| Acceptance area | Implemented behavior / actual evidence |
| --- | --- |
| Advisor creation and Coordinator approval | Normal browser UI creates from zero requests, then approves with current main's eligibility/pricing. Both Pay Now methods exercised. |
| Student ownership and authorization | Active Advising Student session, owned request/attempt lookups, CSRF on student mutations, strict IDs/body/query; foreign owner returns generic 404. |
| Authoritative price and currency | Approved server cost converted to exact integer piasters; EGP is the existing 83–88/89 contract. New ledger and proof persist EGP explicitly; no client amount/currency accepted. |
| Wallet sufficiency and full debit | Transactional full-amount debit, balance CAS, precision checks, ledger, immutable-by-API evidence and PAID/history in one commit; insufficient funds and failures roll back. |
| Hosted sandbox checkout | Server-created Paymob Intention, server identity/amount/term, validated international contact phone, provider-owned hosted checkout; no card fields in app. Tested with fictional transport only. |
| Trustworthy settlement | HMAC authentication plus authenticated transaction inquiry, matching transaction/order, merchant, owner, test integration, sandbox flag, currency and amount. Authorization-only/refunded/voided/indeterminate evidence cannot activate. |
| Pending, failure, cancellation, expiry | Durable checkout status, creation/expiry/verification timestamps and references. Failure/void status remains unpaid; expiry is a checkout deadline, not proof of no capture. |
| Retry and reconciliation | Independent review hardened this behavior: only an unexpired checkout with no processed transaction can be resumed. Failed or processed checkout tokens are not offered again. Manual server inquiry remains available; replacement orders after expiry/cancellation/uncertainty remain blocked pending authoritative recovery. See [independent review](requirement-91-independent-review.md). |
| Duplicate/race protection | Request write lock, one checkout per request, one successful proof per request/record, unique provider transaction identity; same-request, shared-wallet, competing-method and callback replay tests. |
| Activation | Existing course-specific authorization reads committed PAID; before verification it rejects. Exactly one PAID history entry. No automatic course or slot insertion. |
| Requirement 92 preservation | No installment charge from Pay Now; existing deferral suites/browser still pass. Pay Later is rejected by immediate settlement services. |
| Requirement 94 evidence | New verifier returns the exact proof interface required by `ccc4409`; actual transaction reference/method/currency/date and record/request/student/term linkage are persisted. Separate receipt branch not merged. |
| Genuine provider sandbox acceptance | **Outstanding:** merchant onboarding, credentials/configuration, actual callback/inquiry/checkout verification, capture-lock behavior and recovery validation. |

## Runtime, routes and safety

The normal backend/frontend are used. `REQ91_LOCAL_PAY_NOW` defaults to disabled;
without explicit activation, payment status/mutations return `503 PAYMENT_DISABLED`.
The existing read-only `payment-eligibility` API is retained for compatibility.
The new normal endpoints are:

- `GET /api/extra-hours-payments/:requestId/immediate-payment`
- `POST /api/extra-hours-payments/:requestId/wallet-payment` with `{}`
- `POST /api/extra-hours-payments/:requestId/gateway-payment` with only `phoneNumber`
- `POST /api/extra-hours-payments/:requestId/gateway-reconcile` with `{}`
- `POST /api/extra-hours-payments/paymob/webhook?hmac=...` for the provider only.

Only the callback bypasses session/CSRF. It must pass provider authentication and
server inquiry before settlement. Its bounded JSON parser and error response
avoid logging raw callback/card metadata or provider errors. Browser return query
parameters never settle a request. Normal startup imports no test-provider code;
fictional provider injection exists only in a guarded test entry point.

Activation validates configuration before either database client is constructed.
It accepts only a non-production explicitly fictional `req92_demo_` database on
127.0.0.1:27099, replica set `req92-isolated`, no credentials/extra URI options.
It verifies actual connection/primary/loopback binding, an explicit
`req91_payment_scope` marker, exact required unique indexes and real transaction
support. Each student operation rechecks the owned student/term scope. Both model
imports disable automatic collection/index creation. No startup seeding occurs.
Shared/Atlas/production activation is intentionally unsupported.

This reuses the existing disposable MongoDB isolation utilities and fixture
definitions, **not Requirement 92 billing**. Pay Now requires no installment,
deferred charge, Requirement 94 route or Pay Later activation.

The frontend page is `/student/extra-hours/:requestId/pay-now`, linked from the
confirmed Pay Now choice and existing student cards/details. It shows approved
amount, wallet sufficiency, available methods, checkout and verification state,
references, loading/error/retry, guarded submissions and persisted refresh state.
Success is displayed only after a fresh authoritative read, not a successful POST,
redirect, query flag or SDK/browser callback. Latest Advisor/Coordinator/student
layout and styling remain intact. One stale existing profile-navigation test was
updated to main's current button header; unrelated runtime header code was untouched.

## Payment consistency and intentional restrictions

Wallet debit, successful ledger, request/history and proof commit atomically.
Gateway initiation first reserves the request and writes a pending ledger/checkout
inside MongoDB, calls the provider **outside** retriable transactions, then binds
the allowlisted response. Concurrent/repeated initiation cannot issue a second
provider creation call, including after a timeout or a crash between reservation
and network completion. Such ambiguous attempts require inquiry/operator recovery.

Callback inquiry authenticates fields not all covered by callback HMAC, including
sandbox/merchant/correlation. The returned captured transaction is checked against
the durable order and server amount, then ledger/proof/PAID/history commit together.
Paid replays are no-ops; a different captured transaction for the same request is a
conflict. A provider transaction ID cannot settle another request. No raw provider
payload, card number, CVV, API key, HMAC secret or gateway password is persisted.
The checkout-specific client secret is confined to the owned hosted-checkout URL.

One failed transaction does not establish that its provider order can never
capture. Its checkout status is stored as FAILED/CANCELLED, but the financial ledger
and request remain reserved/pending until verified payment or authoritative
reconciliation. This avoids double charging through a new order or wallet switch.
Expiry does not silently release a reservation. This is deliberate; no missing
university/provider refund, cancellation or retry policy was invented. Post-settlement
refund/reversal workflows remain their separate requirements.

## Requirement 94 integration steps

Branch `feature/req-94-extra-hours-payment-confirmation-complete` at `ccc4409` was
read but not changed or merged. After that branch is integrated, construct its
service with the provided verifier:

```js
import { extraHoursPaymentVerifier } from './extraHoursPaymentEvidenceService.js';
createExtraHoursConfirmationService({ paymentVerifier: extraHoursPaymentVerifier });
```

Do not mount a second confirmation router. Its existing view/download policy must
continue checking active approval, record ownership, actual method/reference,
exact amount/currency/date, duplicate operations and reversals. The normal new
payment producer writes ledger currency and same-session proof with `recordId`,
`requestId`, `studentId`, academic term, integer amount, actual transaction
reference, method and verification timestamp. Both real payment methods were read
through this verifier in a MongoDB snapshot in the browser integration test.
Rendering/downloading paid receipts still belongs to that separate integration;
this branch exposes verified details but does not pretend the receipt endpoint
already exists on main.

## Local setup and repeatable checks

Use the already verified portable MongoDB binary with the existing owned runner:

```powershell
$env:REQ92_MONGOD_PATH = 'C:\path\to\verified\mongod.exe'
$env:REQ92_DEMO_BROWSER_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node server/test/runReq92ReplicaSet.mjs
```

The runner now also executes the Requirement 91 browser/transaction/setup suites.
For manual local use, start the same runner with `--serve-local` in a separate
terminal. In a new PowerShell terminal, explicitly set all of:

```powershell
$env:NODE_ENV = 'development'
$env:REQ91_LOCAL_PAY_NOW = 'enabled'
$env:REQ92_LOCAL_PAY_LATER = 'disabled'
$env:REQ92_DEMO_MODE = 'fictional-only'
$env:REQ92_DEMO_DATABASE = 'req92_demo_paynow'
$env:MONGO_URI = 'mongodb://127.0.0.1:27099/req92_demo_paynow?replicaSet=req92-isolated&directConnection=true'
$env:PORT = '5000'
$env:CLIENT_ORIGINS = 'http://127.0.0.1:5173'
$req91SecretBytes = New-Object byte[] 48
$req91Rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$req91Rng.GetBytes($req91SecretBytes)
$req91Rng.Dispose()
$env:SESSION_SECRET = [Convert]::ToBase64String($req91SecretBytes)
node server/src/scripts/prepareReq91LocalFixtures.mjs
if ($LASTEXITCODE -ne 0) { throw 'Preparation failed; do not start the app' }
npm run start --workspace=server
```

Preparation explicitly refuses any nonempty database and creates zero requests.
It uses the already committed fictional accounts/password in
`server/test/fixtures/req92DemoFixture.js`, prints fictional account emails and the
Advisor creation URL, and creates payment scope/indexes. Log in as Advisor and
Coordinator to create/approve, then as student to choose Pay Now. With no provider
configuration, wallet works locally and the UI explains gateway unavailability.
No teammate Atlas account or record should be copied into this database.

Frontend terminal: set `GWC_LOCAL_API_PORT=5000` and run the existing frontend
development server on 127.0.0.1:5173. Use a free port and matching origin if that
port is already owned by another app; never reuse an unknown backend.

Actual merchant sandbox setup requires server-only `REQ91_PAYMOB_MODE=sandbox`,
`PAYMOB_SECRET_KEY` (test-only), `PAYMOB_PUBLIC_KEY` (test-only), `PAYMOB_API_KEY`,
`PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_MERCHANT_ID`, `PAYMOB_OWNER_ID`,
`PAYMOB_NOTIFICATION_URL` (exact callback path) and `PAYMOB_RETURN_ORIGIN`.
Never paste credentials into chat or source control. The adapter rejects live
secret/public keys, unsafe URLs, live transactions and mismatched test integration.
The local Host/peer restriction remains in force; actual public callback delivery
requires reviewed proxy/deployment configuration. No tunnel or merchant account
was created in this work.

## Verification and remaining blockers

Final test counts and the exact source-file inventory are recorded in
`Reports/req-91-final-review.txt` and `Reports/req-91-changed-files.txt`.
Raw logs: `req-91-backend-results.txt`, `req-91-frontend-results.txt`,
`req-91-replica-browser-results.txt`, `req-91-provider-results.txt`,
`req-91-frontend-focused-results.txt`, `req-91-reuse-tests.txt`,
`req-91-build-results.txt`, `req-91-client-lint-results.txt`,
`req-91-server-lint-results.txt`, and `req-91-syntax-results.txt`, all under Reports.

Real browser tests start each Pay Now method with zero requests, perform the proper
role interfaces, assert exact persisted payment/authorization/evidence, refresh
success, verify unchanged slots and zero installment charges. Further real tests
cover wallet insufficiency, shared-wallet and same-request races, competing methods,
rollback on proof failure, invalid callbacks/amounts, failed/pending/cancelled
checkout, replay, reused transaction IDs, unknown creation and expiry. The explicit
fixture CLI refuses a second setup without altering accounts. Existing Req92
transaction/demo/normal UI workflows run alongside these suites.

Outstanding before declaring full completion or production readiness:

1. Paymob test merchant onboarding, configured test integration/credentials and
   actual hosted-checkout/callback/inquiry verification. No actual merchant test
   payment was initiated here.
2. Confirm merchant/order single-capture locking and safe recovery/finality for
   expired, cancelled or ambiguous checkout before enabling creation of another
   provider order. Local app deduplication is tested; provider-side guarantees
   are not proven by fictional transport.
3. Reviewed deployment transaction/index rollout, trusted billing/wallet source,
   public HTTPS callback/return/proxy/session configuration and explicit financial
   activation for any shared environment. Current implementation fails closed there.
4. Wire and rerun the separate Requirement 94 paid-receipt consumer after its
   branch and this producer are integrated. No duplicate receipt API was added.

No shared Atlas database, real payment, real obligation, commit, push, PR or merge
into main occurred. All pre-existing untracked reports were preserved, including
Requirement 117 SHA-256 values:

- backend: `5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63`
- regression: `903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`
