# Requirement 91: local mock payment website testing

Use the existing GirlsWhoCode React UI at **http://localhost:5173**. The isolated
backend binds **127.0.0.1:5000**. The Vite proxy handles API and test checkout paths
on the same browser origin, preserving the student's real authenticated session.
No Paymob account, credential, external payment call or real card is involved.

Checkout-link routing fix: `/test-provider` is now forwarded by ordinary Vite
development startup as well as the mock launcher. Previously a second frontend
on IPv6 localhost, started without mock flags, sent the stored checkout URL to
React's fallback and displayed "Page not found". The proxy targets the explicit
IPv4 backend; backend isolation/authentication still decides whether mock routes
exist. This does not enable mock payments in production. Vite normally reloads
this config automatically; otherwise restart only the frontend. Do not restart
the mock backend for this fix: its existing pending provider state is in memory.

To check an existing pending checkout without creating or completing a payment:

```powershell
$env:REQ92_DEMO_BROWSER_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node server/test/req91MockWebsite.mjs browser-checkout
```

This reads the stored URL from the verified local database, clicks that exact link
through the normal student UI, checks the completion button, and asserts the
pending attempt is unchanged. It never clicks the completion button.

## Historical fixture from the initial manual session

The original developer's `website` profile was prepared with these fictional
accounts and this request. The state below is the initial snapshot, not a current
payment-status claim; other reviewers should follow the fresh-session steps.

- Advisor: `req91.advisor@test.local`
- Coordinator: `req91.coordinator@test.local`
- Advising Student: `req91.student@test.local`
- Student number: `DEMO-92`; catalogue course: `DEMO92`; academic term: Winter 2098/2099.
- Request: http://localhost:5173/student/extra-hours/6af234818f632c152ca7385b/payment-choice
- Coordinator-approved amount: **800 EGP**; state: `AWAITING_PAYMENT_CHOICE`.
- No payment choice, gateway attempt or verified payment evidence exists for it.

Accounts, linked profiles, advisor relationship, catalogue, draft schedule,
wallet and fictional installment records reuse the existing test infrastructure.
The database started with zero requests. Chrome created and approved this request
through the actual Advisor and Coordinator interfaces, then checked both student
payment choices. A separate `smoke` profile completed payment so this request
remains available for manual testing.

## Retrieve credentials locally

Run this only in your local PowerShell terminal. Passwords are generated randomly
per account, hashed with bcrypt cost 12, and stored in the ignored local file.
They are not in source, reports or chat. Do not paste its contents into chat or Git.

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$req91Credentials = Get-Content -LiteralPath '.req91-local/website.json' -Raw | ConvertFrom-Json
$req91Credentials.credentials |
    Where-Object { $_.email -like '*@test.local' } |
    Format-Table role,email,password -AutoSize
Remove-Variable req91Credentials
```

The ordinary authentication model/login enforce GUC domains. Only these three
exact role-matched test addresses are additionally allowed when all explicit test
flags and the strict disposable URI match and Mongoose is connected to that exact
loopback database. Production, normal mode, disconnected/mismatched connections, other test
addresses, other roles and shared/remote URIs do not get this exception. Password,
active-account, profile, role, ownership, eligibility and approval checks remain.

## Manual success test

1. Open http://localhost:5173/login. If another account is signed in, log out first.
2. Sign in as the fictional Advising Student using the local password above.
3. Use the sidebar **Extra Hours**, then the approved request's payment choice.
   The ready URL above also opens it after login. Verify **800 EGP** and both
   **Pay Now** and **Pay Later**.
4. Select **Pay Now** and confirm. Follow the **Pay Now** link to payment details.
5. Select **Sandbox payment gateway**, enter a fictional international phone number
   such as `+201000000000`, and click **Start secure sandbox payment**.
6. Click **Continue secure sandbox checkout**. The test provider page explicitly
   says **LOCAL MOCK ONLY** and displays the server-owned amount.
7. Click **Complete fictional sandbox payment**. The normal React payment page
   must say **Payment verified. Approved hours are active.** with method/reference.
8. Refresh. The verified status persists. The same request cannot be paid twice;
   no second order, evidence record or activation history is created. No course
   slots are automatically assigned.

The provider page simulates hosted checkout only; it does not replace the React
application. Its completion actions require the owning student's real session
and CSRF token and are mounted only by the guarded test entry point. Signed
callbacks still pass the real HMAC adapter and authenticated mocked inquiry
before the existing transaction settlement code can activate approved hours.
Browser return parameters are never proof of payment.

## Failure, pending, cancellation and Pay Later

Use a fresh named profile for each independent outcome. Never edit a cancelled,
refunded, reserved or settled request back into an eligible state. Failed/processed
tokens are deliberately not reused and replacement orders are not automatically
created. Pending can resolve using the same fictional provider transaction ID;
the provider does not generate another capture for a duplicate submission.

To prepare a failure profile while the same disposable MongoDB process is running:

```powershell
node server/test/req91MockWebsite.mjs prepare failure
```

Stop only the mock backend terminal with Ctrl+C. If using the backend left running
by this task, stop its recorded process with the first command below. Then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1 -Service backend
node server/test/req91MockWebsite.mjs backend failure
```

The frontend can stay running. Retrieve passwords from `.req91-local/failure.json`
using the same credential-display command with that filename. Log out any old
browser session. Create and approve a new request manually as described below,
or automate the normal roles (requires installed Chrome):

```powershell
$env:REQ92_DEMO_BROWSER_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node server/test/req91MockWebsite.mjs browser-ready failure
```

