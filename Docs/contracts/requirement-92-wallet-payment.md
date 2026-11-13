# Requirement 92 Wallet Payment

Wallet Payment supports authenticated Advising Students paying an approved,
confirmed PAY_NOW extra-hours request from an existing wallet. Shared execution
is disabled by default and requires separate, documented activation approval.

## Payment flow and integrity

The existing payment-choice and Pay Now UI are reused. Payment timing confirmation
does not debit a wallet. The explicit Pay with Wallet action submits an empty body;
the server supplies the owner, approved amount, currency and financial references.

The wallet service validates the active request, confirmed payment choice, amount,
existing funds and absence of financial/gateway conflicts. Any existing gateway
attempt blocks wallet payment, including UNKNOWN, failed and expired attempts.
Conditional request claim and balance debit, ledger creation and independent
INTERNAL_WALLET evidence share one snapshot/majority transaction. Conflicts retry
or fail without a second debit. Insufficient funds and missing wallets fail closed;
the application does not automatically create or fund a wallet.

The existing receipt verifier checks the request, settled ledger and independent
proof before returning a paid receipt. Legacy history is not backfilled or treated
as new verification evidence. Completed payments and receipts remain available
when new wallet execution is disabled.

## Shared integration and Stripe preservation

The shared server has a wallet-specific runtime and dispatcher:

- Stripe provider, webhook signature verification, recovery and reconciliation
  remain unchanged. Its walletEnabled=false guard is retained. The activation
  wrapper now also supports independently approved all-eligible scope.
- Existing gateway attempts retain Stripe readiness handling. Gateway methods
  delegate to the existing runtime; unreserved all-eligible quotes can offer Wallet.
- Other owned requests can read wallet readiness through the existing
  GET /api/extra-hours-payments/:requestId/immediate-payment contract.
- POST /api/extra-hours-payments/:requestId/wallet-payment remains protected by
  authenticated role/ownership checks, CSRF and strict request validation.
- GET /api/wallets/me and authenticated receipt routes are unchanged.
- Local/isolated activation retains its existing runtime and guards.

## Shared activation configuration

No shared activation is included in this change. These settings must be supplied
only through an approved deployment process; never commit credentials, private
hostnames, real request identifiers, approval records or financial snapshots.

| Setting | Meaning |
| --- | --- |
| REQ92_SHARED_WALLET | Unset/disabled by default; enabled only after separate approval |
| REQ92_SHARED_WALLET_EXPECTED_HOST | Exact privately approved Atlas hostname |
| REQ92_SHARED_WALLET_EXPECTED_DATABASE | Exact privately approved evaluation database |
| REQ92_SHARED_WALLET_APPROVAL_REFERENCE | Independently documented wallet approval reference |
| REQ92_SHARED_WALLET_SCOPE | requests (default) or explicitly approved all-eligible scope |
| REQ92_SHARED_WALLET_REQUEST_IDS | Required JSON ObjectId array in requests mode; omit entirely in all-eligible mode |

Existing private connection/session credentials and all Stripe/Pay Later settings
must be retained. Shared wallet mode rejects production, isolated/shared mode
combinations, unsafe TLS, target mismatches, duplicate/invalid request identifiers
and overlap with Stripe's request scope in request-list mode. Finite Stripe
allowlists remain excluded from Wallet. A reference string is an operator
attestation, not approval evidence by itself.

Enabled startup verifies connection identity, existing indexes and read permissions
using a snapshot transaction. Request-list mode additionally validates each listed
request. It performs no collection/index provisioning, account creation, funding,
history repair or payment. Missing prerequisites refuse startup. Previously paid
wallet scope can restart only with valid existing settlement evidence.

Request-list activation requires separate approval for the exact requests, owners,
terms and amounts. All-eligible activation requires separate approval for the full
eligible Advising Student population, including future eligible requests. A prior
single-request approval does not authorize the broad scope.

All-eligible mode is dynamic: active student account, active Advising Student
enrollment, request ownership, valid term, approved confirmed PAY_NOW, pending
unreserved state, sufficient existing wallet funds, and no gateway or financial
history/evidence conflicts. Owner/account/term and conflict checks occur inside
the debit transaction, not just at startup. Newly approved requests do not need
allowlist edits or a restart. Missing wallets remain unavailable; none are funded
or created automatically. Paid, deferred, withdrawn and review-held requests stay
blocked. In request-list Stripe mode its allowlist remains excluded.
In independently approved all-eligible Stripe mode, an unreserved eligible request
can offer both methods. Every existing gateway attempt prevents a wallet payment.
All-student activation does not permit switching a reserved Stripe request to wallet.

