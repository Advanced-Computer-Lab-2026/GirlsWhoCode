# Requirement 92 - normal GirlsWhoCode local integration

This follow-up supersedes the earlier unmounted-route/demo-only limitations. The normal server/src/index.js and normal frontend now support Pay Later. No additional application server was created. The existing authenticated router, exact-EGP transactional deferral service, billing adapter, ledger/history writes and course/hour authorization policy are reused.

## Activation and financial safeguards

REQ92_LOCAL_PAY_LATER defaults to disabled. The normal protected POST /api/extra-hours-payments/:requestId/deferral is mounted, but its execution service returns 503 DEFERRAL_DISABLED until activation has passed. Existing session/account/Advising Student checks, ownership, CSRF/origin checks and strict empty-body/query validation remain in force. The normal eligibility endpoint returns confirmationEnabled=false and a disabled explanation when off. The normal frontend requires explicit server activation, READY status and an available installment; a frontend environment variable cannot authorize posting.

Before Mongoose or the session store can connect in enabled mode, configuration must identify a non-production, fictional-only, named req92_demo_ database at exactly 127.0.0.1:27099, replica set req92-isolated, directConnection=true, with no credentials or extra URI options. Remote/shared targets, wrong databases/ports, missing settings and production runtime are refused; there is no Atlas fallback.

Before listening, activation verifies the actual model connection, primary/replica-set identity, exclusive loopback bind, fictional provisioning marker, at least one valid upcoming marked installment and complete non-partial unique indexes. It runs and commits an actual snapshot read transaction against the marker to verify transaction support without creating a charge. Enabled mode binds the normal backend to 127.0.0.1 and rejects foreign Host/peer addresses. Each read/confirmation rechecks fictional student/term scope. Actual posting rechecks all request, installment and transaction conditions. There is no automatic provisioning at startup.

The amount comes only from approvedTotalCost, in exact EGP converted to integer piasters. The request claim/history, outstanding deferred charge and matching financial record commit in the existing single MongoDB transaction. The status changes to DEFERRED_TO_NEXT_INSTALLMENT only with a committed posting. Duplicate submissions return 409 and create no second charge. Concurrent confirmations contend on request/installment writes; the existing retriable transaction handles conflicts. Existing authorization consumes the committed status and course/hour limits. No wallet debit, gateway operation or automatic slot assignment is added.

The existing provisioning command is retained. It accepts only explicit selected fictional accounts/terms, future due dates, DEMO-prefixed identifiers, EGP amounts and dataset provenance, preserves exact repeats and refuses conflicting/non-demo overwrites. Proposed selection policy remains earliest owned, same-term OPEN EGP extra-hours-accepting installment with dueAt >= server time; reference then ID breaks ties. Local activation scopes lookup/posting/read-back to the matching marked fictional dataset.

## Exact PowerShell run commands

Use three terminals. Run from this repository. Do not start the normal backend before provisioning a new empty fixture database.

### Terminal 1 - owned local MongoDB, no application or tests

The binary below is the already downloaded official portable MongoDB executable. The complete archive was previously verified against MongoDB's published SHA-256. Check the retained executable hash again before running it. This installs no service/system software, refuses any existing listener on port 27099, creates its own temporary dbpath, binds only loopback, verifies PID/dbpath, initializes the replica set and waits for primary election. No mongosh or Docker is needed.

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$env:REQ92_MONGOD_PATH = 'C:\Users\GINASH~1\AppData\Local\Temp\gwc-req92-tools-d15c64b938174bc28afa80012ac4e878\mongod.exe'
if ((Get-FileHash -LiteralPath $env:REQ92_MONGOD_PATH -Algorithm SHA256).Hash -ne 'A8DD02ACE2F649FF6CFD0B3EE3C6081B9E93B57FE5FC1719BA02252BCA132111') { throw 'MongoDB executable verification failed' }
node server/test/runReq92ReplicaSet.mjs --serve-local
```

Leave this terminal open. Type stop then Enter to stop its owned MongoDB process. Ctrl+C also stops it. The printed dbpath/log is retained; a new launcher invocation uses a new disposable directory, so restarting this launcher starts a fresh local environment. Backend/frontend restarts and browser refreshes preserve data while this MongoDB process stays running. Do not substitute a shared server if startup fails.

### Terminal 2 - explicit local configuration, selected data, normal backend

Set these variables in this shell; no .env or secret file is written:

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$env:NODE_ENV = 'development'
$env:REQ92_LOCAL_PAY_LATER = 'enabled'
$env:REQ92_DEMO_MODE = 'fictional-only'
$env:REQ92_DEMO_DATABASE = 'req92_demo_classroom'
$env:MONGO_URI = 'mongodb://127.0.0.1:27099/req92_demo_classroom?replicaSet=req92-isolated&directConnection=true'
$env:PORT = '5000'
$env:CLIENT_ORIGINS = 'http://127.0.0.1:5173'
$req92SecretBytes = New-Object byte[] 48
$req92Rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$req92Rng.GetBytes($req92SecretBytes)
$req92Rng.Dispose()
$env:SESSION_SECRET = [Convert]::ToBase64String($req92SecretBytes)
```

For a fresh isolated database, this optional explicit command reuses the ALREADY COMMITTED accounts/credentials in server/test/fixtures/req92DemoFixture.js. It creates those fictional identities, a fictional term/course, an approved extra-hours request and initial fictional wallet fixture, then writes an installment manifest containing IDs and amounts only. It creates no deferred charge, does not provision installments automatically and invents no new password. It refuses a nonempty database or existing output file rather than resetting/overwriting records.

