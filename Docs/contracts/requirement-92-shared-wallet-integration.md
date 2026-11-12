# Shared Wallet Payment integration — prepared, execution NOT ACTIVATED

Branch: feature/req-92-wallet-payment-final. Protected Stripe baseline: 6ef1e73.
This implements the user's independently gated integration request. It does not
authorize shared wallet activation, funding, seeding, migrations or a real debit.
No shared backend restart, shared environment edit or shared financial mutation
was performed. Existing untracked reports/deployment documents are retained.

## Successful authenticated read-only preflight

Target: cluster0.8p1giqu.mongodb.net / acl_eval_sprint1, mongodb+srv with TLS not
disabled. A retry succeeded without changing DNS, credentials or configuration.
Snapshot reads and index inspection completed; no student identities were printed.

| Check | Result |
| --- | --- |
| Student records / active Advising Students with active student users | 43 / 24 |
| Student records with missing User links | 0 |
| Existing wallets | 22 |
| Duplicate wallet owners / orphan wallets / invalid monetary balances | 0 / 0 / 0 |
| Wallets with zero / positive balance | 17 / 5 |
| Active Advising Students without a wallet | 2 |
| Eligible confirmed, unreserved PAY_NOW requests without conflicts | 5 |
| Eligible requests covered by an existing wallet balance | 1 |
| Gateway attempts | 1, SUCCEEDED, linked ledger present |
| Financial records | 19; these include different financial record types |
| Payment evidence | 1 STRIPE proof, unblocked, linked ledger present |

Required existing indexes match: unique studentwallets.studentId; unique attempt
requestId; unique attempt providerOrderId with the exact string partial filter;
unique evidence requestId, recordId and transactionKey, without sparse/partial
filters on those evidence indexes. No provisioning is needed for this flow based
on this snapshot. Future deployment must reverify instead of assuming data/indexes
are unchanged. Missing wallets are not created, funded or repaired. Wallet-method
history exists, but legacy records are not backfilled with fabricated evidence.

## Runtime behavior

The existing Stripe runtime and walletEnabled=false guard remain unchanged.
The webhook router still resolves the original req91Runtime directly.

New sharedWalletPaymentDispatch extends the existing immediate-payment router:

- Stripe-allowlisted requests and existing gateway attempts retain the original
  Stripe readiness path. Initiation and reconciliation always call the original
  Stripe runtime. No Stripe provider/configuration or request scope is changed.
- Other owned requests can read wallet readiness using the existing authenticated
  GET /api/extra-hours-payments/:requestId/immediate-payment response contract.
- Wallet POSTs use an independently gated runtime, except Stripe-allowlisted
  requests, which retain their original wallet-disabled behavior.
- GET /api/wallets/me and receipt routes are unchanged. No new frontend path or
  component is required. After an approved deployment restart, existing active
  Advising Student accounts can read their own readiness/balance while wallet
  execution remains disabled. This running shared backend has not been restarted.
- Isolated/local modes retain their existing runtime instead of this dispatcher.

Execution defaults disabled when REQ92_SHARED_WALLET is unset or disabled.
The read-only response then has walletEnabled=false and POST wallet-payment
returns 503 WALLET_DISABLED. Authentication, Advising Student authorization, owner
scoping, strict validation and CSRF remain in the existing router/middleware.

## Exact future activation settings — approval required first

Do not execute this example as part of preparation. Keep existing private
MONGO_URI, SESSION_SECRET, Stripe flags/credentials/account/allowlist, Req92 Pay
Later settings and import settings unchanged. Both existing local payment flags
must be disabled for shared execution. Add only these new wallet settings in the
approved backend launch/deployment context after independent scope authorization:

```powershell
$env:REQ92_SHARED_WALLET = 'enabled'
$env:REQ92_SHARED_WALLET_EXPECTED_HOST = 'cluster0.8p1giqu.mongodb.net'
$env:REQ92_SHARED_WALLET_EXPECTED_DATABASE = 'acl_eval_sprint1'
$env:REQ92_SHARED_WALLET_APPROVAL_REFERENCE = '<independent documented wallet approval>'
$env:REQ92_SHARED_WALLET_REQUEST_IDS = '["<explicitly approved eligible wallet request ID>"]'
```

