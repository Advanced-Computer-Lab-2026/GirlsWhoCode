# Isolated local Wallet Payment — activated and browser verified

Branch: `feature/req-92-wallet-payment-final`. Protected Stripe baseline: `6ef1e73`.
The existing application on port 5000 was not stopped, reconfigured or queried.
No shared MongoDB connection or real student/wallet was used.

## Why Wallet was disabled

The shared Stripe runtime deliberately passes walletEnabled=false. The combined
payment route rejects wallet execution in that mode. This guard remains intact.
The normal isolated Pay Now runtime already supports wallet payment; no shared
runtime, route, frontend payment component, authentication, or Stripe changes
were needed to activate the isolated application.

## Isolation and activation

`server/test/walletLocalApp.mjs` is an operator-only launcher. It does not import
dotenv, read application .env files, or accept an application MongoDB URI.
Before writing, it requires all local ports to be unused, starts a new mongod
bound only to 127.0.0.1:27099 with a new temporary dbpath, and verifies server PID,
dbpath and bind address. It initializes replica set req92-isolated, verifies its
primary and the existing local guards, then requires an empty generated database.
It never reuses or stops another process or database.

Only after verification does it create synthetic accounts, catalogue, wallet,
approved requests, unique financial indexes and the fictional payment-scope
marker. No shared schema/index changes occur. Synthetic initial balance is 2000
EGP. Two requests are approved for 800 EGP: one for automated browser acceptance
and one left unpaid for the user's manual test. A third 3000 EGP request is for
insufficient-balance checks. Payment timing is not preconfirmed.

The child backend uses the unchanged normal server entry point with:

```text
NODE_ENV=test
HOST=127.0.0.1
PORT=5057
REQ91_LOCAL_PAY_NOW=enabled
REQ92_LOCAL_PAY_LATER=disabled
REQ92_DEMO_MODE=fictional-only
REQ92_DEMO_DATABASE=<new generated req92_demo_wallet_ database>
MONGO_URI=mongodb://127.0.0.1:27099/<generated database>?replicaSet=req92-isolated&directConnection=true
CLIENT_ORIGINS=http://127.0.0.1:5178
```

Shared flags, Stripe/Paymob credentials, inherited application MongoDB URI,
session secret, VITE settings and Node preload hooks are removed from the child
environment. A fresh session secret exists only in memory/the owned backend's
environment and is never printed or saved in reports. DOTENV_CONFIG_PATH points
to a nonexistent file in the new temporary directory. Parent environment,
existing credentials and tracked/ignored application .env files are unchanged.
The frontend child sets its API proxy to 5057 without loading client .env.

Observed running target:

- MongoDB: `req92_demo_wallet_14a49ae8a3d04d5bbb7d`, 127.0.0.1:27099,
  replica set req92-isolated, owned mongod PID 11680.
- Isolated backend: 127.0.0.1:5057, PID 17768.
- Isolated frontend: http://127.0.0.1:5178, PID 6892.
- Existing backend: port 5000, PID 9848, unchanged.
- Ignored nonsecret manifest:
  `.req91-local/req92_demo_wallet_14a49ae8a3d04d5bbb7d.json`.

## Actual browser acceptance

Installed Chrome ran headlessly with a newly created temporary profile. The test
used real UI login with a synthetic Advising Student, opened the approved request,
selected and confirmed PAY_NOW, followed Continue Pay Now, selected Wallet,
checked the displayed balance, clicked Pay with Wallet, refreshed PAID state,
opened the receipt, downloaded the authenticated PDF and visited My Wallet.

Result: PASS. Browser request `6af5d854eec2a2ee22f5af5e` is PAID/WALLET for
800 EGP. Exactly one wallet POST and zero gateway POSTs occurred. The authenticated
receipt endpoint returned an application/pdf body beginning %PDF-. Browser wallet
history showed the 800 EGP debit and balance 1200 EGP.

Independent post-browser reads reverified the owned PID/database/replica before
querying. They found one SUCCEEDED wallet ledger (800 EGP, balanceAfter=1200), one
INTERNAL_WALLET proof (80000 piasters, correct ledger reference), one PAID history
entry and zero gateway attempts. The manual request remains AWAITING_PAYMENT_CHOICE
with no payment choice, so the browser test did not consume the user's request.

## Start and manually test

The isolated app is running now; do not launch a second instance on these ports.
For a future fresh run, from the repository root:

```powershell
node server/test/walletLocalApp.mjs "--mongod-path=C:\Users\Gina Sherif\AppData\Local\Temp\gwc-req92-tools-d15c64b938174bc28afa80012ac4e878\mongod.exe" "--browser-path=C:\Program Files\Google\Chrome\Application\chrome.exe" --verify-browser
```

Use another already-approved installed mongod/Chromium path if those executables
move. Omit --verify-browser and --browser-path for manual-only startup. Each run
creates a fresh synthetic database/requests and prints their URLs. Keep the
terminal open; type stop then Enter or Ctrl+C to stop only the owned services.
Data, temporary profiles and logs are retained; no existing files are deleted.

1. Open http://127.0.0.1:5178/login.
2. Use synthetic student `req92-demo-student@student.guc.edu.eg`. Its synthetic
   fixture password is defined in server/test/fixtures/req92DemoFixture.js; no
   real/shared credentials are used or changed.
3. Open http://127.0.0.1:5178/student/extra-hours/6af5d854eec2a2ee22f5af5f/payment-choice.
4. Select Pay Now, confirm, then Continue Pay Now.
5. Verify approved amount 800 EGP and wallet balance 1200 EGP; choose Wallet and
   click Pay with Wallet once.
6. Expect PAID and payment verified, balance 400 EGP, and an available WALLET paid
   receipt. Refresh and visit My Wallet to verify the single new 800 EGP debit.

The separate insufficient-funds request is
`6af5d854eec2a2ee22f5af60` (3000 EGP). It must not debit the wallet.

## Verification and file scope

Reruns: 178 unit/mock/component tests passed, including 76 unchanged Stripe
regressions, plus 7 independent disposable-wallet transaction tests. Total 185
passed, zero failed/skipped. The real browser journey also passed separately.
Production build, targeted frontend/backend lint and git diff --check passed.
Initial parallel reruns hit approval-review timeouts; serial retries passed.

New files in this activation task:

- server/test/walletLocalApp.mjs
- server/test/helpers/walletLocalBrowser.mjs
- This activation guide.
- The ignored nonsecret runtime manifest named above.

Previously prepared wallet-only changes retained:

- server/src/services/extraHoursWalletPaymentService.js
- server/test/extraHoursWalletPayment.test.js
- server/test/runWalletReplicaSet.mjs
- Docs/contracts/requirement-92-wallet-payment-verification.md

Tracked diff against 6ef1e73 still contains only the wallet service and wallet
unit-test file. All protected Stripe files/tests, shared entry points, payment UI,
authentication/CSRF and confirmation implementations remain unchanged. Existing
untracked reports and deployment documents were not overwritten or deleted.

Shared activation remains out of scope: it needs separate approval for shared
integration and exact database/request/owner/term/amount/debit scope, read-only
schema/data/conflict checks, a coordinated deployment preserving Stripe gates,
and an explicitly authorized real browser wallet acceptance test. This isolated
success does not authorize or activate shared/production wallet payment.