Then choose Pay Now/gateway and click **Simulate failed payment**. React must show
`FAILED`, with no verified payment and no active authorization, including after
refresh. Do not attempt to reuse this request for a success test.

For other independent runs use new names, e.g. `pending`, `cancelled`, `later`,
with the corresponding `prepare`, `backend` and credential filename. On checkout:

- **Simulate pending payment** leaves settlement pending and hours inactive.
  To resolve it without restarting the backend, use browser Back to return to the
  local provider page and complete success. It resolves the same transaction ID;
  concurrent completion is accepted once and duplicate completion is rejected.
- **Simulate cancelled payment** submits a signed fictional void/cancellation.
  The existing reversal checks put the request under **Payment requires review**;
  hours stay inactive. It does not call or change the refund/cancellation workflow.
- For Pay Later, choose **Pay Later** on a fresh approved request, open its
  confirmation page, review the fictional installment, check the acknowledgment
  and confirm. The deferred charge activates hours without wallet/gateway debit.

For manual role creation: Advisor login -> Extra Hours -> New request -> select
`DEMO-92` -> choose Winter 2098/2099 -> select `DEMO92` -> submit. Log out.
Coordinator login -> Extra Hours -> open pending request -> enter a review note ->
Approve request. Log out. Student login -> Extra Hours -> payment choice.
Students cannot create requests or approve them.

## Exact startup commands for a fresh local session

**The default website/database/backend/frontend are already running after this
task. Do not start a second instance or rerun preparation over the existing file.**
The following is the reproducible fresh-session procedure. Use a new profile name
after stopping/recreating the disposable MongoDB process, for example `manual2`.
Existing profile files/databases are never overwritten, reset or silently reseeded.

Terminal 1, disposable MongoDB (leave open):

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$env:REQ92_MONGOD_PATH = "$env:TEMP\gwc-req92-tools-d15c64b938174bc28afa80012ac4e878\mongod.exe"
node server/test/runReq92ReplicaSet.mjs --serve-local
```

The runner refuses any existing port-27099 listener and verifies its owned MongoDB
PID, temporary dbpath, loopback binding and replica set before initialization.
It never loads `.env`, uses Atlas, reuses an unknown database server or downloads
software. If the approved binary is unavailable, supply an approved local mongod
path rather than using a shared database. Its temporary storage is retained.

Terminal 2, create a fresh profile once, then start the **normal backend** with the
mock adapter injected (leave open):

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
node server/test/req91MockWebsite.mjs prepare manual2
if ($LASTEXITCODE -ne 0) { throw 'Local preparation failed; do not start backend' }
node server/test/req91MockWebsite.mjs backend manual2
```

Terminal 3, existing React frontend (leave open):

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
node server/test/req91MockWebsite.mjs frontend manual2
```

Open **http://localhost:5173**. Read passwords from `.req91-local/manual2.json`.
The backend's explicit health URL is **http://127.0.0.1:5000/api/health**. Use the
website proxy rather than another service potentially listening on IPv6 port 5000.
The launchers do not edit normal `.env` files. They pass isolated child-process
configuration, reject inherited production mode, omit provider credentials and
preload hooks, and prevent Vite from loading a normal external API URL.

Optional Terminal 4, automate creation/approval only, leaving payment choices open:

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
$env:REQ92_DEMO_BROWSER_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node server/test/req91MockWebsite.mjs browser-ready manual2
node server/test/req91MockWebsite.mjs status manual2
```

`browser-pay <profile> SUCCEEDED|FAILED|PENDING|CANCELLED` automates a complete
new role workflow with the specified mock outcome. Use a fresh profile for each;
the script never repairs or repurposes previous requests. If using manual roles,
browser automation is optional and normal login requires no Chrome configuration.

## Stop and return to the normal environment

For the processes left running by this task, verify the recorded PID/creation-time/
command-line identities, then stop only those exact processes:

```powershell
Set-Location 'C:\Users\Gina Sherif\GirlsWhoCode-clean'
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1 -VerifyOnly
powershell -NoProfile -ExecutionPolicy Bypass -File server/test/stopReq91MockWebsite.ps1
```

The process lease is ignored local metadata, not credentials. Reused PIDs are
refused. It never kills an arbitrary port owner. For terminals you started yourself,
use Ctrl+C in backend/frontend, then type `stop` + Enter in the MongoDB terminal.
Mock provider state is deliberately process-local: do not expect a pending hosted
checkout to resume after restarting that backend. Keep the reservation intact and
use a fresh profile; never clear it to force a new order.

Close the test browser session or log out. Use a fresh terminal and the repository's
usual startup commands when you intentionally resume your normal environment.
No normal `.env` file, shell profile, shared database or real account was changed.
Retained `.req91-local` credentials/configs and temporary MongoDB data are disposable
but are not automatically deleted. Do not commit them or move them into Reports.

## Verification and limits

See `Reports/req-91-precommit-review.md` for actual test counts, source-file
inventory, remaining external dependencies and raw report filenames. Existing
Req91 fixes and both Req117 reports were preserved. No commit/push/merge/branch
switch, real payment or Atlas access was performed.

Passing mocks prove local workflow, authorization, callback verification,
transactions, idempotency and persistence against fictional data. They **do not
prove actual Paymob connectivity**. Real merchant sandbox credentials, hosted
checkout/response acceptance, public HTTPS callback/inquiry delivery, provider
single-capture/finality guarantees and deployment activation remain unverified.