The reference must be independently documented; a config string is an operator
attestation, not proof of authorization. Reusing Stripe/Pay Later approval is
rejected. Configuration rejects production, local/shared combinations, unsafe
TLS, mismatched targets, invalid/duplicate IDs and overlap with Stripe request
scope. Do not add wallet IDs to the Stripe allowlist or change that allowlist.

Before enabling: approve the exact owner, request, term and amount privately;
recheck balance, state, gateway/ledger/evidence conflicts and indexes; coordinate
the backend restart; and separately authorize the student's actual debit.
No currently eligible request has been selected or approved by this implementation.

Enabled startup performs identity/index verification and a read-only transaction
checking approved PAY_NOW scope, active owner/account, term, existing valid wallet,
and absence of gateway/conflicting financial state. A completed scoped wallet
request may restart only with verified existing payment evidence. Startup never
creates collections/indexes or repairs records. Missing wallets fail closed.
Insufficient funds remain blocked by the UI and the transaction-time wallet check.

## Financial safety and rollback

Existing wallet code rechecks authorization, request state, server-approved amount,
pending/succeeded financial operations and any gateway attempt. Conditional request
claim and balance debit, ledger and independent proof creation share one snapshot/
majority transaction. A competing gateway reservation touches the same request;
transaction conflicts/retries ensure wallet and gateway cannot both settle it.
Evidence uniqueness and request state also reject duplicate wallet submissions.

After a separately authorized browser payment, verify exactly one WALLET debit,
one SUCCEEDED PAYMENT_ATTEMPT, one INTERNAL_WALLET proof, one PAID history entry,
the unchanged unrelated balances, and an authenticated PAID_RECEIPT/PDF matching
amount, WALLET method and transaction reference. Legacy history alone does not
qualify as independently verified evidence.

Rollback uses only REQ92_SHARED_WALLET=disabled and a coordinated restart carrying
all existing Stripe/Req92 settings. This disables new wallet execution while
retaining owned readiness, wallet history and verified receipts. It does not undo
committed payments, restore balances, delete evidence, reset requests, or disable
Stripe webhooks/reconciliation.

## Files and validation

Shared integration changes:

- server/src/index.js — validate independent config, disable schema automation
  when that shared mode is enabled, and attach the wallet-only dispatcher to the
  existing immediate-payment router; original webhook runtime remains unchanged.
- server/src/services/req92SharedWalletRuntime.js — new config, startup verifier,
  owned readiness and separately approved execution gate.
- server/src/services/sharedWalletPaymentDispatch.js — new method-preserving dispatch.
- server/test/req92SharedWallet.test.js — 25 config/dispatch/default-off cases.
- server/test/runWalletReplicaSet.mjs — extend the existing wallet-only disposable
  runner with coexistence/race and normal-entry-point/authenticated HTTP checks.
- This document.

Earlier wallet-specific service/test changes and local launch/browser tooling are
retained. No Stripe-specific implementation/test or shared payment UI file changed
against 6ef1e73. All existing credentials and environment files were untouched.

Final checks: 205 mock/unit/component tests passed, including 76 unchanged Stripe
regressions, 25 new wallet tests and existing Pay Later config tests. Disposable
integration: 10 passed (parent plus nine scenarios), including real normal-app
startup/login/default-off HTTP checks, independent Stripe/wallet settlement,
duplicate signed mock completion, concurrent reconciliation, rollback, overspending
and three wallet-versus-Stripe races. Total 215 passed, zero failed/skipped.
All automated financial writes used synthetic, runner-owned loopback storage;
Stripe SDK operations were mocked. Build, targeted frontend/backend lint and
git diff --check passed. No new shared browser payment test was performed.

Commands from repository root:

```powershell
node --test server/test/req92SharedWallet.test.js server/test/extraHoursWalletPayment.test.js server/test/req91SharedStripeConfig.test.js server/test/req92SharedProjectConfig.test.js server/test/stripeCheckoutProvider.test.js server/test/stripeHostedPayment.test.js server/test/stripeWebhookRoutes.test.js server/test/req91RejectedCheckoutRecovery.test.js server/test/extraHoursConfirmationWiring.test.js client/test/extraHoursImmediatePaymentPage.test.js client/test/extraHoursPaymentChoice.test.js
node server/test/runWalletReplicaSet.mjs "--mongod-path=<existing approved portable mongod.exe>"
npm run build --workspace=client
git diff --check
```
