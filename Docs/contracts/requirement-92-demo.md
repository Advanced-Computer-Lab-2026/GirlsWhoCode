# Requirement 92 - fictional demo integration

Normal-application integration follow-up: [requirement-92-normal-application.md](requirement-92-normal-application.md) supersedes the older unmounted-route/demo-only limitations below. The NORMAL backend now mounts protected confirmation behind disabled-by-default local activation and verified isolation/provisioning/index/transaction checks. The NORMAL frontend uses server-confirmed readiness, without requiring demo mode. Current commands, results and changed files are in that runbook; historical results below are retained for context. Production/shared activation remains disabled.

Requirement 92's official source is server/evaluation/sources.json, requirement 92: confirmation creates an outstanding deferred charge linked to the next installment, activates approved hours/courses, and must not also charge wallet/gateway. The existing transaction, billing, choice and authorization services are reused.

## What works

The separate demo entry point mounts the real protected Pay Later confirmation router. The real frontend login, payment-choice and deferral pages work with it in Vite's explicit req92-demo development mode. Acknowledgement is required before confirmation. Confirmed charges persist across refresh, with exactly one charge, matching financial ledger/history and DEFERRED_TO_NEXT_INSTALLMENT status. The existing course/hour authorization policy accepts the committed request and rejects pending or rolled-back requests. No slot assignment, wallet debit or gateway call is performed.

Normal server/src/index.js is unchanged and does not mount the confirmation router. Normal frontend mode and every production build keep confirmation disabled even if an API response claims demo readiness. There is no production activation flag added here.

## Isolation and explicit activation

Both demo commands require NODE_ENV=development (test is accepted by automated tests), REQ92_DEMO_MODE=fictional-only and a REQ92_DEMO_DATABASE name matching req92_demo_[a-z0-9_]{1,40}. They do not load .env or accept any database URI. They connect only to 127.0.0.1:27099 on replica set req92-isolated. Before writes/activation they verify the actual default model connection, database name, primary/set name and server's exclusive loopback bind. The app requires the provisioning marker and verifies actual unique indexes before mounting confirmation.

The demo HTTP listener binds only to 127.0.0.1:5012. It rejects non-loopback peers and foreign Host headers, uses the existing password login/session rotation, active-account/Advising Student checks, CSRF/origin validation and ownership checks. Only explicitly registered fictional students/terms may access payment routes. Auth is limited to login/logout/me; password-reset/mail operations are not exposed. Sessions are ephemeral development sessions, not a production session deployment.

Vite req92-demo mode binds to loopback, proxies /api only to the local demo listener and overrides any VITE_API_URL with /api; it does not read environment files in that mode. Confirmation requires DEV=true, MODE=req92-demo, and server-confirmed eligible installment/readiness. A production build has DEV=false, including a build using the demo mode name.

## Explicit fictional installment provisioning

Use server/src/scripts/provisionReq92Demo.mjs with an explicit JSON manifest. An example is server/demo/req92-installments.example.json. Its placeholders deliberately fail validation until replaced with IDs of existing active fictional administrator/student accounts and an existing fictional academic term in the isolated local database. The command never creates accounts, changes passwords, reads/imports Atlas records or runs automatically during startup.

The manifest supplies fictional=true, the exact dataset/database name, existing administrator ID, owned student/term IDs, DEMO-prefixed installment identifiers, future due instants, EGP, safe-integer scheduledAmountPiasters and explicit extra-hours eligibility. The sample's EGP 2,000 installment figures and 2099 dates are fictional demo inputs, not university schedules. Change dates/references explicitly when needed; existing records are never silently moved forward or reopened.

Every created installment is marked with sourceSystem=REQ92-DEMO, dataset-specific sourceReference, demo.datasetId and demo.scheduledAmountPiasters. The dedicated database marker labels the environment fictional and lists allowed students/terms. Deferred charges/ledger records link to these owned demo installments/requests; no production/shared financial record is written. The scheduled amount is descriptive demo metadata, not a fabricated tuition ledger or an additional charge. The deferred amount always comes exclusively from ExtraHoursRequest.approvedTotalCost in EGP, converted to exact integer piasters; no client-supplied amount is accepted.

The entire manifest, existing identities/terms and collisions are validated before provisioning. Exact repeat runs leave rows unchanged. Different values or a collision with a non-demo row fail instead of overwriting. Unique student/reference and source/provenance indexes prevent duplicate installments. Concurrent provisioners cannot overwrite; a duplicate-key race asks the operator to rerun for exact verification. Closed rows stay closed. Posting-key/request unique indexes prevent duplicate charges. No original non-demo installment is updated or eligible through the demo billing scope.

## Proposed project selection policy

For the request's student and academic term, select the earliest OPEN EGP installment with acceptsExtraHours=true and dueAt greater than or equal to server time. Sort equal due instants by reference, then internal ID. Exclude overdue, closed, disabled, wrong-student and wrong-term records. Demo mode additionally requires the matching REQ92-DEMO dataset provenance. No eligible record means no posting. Calendar dates are displayed in Africa/Cairo; stored due instants are unchanged. This is a proposed fictional project policy, not an assertion about real university rules.

## Run an interactive local demo

