# Previous integration review (historical)

This review describes an earlier, uncommitted integration on `feature/sprint2-req83-88`, based on `148e11d`.
Source: `origin/feature/req-94-extra-hours-payment-confirmation-complete`, `ccc4409`.
The original implementation report follows below as historical provenance; none
of these browser/database execution claims describe the current merge.

## Integration changes

- Added the Req94 confirmation page, API client, backend policy/evidence reader,
  text document generator, guarded view/download routes and focused tests.
- Normal router supplies the existing `extraHoursPaymentVerifier`; PAID alone is
  insufficient. Independent Req91 proof, ledger and gateway attempt are verified
  using one read snapshot. Missing/mismatched proof blocks downloads.
- Both paid and deferred documents honor `paymentReviewRequired` and EGP currency.
  A missing legacy deferred-ledger currency is accepted only when independently
  established by the matching persisted EGP installment charge.
- Req92 services and the Req91 verifier remain byte-for-byte unchanged from `148e11d`.
- Navigation was adapted to StudentExtraHoursCards/StudentExtraHoursDetails and
  successful immediate-payment / verified deferred-posting screens. The redesigned
  student pages were preserved; old source-branch list/details replacements were
  not applied. Held/cancelled/unsettled requests do not offer confirmation links.
- Confirmation uses the GUC shared header, outlined return navigation and button
  variants. Downloads are read-only UTF-8 .txt documents, not PDFs. Paid receipts
  and outstanding deferred confirmations remain explicitly distinct.

## Verification in this integration run

- Req94 plus Req90–92 backend regressions: 385 passed, 0 failed.
- Existing Req83–88 / timestamp regression suite: 29 passed, 0 failed.
- Focused frontend Req90–94, student navigation and payment tests: 107 passed, 0 failed.
- Full frontend suite: 238 passed, 5 failed (243 total). The five failures are in
  unchanged studentProfileReturnNavigation tests: their transform expects single-
  quoted router imports, while the current StudentManagementPage uses double quotes;
  the unmocked useLocation hook then runs outside the test renderer. These unrelated
  files were not modified.
- Changed frontend/backend-module lint, production frontend build and diff check pass.
- No browser, isolated replica-set integration, Atlas connection, financial execution,
  seed, migration, password action, branch switch, staging or commit was performed.
  The source branch's database/browser harness modifications were not transplanted;
  real Req91/92 settlement-to-download testing remains an isolated-environment check.

## Manual checks, isolated environment only

1. For a genuinely verified wallet or sandbox-gateway payment, sign in as its owning
   Advising Student. Extra Hours -> View/download confirmation (also linked after
   verified Pay Now success). Expect Paid receipt, EGP amount, method, transaction
   reference and payment date. Download .txt and compare to the displayed facts.
2. For a genuinely posted installment charge, open View/download confirmation from
   the request card/details or installment review. Expect Deferred-payment
   confirmation, installment, amount due and confirmation date. The document must
   state outstanding/unpaid and must not claim payment.
3. Refresh and download twice; there must be no new financial records or charges.
4. Wrong student: 404. Staff: 403. Missing session: 401. Invalid ID: 400.
5. Held, refunded, cancelled, duplicate or mismatched evidence: no download. Endpoint
   must recheck evidence even if a previously displayed link or document was valid.

---

# Requirement 94 — settlement documents

Implemented on `feature/req-94-extra-hours-payment-confirmation-complete`, based
on fetched `origin/main` at `06e7a2a`. The existing Stage 1 branch
`feature/req-94-extra-hours-payment-confirmation` and commit `c57ac5e` remain
unchanged. Its seven files were read and reused as uncommitted source, with the
policy, service, router, panel and tests extended for current settlement evidence.
No cherry-pick, reset, merge, commit or push was performed.

## Acceptance criteria and completion

`server/evaluation/sources.json`, requirement 94 (dependencies 90 and 91), asks
the Advising Student to view and download a payment receipt or deferred-payment
confirmation. Paid receipts must include the payment method and transaction
reference. Deferred confirmations must include the installment, amount due and
confirmation date, and must not be labelled as paid receipts. PDF is not required.

**The deferred path is complete and tested end-to-end. Overall Requirement 94
remains partially complete pending the Requirement 91 payment producer and
trusted verification integration.** No payment or ledger entry is fabricated to
make a paid receipt available.

The normal application exposes authenticated, Advising Student-only reads:

- `GET /api/extra-hours-payments/:requestId/confirmation`: structured availability
  (`AVAILABLE`, `UNAVAILABLE`, `BLOCKED`), allowlisted document fields and reasons.
- `GET /api/extra-hours-payments/:requestId/confirmation/download`: actual UTF-8
  `.txt` attachment, regenerated from current verified evidence on every request.
  Unavailable/inconsistent evidence returns HTTP 409; missing or foreign-owned
  requests return the same generic 404. Invalid IDs and extra query/body fields
  are rejected. No mutation endpoint is added.

The existing student Extra Hours navigation leads to a dedicated
`/student/extra-hours/:requestId/confirmation` page. Links appear in the request
list, settled request details and verified deferred-payment review. No duplicate
sidebar entries or routes are introduced. The page has loading/error/retry states,
download progress and cancellation on unmount. Duplicate in-flight download
clicks are suppressed, while repeated completed downloads remain permitted.

## Authoritative evidence and download contents

The backend reads request, settlement ledger, deferred charge and installment in
one read-only MongoDB snapshot transaction. It checks student and request links,
active Coordinator approval, confirmed payment timing, settlement method/status,
exact approved amount, unique successful settlement, pending competing operations,
pending/successful reversals, charge posting key, OUTSTANDING state, installment
ownership/term/reference/due instant and matching integer piasters. It does not
select a new future installment: the confirmation identifies the installment
actually charged by Requirement 92, even after its original due date.

Requirement 92 persists EGP on the real `InstallmentDeferredCharge` and
`StudentInstallment`; its legacy ledger has no currency field. Deferred documents
use that matching persisted charge currency. No currency default, schema change,
billing backfill or invented installment is added. The confirmation date is the
successful ledger's `occurredAt`, never the payment-choice date or download time.

Deferred view/download shows amount due, EGP currency, related installment, due
instant, confirmation date, document/ledger reference, deferred-charge reference
and request ID. The file explicitly states `DEFERRED / UNPAID`, that the amount
remains outstanding, and that it is not a paid receipt. Dates in the view use
Africa/Cairo; document timestamps explicitly use UTC. Downloads are deterministic,
use attachment headers, disable caching and create no records, wallet operations,
gateway calls, obligations or schedule changes.

## Requirement 91 dependency

Main has payment choice and deferred-charge creation, but no immediate-payment
producer or independent persisted payment evidence verifier. The financial ledger
schema also lacks authoritative payment currency. A `PAID` request plus a
`SUCCEEDED PAYMENT_ATTEMPT` and transaction-reference string is insufficient proof.

The read service therefore has no configured payment verifier in normal runtime.
Such evidence stays blocked, with no download or fabricated paid receipt. The
implemented paid policy, display and document renderer require a matching actual
method/reference/amount/currency/date and trusted independent payment proof. A
future same-deployment verifier must match record, request, student, integer
amount, currency, method, reference and settlement timestamp in the same session.
There is no request flag, environment toggle or public API for enabling this.

Both wallet and gateway receipt downloads were tested with explicit fictional
records and independently supplied fictional proof through a test-only dependency.
Those are policy/service/HTTP contract tests, not proof that Requirement 91 exists
or that an actual wallet/gateway payment was executed. Completing the paid runtime
path requires inspecting and integrating the authoritative Requirement 91 producer
after it is available; the producer's contract must establish settlement currency
and verification. No guessed payment provider or billing policy was introduced.

The existing Requirement 92 production activation/provisioning limitations remain
unchanged. An isolated fictional workflow is not approval for a shared financial
deployment. The unrelated Requirement 97 history-service stub remains untouched.

## Actual verification

| Check | Result |
| --- | --- |
| All backend `*.test.js` under `server/test` and `server/src` | 981 tests: **977 passed**, 0 failed, 4 opt-in suites skipped |
| All frontend `*.test.js` under `client/test` and `client/src` | **219 passed**, 0 failed, 0 skipped |
| Owned disposable replica set plus installed Chrome | **31 passed**, 0 failed, 0 skipped; all four opt-in suites executed |
| Focused backend confirmation policy/evidence/HTTP tests | **92 passed**, 0 failed |
| Focused frontend confirmation/page/route tests | **34 passed**, 0 failed |
| Production build | Passed |
| Frontend targeted ESLint and backend recommended-rule ESLint | Passed |
| Backend syntax and `git diff --check` | Passed |

