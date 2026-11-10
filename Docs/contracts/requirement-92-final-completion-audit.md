# Requirement 92 final completion audit — 2026-11-10

Audited freshly fetched `main` at `6b3827a`. It already contains the Req92 core and
merged Req91 work. Tracked files were clean; existing untracked reports were
preserved. Two Req92 findings required changes, so work continued on the separate
authorized branch `feature/req-92-final-audit-follow-up`, based on that exact main.
No commit, push or merge was performed. Main itself was not edited.

## Acceptance decision

**Merged into main is confirmed. Fully ready for final acceptance is not.**

The corrected Req92 local workflow passed actual role/browser and database tests.
However, these follow-up fixes remain uncommitted/unmerged, the full frontend suite
has five unrelated baseline test failures, and shared/production financial execution
is deliberately disabled pending authoritative billing integration and rollout.
Passing fictional tests must not be represented as deployed university billing.

## Official requirement and integration

`server/evaluation/sources.json`, requirement 92, requires confirmation of the
approved amount on the next university installment, an outstanding linked deferred
charge, immediate activation of approved hours/courses, and no wallet/gateway charge.

Req90 supplies the confirmed Pay Later choice. Req83–88 supply Advisor creation,
eligibility/itemized server pricing and Coordinator approval. Req91 is a competing
immediate settlement method, not a gateway prerequisite for deferral. Existing wallet
or gateway reservations prevent deferral, choices cannot be silently switched, and
Req92 neither calls Paymob nor needs real Paymob credentials. Activation reuses
course-specific authorization; it does not automatically assign course slots.

## Findings fixed

1. New deferred ledger records omitted `currency`. The producer now explicitly
   persists `EGP`. Verification rejects an explicitly conflicting ledger currency.
   Legacy omitted currency remains verifiable against the authoritative linked EGP
   charge and exact amount; existing records are not backfilled or reset.
2. Deferral ignored Req91's shared `paymentReviewRequired` integrity hold. Readiness,
   confirmation, transactional claim and verified read-back now respect it. A held
   request cannot acquire a new deferred obligation or display verified deferral.

Regression tests prove the hold leaves request/ledger/installments unchanged,
currency is stored, conflicting raw fictional currency is rejected, and legacy
records remain compatible. No refund/cancellation implementation was changed.

## Actual workflow tested

Both ephemeral integration databases and fresh exact-port profiles started with
zero Extra Hours requests. Normal React/Express interfaces performed:

1. Advisor login, select the linked fictional Advising Student, term and eligible
   `DEMO92` course, then submit a one-hour request.
2. Coordinator login, review the request and approve the authoritative **800 EGP**.
3. Student login, sidebar Extra Hours, approved request and payment-choice page.
4. Select and confirm Pay Later; open deferred payment, inspect amount, installment
   `DEMO-92-FIRST`, and due date **2099-01-15**; acknowledge and confirm.
5. Refresh and verify confirmed deferral. Submit duplicate confirmation and observe
   409 with no duplicate charge/history or immediate payment.
6. Read durable records: `DEFERRED_TO_NEXT_INSTALLMENT`, one `OUTSTANDING` charge
   for **80000 piasters**, linked to the correct owned academic-term installment;
   one `DEFERRED_CHARGE`/`SUCCEEDED` ledger for **800 EGP**; one activation event.
   Ledger `SUCCEEDED` means posting succeeded, not that the obligation was paid.
7. Confirm course authorization is active, wallet stays **1000 EGP**, gateway
   attempts/payment-attempt records stay zero, and schedule/slot assignments do
   not change.

The complete exact-port audited request is `6af24293a8f5123a8016eaf6`, retained in
the separate fictional `req92-audit` profile. A second profile leaves a fresh
approved request available for the user's manual test below.

Backend tests also cover invalid IDs, forged amounts, missing/wrong roles, CSRF,
foreign ownership, cancelled/unapproved/rejected requests, unavailable/closed/
overdue/foreign-term installments, stable installment selection, pending immediate
settlements, concurrent same-request and shared-installment writes, unique-index
enforcement and rollback after charge insertion. Cancelled-request negative fixtures
do not invoke or modify Karen's cancellation/refund workflow.

## Actual results

| Check | Result |
| --- | --- |
| Full backend final run | **1032 passed**, 0 failed, 11 opt-in skips; 1043 total |
| Real MongoDB/auth/Req91+92 browser integration | **55 passed**, 0 failed/skipped |
| Focused deferral/billing/provider/security | **131 passed**, 0 failed/skipped |
| Relevant Extra Hours frontend | **102 passed**, 0 failed/skipped |
| Full frontend | **220 passed, 5 failed**, 225 total |
| Isolated unrelated navigation test rerun | 5 passed, **5 failed**, 10 total |
| Exact localhost complete Pay Later audit | Passed, including refresh/duplicate and persisted state |
| Exact localhost fresh manual request preparation | Passed; approved and awaiting payment choice |
| Production build | Passed |
| Backend ESLint + node syntax | 8 files passed |
| Relevant frontend ESLint | 4 files passed |
| Git diff/staging/conflict checks | Passed; no staging or conflict markers |

Focused suites overlap full runs; do not sum the totals. Raw evidence is under
`Reports/req-92-final-audit-*`; earlier reports remain intact. The first backend run
had one stale exact-projection test expectation; it was updated to include the new
hold/currency fields, then focused and full backend reruns passed.