1. Start a separately owned disposable replica set using the previously verified portable mongod binary, bound exclusively to 127.0.0.1 on port 27099, set name req92-isolated and a new temporary dbpath. Never reuse a shared database or install a Windows service. The owned-process test runner below starts/stops this environment automatically for automated demos; it does not leave an interactive server running.
2. Supply existing fictional accounts, a fictional term and an approved extra-hours request in a dedicated req92_demo_classroom local database. Do not reuse team Atlas, load the general seed's .env, reset accounts or copy records without a reviewed local fixture/import. The provisioner explicitly refuses missing accounts/terms. Automated tests create their own fictional environment before invoking it; those accounts/databases are removed afterward.
3. Copy the example manifest to an operator-controlled JSON file and replace its identity placeholders with IDs from that isolated fictional environment. Set these variables in the demo shell only:

```powershell
$env:NODE_ENV = 'development'
$env:REQ92_DEMO_MODE = 'fictional-only'
$env:REQ92_DEMO_DATABASE = 'req92_demo_classroom'
node server/src/scripts/provisionReq92Demo.mjs C:\path\to\fictional-installments.json
node server/src/scripts/startReq92Demo.mjs
```

4. In another shell, from the repository root:

```powershell
npm run dev --workspace=client -- --mode req92-demo --configLoader runner
```

5. Open the loopback URL printed by Vite. Log in normally using that existing fictional student's password. Open /student/extra-hours/REQUEST_ID/payment-choice, choose/confirm Pay Later, follow Review installment deferral, review amount/installment, acknowledge and confirm. Refresh to inspect the persisted outstanding charge. A repeated POST returns 409 and creates no extra charge.

No external activation approval is required for this explicitly requested local fictional demo. An interactive environment still needs its own local fictional accounts/term/request and explicit filled manifest. These inputs are not supplied by running production startup. Production activation remains outside this change and requires separate approval/deployment review.

## Automated real database and browser validation

From the root, using the already approved/checksum-verified portable binary and an installed Chrome/Chromium browser:

```powershell
$env:REQ92_MONGOD_PATH = 'C:\path\to\verified\mongod.exe'
$env:REQ92_DEMO_BROWSER_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node server/test/runReq92ReplicaSet.mjs
```

The runner refuses an occupied port, owns its process/dbpath, checks PID/dbpath before initializing its replica set, and stops only that process afterward. Test databases are random and owned. The provisioning CLI is executed twice against actual existing synthetic accounts. Browser automation uses installed Chromium's DevTools protocol, an isolated temporary profile and isolated Vite cache; it does not download a browser, weaken login, reuse a personal profile or use test-only login endpoints. Expected conflict/error responses are exercised deliberately. Without the browser path, that browser scenario is explicitly skipped, not reported as passed.

The suite covers real atomic posting, ledger/history/status, rollback, unique indexes, duplicate/concurrent requests, observed write-conflict retries, missing/invalid installments, exact approved amounts, immediate-payment conflicts, unchanged wallet, existing course/hour authorization, password login, CSRF/body protections and browser-confirmed persisted refresh. A browser shutdown reset and a competing Vite cache/startup failure were corrected in the test harness; final successful results are recorded below.

Validation results:

- Full backend: 687 passed, 0 failed, 2 opt-in database suites skipped; those suites execute separately below.
- Real MongoDB/demo/browser: 18 passed, 0 failed, 0 skipped (includes both enclosing tests).
- Full frontend: 148 passed, 0 failed.
- Normal production build with --configLoader runner: passed.
- Targeted frontend lint, targeted Node no-undef/no-unused-vars checks, syntax and whitespace checks: passed.
- Full frontend lint retains 10 errors/10 warnings in unchanged unrelated files; no unrelated lint fixes were made.

Both Requirement 117 reports are preserved with their original SHA-256 hashes. No shared Atlas connection, real financial obligation, wallet debit, gateway charge, production activation, commit, push, merge or PR is part of this work. Test databases are dropped and owned server/browser processes stopped. Logs and the previously verified portable download are retained.

## Files changed in this demo task

Modified:

- client/src/features/extra-hours-payment/DeferredPaymentPanel.jsx
- client/src/pages/ExtraHoursDeferredPaymentPage.jsx
- client/test/extraHoursDeferredPaymentIntegration.test.js
- client/vite.config.js
- server/src/models/StudentInstallment.js
- server/src/services/installmentBillingService.js
- server/test/runReq92ReplicaSet.mjs
- Docs/contracts/requirement-92-extra-hours-deferred-payment.md
- Docs/contracts/requirement-92-local-validation.md

Created:

- client/src/features/extra-hours-payment/req92DemoMode.js
- client/test/req92DemoMode.test.js
- server/demo/req92-installments.example.json
- server/src/demo/provisionReq92Demo.js
- server/src/demo/req92DemoApp.js
- server/src/demo/req92DemoConfig.js
- server/src/scripts/provisionReq92Demo.mjs
- server/src/scripts/startReq92Demo.mjs
- server/test/fixtures/req92DemoFixture.js
- server/test/helpers/req92DemoBrowser.mjs
- server/test/req92DemoConfig.test.js
- server/test/req92DemoReplicaSet.integration.test.js
- Docs/contracts/requirement-92-demo.md