The real browser started with zero extra-hours requests, used Advisor creation and
Coordinator approval, then student Pay Later selection and Requirement 92 posting.
It followed the new confirmation link, viewed EGP 800 and DEMO-92-FIRST, clicked
Download and **saved an actual text file** in its temporary browser profile. The
test read that file from disk and asserted its unpaid label, exact amount,
installment and request reference; refresh retained the view. No wallet/gateway
mutation or uncaught browser exception occurred.

Actual normal-server HTTP/database assertions verified owner access, anonymous and
foreign-owner denial, staff denial, malformed IDs, forged query parameters,
stable repeat downloads, unchanged request/ledger/charge counts and wallet,
tampered stored amounts, cancellation, duplicate successful records, pending and
successful reversals, and failed/missing successful ledger evidence. Unit tests
add mismatched terms, dates, currencies, owners, references, sub-piaster amounts,
unverified paid records and invalid fictional payment proof. Frontend tests cover
role-route guards, stale success suppression, load retry, download errors,
duplicate clicks and cancellation on unmount.

The first corruption-fixture assertion exposed the model's immutable amount
guard, not a service failure: Mongoose ignored the test's attempted mutation.
The fixture was corrected to use an explicit raw collection update inside only
the owned disposable database, asserting the mutation occurred. The complete
database/browser suite then passed. No application immutability guard was changed.

Raw logs: `Reports/req-94-backend-results.txt`, `req-94-frontend-results.txt`,
`req-94-replica-browser-results.txt`, `req-94-backend-focused-results.txt`,
`req-94-frontend-focused-results.txt`, `req-94-build-results.txt`,
`req-94-lint-results.txt`, `req-94-server-lint-results.txt`.

Repeat unit/regression commands from repository root in PowerShell:

```powershell
$req94BackendTests = @(rg --files server/test server/src -g '*.test.js')
node --test @req94BackendTests
$req94FrontendTests = @(rg --files client/test client/src -g '*.test.js')
node --test @req94FrontendTests
npm run build --workspace=client
```

Use the existing `server/test/runReq92ReplicaSet.mjs` for actual MongoDB/browser
tests, with `REQ92_MONGOD_PATH` pointing to the previously verified portable
binary and `REQ92_DEMO_BROWSER_PATH` to the installed Chrome executable. Its
ownership checks, loopback-only replica set, random disposable databases and
fictional fixture provisioning remain unchanged. Never substitute an Atlas URI.

## Exact changed files

New/reused files:

- `server/src/routes/extraHoursConfirmationRoutes.js`
- `server/src/services/extraHoursConfirmationPolicy.js`
- `server/src/services/extraHoursConfirmationService.js`
- `server/src/services/extraHoursConfirmationDocument.js`
- `server/src/validation/extraHoursConfirmationSchema.js`
- `server/test/extraHoursConfirmation.test.js`
- `server/test/extraHoursConfirmationEvidence.test.js`
- `client/src/api/extraHoursConfirmations.js`
- `client/src/features/extra-hours-payment/PaymentConfirmationPanel.jsx`
- `client/src/pages/ExtraHoursConfirmationPage.jsx`
- `client/test/extraHoursPaymentConfirmation.test.js`
- `client/test/extraHoursConfirmationPage.test.js`
- `Docs/contracts/requirement-94-payment-confirmation.md`

Existing files changed for integration and real workflow testing:

- `server/src/index.js`
- `server/test/helpers/req92DemoBrowser.mjs`
- `server/test/req92FullWorkflowReplicaSet.integration.test.js`
- `client/src/App.jsx`
- `client/src/features/extra-hours/ExtraHoursDetails.jsx`
- `client/src/pages/ExtraHoursDeferredPaymentPage.jsx`
- `client/src/pages/StudentExtraHoursPage.jsx`
- `client/test/extraHoursDeferredPaymentIntegration.test.js`

The eight new Requirement 94 result logs listed above are additional untracked
artifacts. Existing report files were neither deleted nor overwritten. Both
Requirement 117 reports remain untracked and have unchanged SHA-256 hashes:

- backend: `5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63`
- regression: `903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`

All changes remain unstaged and uncommitted for review. No shared MongoDB Atlas,
real payment, real obligation, personal browser profile or unrelated code was
accessed/modified. Disposable database and browser processes stopped, port 27099
was free afterward, and runner-owned MongoDB logs/storage were retained.