The five frontend failures are in the unchanged
`client/test/studentProfileReturnNavigation.test.js`. Its virtual-hook transform
matches single-quoted imports, while `StudentManagementPage.jsx` on current main
uses double quotes after styling commit `f830d72`. The transform misses and real
React/router hooks execute outside their test context. Both files are byte-for-byte
unchanged relative to the audited main; the independent rerun reproduces the five
failures. This unrelated harness issue is reported, not silently fixed or excluded
from the full-suite result.

The older owned IPv4 Vite process initially showed a blank page after branch/main
changes. Restarting only that frontend resolved it. The browser audit pins localhost
to the verified IPv4 launcher because a separate developer Vite listener also owns
IPv6 localhost:5173. No unknown listener or shared backend was accessed/stopped.

## Exact files changed

```text
server/src/services/extraHoursDeferralService.js
server/src/services/extraHoursDeferralEligibilityPolicy.js
server/src/services/extraHoursDeferralEligibilityService.js
server/test/extraHoursDeferralService.test.js
server/test/extraHoursDeferralEligibility.test.js
server/test/installmentBillingReplicaSet.integration.test.js
server/test/helpers/req92DemoBrowser.mjs
server/test/req92WebsiteAudit.mjs
Docs/contracts/requirement-92-final-completion-audit.md
```

New evidence: `Reports/req-92-final-audit-*`. The browser helper adds only an
exact-port audit safeguard to resolve localhost to the verified IPv4 test frontend.
The new audit CLI reuses existing fictional profiles/browser helpers, redacts
credentials from diagnostics and does not create/approve requests directly in MongoDB.
Ignored runtime additions: `.req91-local/req92-audit.json`, `req92-manual.json`,
and updated owned-process metadata (previous metadata backed up). No password is
stored in source or reports. No `.env`, package, refund/cancellation or Req91
payment implementation file changed.

## Manual test now

The isolated backend is running on `127.0.0.1:5000` using the `req92-manual` profile.
Use **http://127.0.0.1:5173/login** to guarantee the audited frontend, or
http://localhost:5173 if it resolves to that instance. The automated browser used
the localhost URL pinned to this same loopback service. Other IPv6 listeners were
left untouched; do not use an unknown backend on localhost:5000.

Retrieve the fictional role passwords **only in your local terminal**:

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
(Get-Content '.req91-local/req92-manual.json' -Raw | ConvertFrom-Json).credentials |
    Where-Object { $_.email -like '*@test.local' } |
    Format-Table role,email,password -AutoSize
```

1. Log in as `req91.student@test.local` using that profile's locally displayed
   password. Its name is inherited from the reused fixtures, not a Req91 dependency.
2. Sidebar **Extra Hours** -> approved **800 EGP** request. It was already created
   by Advisor and approved by Coordinator in the normal browser interfaces.
3. Select **Pay Later**, confirm the choice, follow the deferred payment link.
4. Verify **800 EGP**, **DEMO-92-FIRST**, **2099-01-15**. Check the acknowledgment
   and confirm. Refresh: deferral must remain recorded and the amount outstanding.
5. Repeated confirmation cannot add another charge. No wallet/gateway checkout
   should open. Do not treat this as a paid receipt.

Ready request: http://127.0.0.1:5173/student/extra-hours/6af242f19dba03b3c74ec46c/payment-choice

The database, frontend and backend are already running. Do not rerun `prepare` over
an existing profile or modify a settled request back to pending. A fresh independent
test can use the existing launcher with a new profile name:

```powershell
node server/test/req91MockWebsite.mjs prepare req92-next
# Stop only the current isolated backend before starting the next one:
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1 -Service backend
node server/test/req91MockWebsite.mjs backend req92-next
# In another terminal, with installed Chrome:
$env:REQ92_DEMO_BROWSER_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node server/test/req92WebsiteAudit.mjs req92-next
```

Append `ready` to the audit command to stop after normal approval/payment-choice
visibility. For fresh database/frontend startup, reuse the documented loopback
replica-set runner and `req91MockWebsite.mjs frontend <profile>`; they never load
normal backend `.env` or select Atlas. After recreating MongoDB, prepare a new
profile; do not reuse configuration pointing to a discarded disposable database.

Safe stop of only the currently recorded owned processes:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1 -VerifyOnly
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1
```

The dry-run identity check passed. Processes started later in your own terminal
should be stopped there with Ctrl+C. No normal `.env` or shell-profile setting was
changed. All prior fictional profiles/data and report files remain preserved.

## Remaining gates

- Review and integrate these follow-up fixes; they are not yet in main.
- Resolve the unrelated five-test frontend harness failure in its own scope before
  treating the whole repository regression suite as green.
- University deployment still requires the authoritative installment source and
  approved selection/provisioning policy, reviewed indexes/transactions, billing
  ownership and explicit secure activation. Current activation rejects production
  and shared/Atlas URIs before constructing clients. Missing billing fails closed.
- Real Paymob verification belongs to Req91 and is **not a prerequisite for Req92**.
  No gateway credential or Req94 receipt integration was added to deferral.

Both original Req117 report SHA256 values remain unchanged:
`5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63` and
`903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`.