Combined all-eligible operation additionally requires
REQ91_SHARED_STRIPE_SCOPE=all-eligible, no REQ91_SHARED_REQUEST_IDS, and the
independently approved Stripe target/account/reference settings. Stripe retains
its walletEnabled=false guard; the dispatcher combines matching read-only quotes
and delegates wallet execution to the independently gated wallet runtime. Stripe
provider, Checkout creation, signature verification, reconciliation and financial
settlement logic are unchanged. Neither method is enabled by default. Keep launch
settings in a private ignored local launcher loading credentials from the existing
private environment; do not commit deployment targets, approval records or secrets.

For a future approved all-student deployment, retain the privately approved target
and independent approval settings, choose REQ92_SHARED_WALLET_SCOPE=all-eligible,
and omit REQ92_SHARED_WALLET_REQUEST_IDS. Do not set the execution flag until
separate activation approval. Verify current balances, indexes, account mapping
and payment conflicts; then coordinate an approved deployment. Authorize actual
wallet use separately from implementation/readiness review.

Rollback disables REQ92_SHARED_WALLET and uses an approved coordinated restart,
retaining all existing Stripe settings. Do not reset requests, delete evidence,
restore old balances or reverse committed payments as an activation rollback.

## Isolated local application

## Reproducing combined local activation after cloning

This example documents the working all-eligible launch configuration without
including any private target, approval record, account identifier or credential.
Execution remains disabled on an ordinary clone. Use only an independently
approved evaluation environment; production mode is intentionally refused.

1. Install dependencies with `npm ci` from the repository root. Supply the existing
   private `server/.env` through your approved secret-management process. It must
   provide `MONGO_URI` for the approved Atlas database, `SESSION_SECRET` (at least
   32 characters), and the Stripe Sandbox key, account ID and webhook signing
   secret described in `server/.env.example`. Never copy those values into Git.
2. Confirm authenticated database connectivity, replica-set transaction support,
   and the required existing indexes: unique wallet studentId; unique payment
   evidence requestId, recordId and transactionKey; unique gateway attempt
   requestId and the existing partial unique providerOrderId index. Startup
   verifies these without provisioning them. Do not seed or migrate a shared
   database as part of activation.
3. In a separate terminal, run the Stripe CLI listener authenticated to the same
   approved Sandbox account:

   ```powershell
   stripe listen --all-snapshot --forward-to http://127.0.0.1:5000/api/extra-hours-payments/stripe/webhook
   ```

   Its signing secret must match the private backend configuration. Keep the
   listener running. Do not publish its output or replay payment events.
4. In a new PowerShell terminal at the repository root, replace the placeholders
   below privately with the approved target and two distinct documented approval
   references. These are shell variables, not changes to the tracked environment
   template. Use only when port 5000 is free; do not stop another server.

   ```powershell
   $env:REQ91_LOCAL_PAY_NOW='disabled'
   $env:REQ92_LOCAL_PAY_LATER='disabled'
   $env:REQ91_SHARED_STRIPE='enabled'
   $env:REQ91_SHARED_PROJECT='acl-fictional-project'
   $env:REQ91_SHARED_STRIPE_SCOPE='all-eligible'
   $env:REQ91_SHARED_APPROVAL_REFERENCE='<documented-stripe-approval>'
   $env:REQ91_SHARED_EXPECTED_HOST='<approved-atlas-host.mongodb.net>'
   $env:REQ91_SHARED_EXPECTED_DATABASE='<approved-database>'
   $env:REQ91_SHARED_REQUEST_IDS=$null
   $env:REQ91_STRIPE_MODE='test'
   $env:STRIPE_RETURN_ORIGIN='http://localhost:5173'
   $env:REQ92_SHARED_WALLET='enabled'
   $env:REQ92_SHARED_WALLET_SCOPE='all-eligible'
   $env:REQ92_SHARED_WALLET_APPROVAL_REFERENCE='<documented-wallet-approval>'
   $env:REQ92_SHARED_WALLET_EXPECTED_HOST=$env:REQ91_SHARED_EXPECTED_HOST
   $env:REQ92_SHARED_WALLET_EXPECTED_DATABASE=$env:REQ91_SHARED_EXPECTED_DATABASE
   $env:REQ92_SHARED_WALLET_REQUEST_IDS=$null
   $env:PORT='5000'
   Set-Location server
   node src/index.js
   ```

   The unfilled example must not be run; its placeholders fail configuration
   validation. Both expected targets must exactly match the private MONGO_URI.
   Retain any separately approved Pay Later configuration unchanged. Save any
   filled-in launcher only in the ignored `.req91-local` directory. Retain this
   configuration for future approved restarts; ordinary startup does not inherit
   variables from a terminal that has closed.