```powershell
$req92Manifest = Join-Path $env:TEMP ('gwc-req92-selected-' + [guid]::NewGuid().ToString('N') + '.json')
$req92Json = node server/src/scripts/prepareReq92LocalFixtures.mjs $req92Manifest
if ($LASTEXITCODE -ne 0) { throw 'Local fixture preparation failed; do not continue' }
$req92Setup = $req92Json | ConvertFrom-Json
node server/src/scripts/provisionReq92Demo.mjs $req92Manifest
if ($LASTEXITCODE -ne 0) { throw 'Installment provisioning failed; do not continue' }
$req92Setup.studentEmail
$req92ChoiceUrl = 'http://127.0.0.1:5173/student/extra-hours/' + $req92Setup.requestId + '/payment-choice'
$req92ChoiceUrl
Select-String -LiteralPath server/test/fixtures/req92DemoFixture.js -SimpleMatch 'const password ='
npm run start --workspace=server
```

The Select-String command reads the existing fictional fixture password from its existing source; no newly invented credential is supplied here. Log in with the printed existing fixture email and that fixture password. Credentials are not written into the manifest or a new credential file.

If the isolated database ALREADY has your selected fictional accounts/term/approved request, skip prepareReq92LocalFixtures entirely. Use your known account password, fill the existing server/demo/req92-installments.example.json template with those local IDs in a separate operator-controlled manifest, then run:

```powershell
node server/src/scripts/provisionReq92Demo.mjs 'C:\path\to\selected-fictional-installments.json'
if ($LASTEXITCODE -ne 0) { throw 'Provisioning failed' }
npm run start --workspace=server
```

Do not copy accounts from team Atlas as part of these commands. Repeated provisioning with identical supplied facts leaves rows unchanged; mismatches fail. The existing source must already identify fictional records in this isolated database. The setup command cannot overwrite any existing account or installment. An existing approved request is required; runtime confirmation never fabricates Coordinator approval.

### Terminal 3 - NORMAL frontend, no demo mode

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$env:VITE_API_URL = '/api'
npm run dev --workspace=client -- --host 127.0.0.1 --port 5173 --strictPort --configLoader runner
```

Open http://127.0.0.1:5173/login, log in with the existing fictional credentials, then open the printed payment-choice URL. Select and confirm Pay Later, follow Review installment deferral, review approved EGP cost/reference/date, acknowledge, and confirm. The page rereads the authoritative charge and updated request status after success. Refresh should keep the recorded outstanding amount and hide repeat confirmation. A duplicate POST returns 409 with no additional charge. The amount remains due, not paid.

There is no --mode req92-demo here and no separate demo server. With the server flag omitted/disabled, the normal UI explains disabled confirmation and POST cannot execute. To stop, stop backend/frontend normally, then type stop in Terminal 1. Never point this activation at shared Atlas.

## Validation and current limits

Real tests spawn the actual normal src/index.js, using the normal Mongo-backed session store/authentication and the normal frontend development mode. They verify disabled startup/submission, rejected remote configuration, missing provisioning, missing unique indexes, actual transaction probe, login, choice, amount/ownership rejection, concurrent/duplicate posts, ledger/history/status, missing installments, immediate reservations, persisted refresh and browser confirmation. The existing real transaction suite retains rollback/write-conflict coverage. Course/hour authorization is checked against the persisted request with the existing consumer policy. No slots are automatically assigned; subsequent manual scheduling is its existing separate workflow.

The explicit preparation CLI is tested on its own empty owned database and refuses a second preparation attempt without changing accounts. Its manifest has no password. The MongoDB-only --serve-local lifecycle was smoke-tested: it starts and stops its owned instance without running any suites/application.

Validation results: 26 real MongoDB/demo/normal-app tests passed, zero skipped; full backend 688 passed with three opt-in database suites skipped and run separately; frontend 149 passed; normal production build passed. Targeted lint, syntax and whitespace checks are recorded with the final task results. Full frontend lint has pre-existing unrelated errors; no unrelated fixes are part of this task.

This is functional local integration. Shared-environment activation is deliberately unsupported by this flag: remote/shared database URIs and production runtime fail closed. A future separately approved shared rollout needs reviewed fictional-data provisioning scope, billing policy/source ownership, index deployment, production-equivalent session/CSRF/security configuration and explicit authorization to implement deployment activation. No shared connection/write or real financial obligation occurred in this task. Both Requirement 117 reports remain unchanged and unstaged. No commit/push/merge/PR is authorized or performed.

## Files changed in this follow-up

- server/src/index.js
- server/src/services/req92LocalActivation.js
- server/src/scripts/prepareReq92LocalFixtures.mjs
- server/src/routes/extraHoursDeferralConfirmationRoutes.js
- server/test/req92LocalActivation.test.js
- server/test/req92NormalAppReplicaSet.integration.test.js
- server/test/extraHoursDeferralEligibility.test.js
- server/test/extraHoursDeferralService.test.js
- server/test/fixtures/req92DemoFixture.js
- server/test/helpers/req92DemoBrowser.mjs
- server/test/runReq92ReplicaSet.mjs
- client/src/features/extra-hours-payment/req92DemoMode.js
- client/src/features/extra-hours-payment/DeferralConfirmationForm.jsx
- client/src/pages/ExtraHoursDeferredPaymentPage.jsx
- client/test/req92DemoMode.test.js
- client/vite.config.js
- Docs/contracts/requirement-92-demo.md
- Docs/contracts/requirement-92-extra-hours-deferred-payment.md
- Docs/contracts/requirement-92-local-validation.md
- Docs/contracts/requirement-92-normal-application.md
