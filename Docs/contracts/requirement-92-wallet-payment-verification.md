# Wallet Payment verification — Stripe baseline preserved

Branch: `feature/req-92-wallet-payment-final`.
Protected baseline: `6ef1e73`, verified as an ancestor of HEAD.
No shared database connection, activation, real debit, wallet funding, application
environment change, credential change, Git commit/push/merge or PR was performed.

## Existing implementation and integration

StudentWalletPage uses getMyWallet -> GET /api/wallets/me -> active session/student
checks -> walletService for the owning Advising Student's balance and wallet-only
transaction history. That read-only route is already mounted.

PaymentChoicePage saves PAY_NOW timing without charging. Its Continue Pay Now link
opens ExtraHoursImmediatePaymentPage. Selecting Wallet and explicitly clicking
Pay with Wallet calls POST /api/extra-hours-payments/:id/wallet-payment through
the existing combined runtime router. The wallet service validates ownership,
approval, confirmed timing, amount, unreserved request, conflicting financial
operations and sufficient funds before transactionally claiming, debiting and
creating one ledger and independent evidence. Success is re-read rather than
inferred solely from a successful POST.

This frontend/backend integration already exists in the isolated payment runtime.
The shared Stripe runtime intentionally sets walletEnabled=false and rejects
wallet execution. That is an authorization boundary, not missing implementation.
It remains unchanged. No standalone wallet router was mounted around that guard.

## Wallet-specific gap and minimal fix

Normal gateway attempts reserve PAYMENT_GATEWAY and a pending ledger, both of
which already block wallet payment. The wallet service did not independently
query gateway attempts. An inconsistent UNKNOWN/PENDING attempt with missing
reservation marker and ledger could therefore evade its existing checks.

The wallet-only adapter now reads any gateway attempt for the request on the
same transaction session. Any such attempt blocks wallet execution before the
wallet read, request claim, debit or evidence/ledger creation. It does not change
or reconcile the gateway attempt. Failed/cancelled/expired gateway attempts also
remain blocked: those states do not independently authorize a payment-method
switch. Stripe service, runtime, routes, configuration and tests are untouched.

## Files changed or created for this task

- Modified `server/src/services/extraHoursWalletPaymentService.js`: independent
  gateway-attempt conflict read/check in the wallet-only execution path.
- Modified `server/test/extraHoursWalletPayment.test.js`: seven gateway-state
  regression cases and transaction-session/adapter assertions.
- Created `server/test/runWalletReplicaSet.mjs`: wallet-only disposable integration
  runner and real HTTP/transaction tests. It uses no dotenv or application URI,
  and changes no environment variables. It verifies its spawned mongod's PID and
  dbpath before replica initialization, uses an independent ephemeral loopback
  port and generated database, and retains temporary logs/directories.
- Created this verification document.

Existing untracked reports and deployment files were preserved. Final tracked
diff against 6ef1e73 lists only the wallet service and its wallet unit-test file;
all other tracked files match the protected baseline, including Stripe-specific
tests and shared payment entry points/components.

## Verification

Combined mock/unit/component/HTTP suite: 178 passed, zero failed/skipped.
This includes 73 wallet tests, 29 existing immediate-payment/payment-choice
frontend tests, and 76 unchanged Stripe/confirmation/recovery regression tests.

Dedicated wallet replica-set runner: 7 passed (parent plus six scenarios), zero
failed/skipped. It verifies protected HTTP payment and wallet history, CSRF,
correct debit/ledger/independent proof, duplicate prevention, same-request races,
cross-request wallet overspending prevention, insufficient funds, foreign
ownership, inconsistent pending/UNKNOWN gateway conflicts, and rollback after
request/debit/ledger/evidence writes. Stripe objects in these tests are synthetic
database fixtures; no Stripe SDK/API is used by the wallet integration runner.

All 76 unchanged Stripe regressions also passed in a separate per-file rerun.
Earlier attempts to repeat them with subprocess escalation hit automatic-review
timeouts. Per-file --test-isolation=none runs passed with normal permissions and
fresh Node processes, avoiding both test-worker spawning and cross-file mocks.

Total distinct tests: 185 passed, zero failed/skipped. Client production build,
targeted frontend lint, targeted backend/test lint and git diff --check passed.
Initial lint invocations used the wrong ESLint install location, then lacked the
Node structuredClone global; corrected lint commands passed without source changes.

Commands from repository root:

```powershell
node --test server/test/extraHoursWalletPayment.test.js server/test/req91SharedStripeConfig.test.js server/test/stripeCheckoutProvider.test.js server/test/stripeHostedPayment.test.js server/test/stripeWebhookRoutes.test.js server/test/req91RejectedCheckoutRecovery.test.js server/test/extraHoursConfirmationWiring.test.js client/test/extraHoursImmediatePaymentPage.test.js client/test/extraHoursPaymentChoice.test.js
node server/test/runWalletReplicaSet.mjs "--mongod-path=<existing approved portable mongod executable>"
npm run build --workspace=client
node client/node_modules/eslint/bin/eslint.js --no-config-lookup --rule 'no-unused-vars: [error, {args: none}]' --rule 'no-undef:error' --global process --global console --global Buffer --global fetch --global setTimeout --global URL --global structuredClone server/src/services/extraHoursWalletPaymentService.js server/test/extraHoursWalletPayment.test.js server/test/runWalletReplicaSet.mjs
git diff --check
git diff --name-only 6ef1e73
```

Frontend lint (from client/):

```powershell
node node_modules/eslint/bin/eslint.js src/pages/StudentWalletPage.jsx src/api/wallets.js src/pages/ExtraHoursPaymentChoicePage.jsx src/pages/ExtraHoursImmediatePaymentPage.jsx
```

## Activation remains out of scope

This verifies wallet behavior with synthetic data; it does not authorize shared
wallet execution or demonstrate real shared-student payment. Before any future
shared activation: obtain approval for shared entry-point/integration changes,
then separately authorize exact database/request/student/term/amount and debit
scope. Verify schema/indexes, existing request/gateway/ledger/evidence state and
wallet funding read-only; do not seed shared balances. Coordinate any backend
restart while preserving the protected Stripe runtime and independent gates.
Actual authenticated browser acceptance and a single approved wallet debit would
then need their own authorization and post-payment verification. No such actions
were performed here.