5. Start the existing frontend separately with `npm run dev-client` from the root.
   Check `http://localhost:5000/api/health` and the proxied
   `http://localhost:5173/api/health`. Sign in normally as an eligible Advising
   Student, open an approved confirmed PAY_NOW request and inspect both payment
   choices. Stripe should be configured; Wallet requires sufficient existing
   funds and no gateway/financial reservation. Do not use a real payment as a
   health check. A user-authorized completed payment must show verified PAID
   status, the correct method/amount and a downloadable receipt.

All-eligible scopes cover future eligible requests without request-ID updates.
The local launcher, credentials, actual target, approvals and signing secret remain
local-only. No real students, balances or financial records are included here.

## Isolated local application

The wallet-only launcher starts a new loopback replica set and the normal app on
separate local ports. It checks port availability, process PID, owned dbpath,
replica identity and an empty generated database before synthetic writes. It
does not load application .env files or accept an application database URI.
Shared/Stripe credentials are excluded from the child application's environment.
The session secret is generated in memory and is not printed or saved in reports.

```powershell
node server/test/walletLocalApp.mjs "--mongod-path=<approved installed mongod executable>" "--browser-path=<installed Chromium executable>" --verify-browser
```

Default isolated ports are database 27099, backend 5057 and frontend 5178. If any
required port is occupied, the launcher refuses rather than reusing/stopping an
existing service. Omit --verify-browser and --browser-path for manual-only use.
Each run creates new synthetic accounts and requests, prints their local URLs,
and writes a nonsecret manifest under the already ignored .req91-local directory.
Synthetic login details come from the existing test fixture, not real accounts.
Type stop and Enter or Ctrl+C in the launcher's terminal to stop only its owned
services. Temporary data/logs are retained; existing files are not removed.

The browser verifier uses an installed Chromium browser with a fresh temporary
profile. It exercises UI login, Pay Now selection/confirmation, wallet payment,
PAID persistence, wallet history, receipt view and authenticated PDF download.
It asserts exactly one wallet submission and zero gateway submissions.

## Automated verification

From the repository root:

```powershell
node --test server/test/req92SharedWallet.test.js server/test/extraHoursWalletPayment.test.js server/test/req91SharedStripeConfig.test.js server/test/req92SharedProjectConfig.test.js server/test/stripeCheckoutProvider.test.js server/test/stripeHostedPayment.test.js server/test/stripeWebhookRoutes.test.js server/test/req91RejectedCheckoutRecovery.test.js server/test/extraHoursConfirmationWiring.test.js client/test/extraHoursImmediatePaymentPage.test.js client/test/extraHoursPaymentChoice.test.js
node --test server/test/sharedPayNowEligibility.test.js
node server/test/runWalletReplicaSet.mjs "--mongod-path=<approved installed mongod executable>"
npm run build --workspace=client
git diff --check
```

The verified result is 216 mock/unit/component/HTTP tests plus 12 disposable
replica-set tests: 228 passed, zero failed/skipped. This includes 76 unchanged
Stripe regressions. The tests cover authorization, CSRF, default-off execution,
independent scopes, duplicate and concurrent payments, cross-request overspending,
rollback, gateway conflicts, exact-balance payment to zero and paid-scope restart.
The normal application entry point is tested with a real synthetic login. Wallet
versus mocked Stripe races cannot create two settlements. Stripe APIs are mocked;
financial integration writes use only verified runner-owned disposable databases.
Targeted lint and production build passed. The isolated browser journey also
passed; no shared-account wallet payment was executed by the agent. Combined
all-eligible tests verify both readiness choices, wallet-paid and gateway-paid
receipts, reserved-attempt conflicts and unchanged Stripe runtime wallet denial.
