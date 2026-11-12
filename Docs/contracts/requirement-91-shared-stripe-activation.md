# Shared Stripe Pay Now alongside Req92 — implementation, NOT ACTIVATED

This code supports the evaluation frontend localhost:5173 and backend localhost:5000
against one explicitly approved database. No shared record, environment file or
running service was changed during implementation. All Stripe financial writes
remain disabled until separately approved. Req92 approval is not Stripe approval.

## Changed files for this addition

- server/src/services/req91SharedStripeRuntime.js (new): independent enable gate,
  target/TLS checks, Stripe test configuration, independent approval reference,
  bounded request-ID allowlist, startup read-only transaction/index verification,
  owner-scoped reads and mutations, allowlisted webhook settlement.
- server/src/services/req91PaymentRuntime.js: extract common read/settlement runtime
  and index verifier, retaining every existing isolated activation check. Shared
  Stripe explicitly disables wallet execution; it does not authorize new wallet
  debits under a gateway approval.
- server/src/index.js: validate shared Stripe settings before database clients,
  disable automatic schema creation for either shared mode, activate Stripe into
  the existing immediate-payment/webhook routes. Req92 runtime and routes preserved.
- server/test/req91SharedStripeConfig.test.js (new): approval, target, scope,
  TLS, key, mode and coexistence configuration tests.
- server/test/stripeReplicaSet.integration.test.js: real disposable transactions
  now exercise shared Stripe activation, owner/scope denial, wallet denial,
  concurrent webhook/reconcile, out-of-scope signed event rejection, both shared
  runtimes with one account/database, paid and deferred Req94 confirmations and
  reversal holds.
- server/test/runReq92ReplicaSet.mjs: Stripe-only execution uses an independently
  owned ephemeral port. Existing isolated application on 27099 is not reused or
  stopped. Ownership/dbpath verification and cleanup remain mandatory.

The normal frontend API and page already support hosted Checkout and verified
receipt links, so no frontend changes were necessary for this addition. Req94
rendering/download code was untouched. Its checked-in download handler currently
returns text/plain .txt; no PDF implementation was replaced by this change.

## Why the existing runtime was isolated

REQ91_LOCAL_PAY_NOW requires a fictional database marker, explicit student/term
scope and req92-isolated on 127.0.0.1:27099. Those checks are unchanged. Shared
Stripe is a separate activation path; it does not turn off the local guards.
Shared Req92 rejects local Pay Now, but accepts the new separately guarded shared
Stripe path. Both shared runtimes use the same Mongoose connection and the same
request/ledger conflict checks. A confirmed PAY_LATER request cannot be paid by
Stripe; a confirmed PAY_NOW request cannot be deferred. Timing-choice changes
are not added. Independent approved requests belonging to the same account can
exercise the two options in the same application.

## Approval and deployment prerequisites — not performed

Obtain separate explicit authorization from the responsible evaluation database
owner/team administrator (or the user authorized to approve this dataset) for:

1. Exact database host and acl_eval_sprint1, the Stripe sandbox account and fresh
   test credentials, an independent approval reference, exact approved PAY_NOW
   request IDs/owners/terms/amounts, and a coordinated backend restart.
2. If missing, collection/index provisioning for extrahoursgatewayattempts and
   extrahourspaymentevidences. Startup only verifies and refuses missing indexes.
   Evidence requires unique requestId, recordId and transactionKey. Attempts require
   unique requestId and unique providerOrderId with the exact string partial filter.
   Preflight existing documents for conflicts; never automatically repair history.
3. The final student-owned TEST Checkout and resulting shared request, attempt,
   financial-record, evidence and history writes. A sandbox charge moves no money
   but DOES persist financial records in the evaluation database.

A flag/reference string is an operator attestation, not proof of authorization.
The known Req92 approval reference and identical Req92/Stripe references are
rejected by configuration. Never invent a reference to pass validation. No
shared schema inspection or deployment was performed in this implementation turn.
Existing gateway records after scope removal are not processed by this runtime;
retain approved IDs through reconciliation/reversal handling until reviewed.

## Same-application startup after approval only

Keep the existing private MONGO_URI/SESSION_SECRET and Req92 shared settings.
Do not overwrite .env, change Req92 approval, enable imports or recreate installments.
In the actual backend launch shell, add:

```powershell
$env:REQ91_LOCAL_PAY_NOW = 'disabled'
$env:REQ92_LOCAL_PAY_LATER = 'disabled'
$env:REQ91_SHARED_STRIPE = 'enabled'
$env:REQ91_SHARED_PROJECT = 'acl-fictional-project'
$env:REQ91_SHARED_APPROVAL_REFERENCE = '<separate documented Stripe approval>'
$env:REQ91_SHARED_EXPECTED_HOST = '<exact approved Atlas hostname>'
$env:REQ91_SHARED_EXPECTED_DATABASE = 'acl_eval_sprint1'
$env:REQ91_SHARED_REQUEST_IDS = '["<approved coordinator-approved PAY_NOW request ID>"]'
$env:REQ91_STRIPE_MODE = 'test'
$env:STRIPE_RETURN_ORIGIN = 'http://localhost:5173'
$env:PORT = '5000'
# Fresh STRIPE_SECRET_KEY, STRIPE_ACCOUNT_ID and STRIPE_WEBHOOK_SECRET must
# already be configured privately. Never paste credentials into shell history.
# Retain REQ92_SHARED_PAY_LATER=enabled and its existing approval/source settings.
# Retain REQ92_SHARED_IMPORTS=disabled and REQ92_SHARED_IMPORT_APPLY=disabled.
# Coordinate and stop only the approved backend before this launch:
npm run start --workspace=server
```

The allowlisted request must already be Coordinator-approved and have confirmed
PAY_NOW. This can be selected through Req90 while gateway activation remains off.
Do not convert the existing PAY_LATER request 6af34c39ade47a37ec4d4abc. Use a new
eligible approved request and capture its actual ID and approved amount for review.
Startup accepts approved scoped PAY_NOW pending or paid requests to allow restarts.
Live keys/production mode and local/shared combinations fail closed.

Frontend configuration remains one API target; no second backend is required:

```powershell
$env:GWC_LOCAL_API_PORT = '5000'
npm run dev --workspace=client -- --host localhost --port 5173 --strictPort
```

Only restart the frontend if its proxy is wrong. Preserve existing allowed origins
and include http://localhost:5173. Both payment choices then use /api on port 5000.
Normal authentication, Advising Student roles, ownership and CSRF stay unchanged.

Stripe CLI must authenticate to the SAME approved sandbox. Forward snapshot events
(including Session completion/expiry/async and refund/dispute events) to:

```powershell
stripe listen --all-snapshot --forward-to http://127.0.0.1:5000/api/extra-hours-payments/stripe/webhook
```

Privately configure that listener's signing secret before backend startup; it is
different from a Dashboard endpoint secret. Use the installed CLI's absolute path
if stripe is not on PATH. Confirm restricted API permissions for account retrieval,
Checkout creation/retrieval and expanded PaymentIntent/Charge retrieval. Do not
reuse the previously exposed key. Anonymous sandbox restrictions and EGP support
remain unverified until a genuine Session is created.

## Final browser acceptance after separate financial-write approval

1. Log in using the actual owning evaluation Advising Student. On the approved
   request, GET /api/extra-hours-payments/<id>/immediate-payment must show
   gatewayConfigured=true, gatewayEnabled=true, amount/currency matching approval,
   paymentChoice=PAY_NOW, settlementStatus=PAYMENT_PENDING, walletEnabled=false.
2. Existing PAY_LATER request's deferral-eligibility must still report its proper
   readiness/posting state; existing deferred confirmation/download must still work.
3. Select Stripe, start the server-created Checkout, follow its hosted link and
   enter only test card 4242 4242 4242 4242, future expiry and fictional CVC.
4. Return to the same /student/extra-hours/<id>/pay-now route. Refresh/reconcile
   until paymentVerified=true. Redirect parameters never authorize settlement.
5. Verify one successful PAYMENT_ATTEMPT, independent STRIPE proof, Session and
   PaymentIntent linkage, one PAID history entry, no wallet debit or deferred charge.
   Download the existing Req94 PAID_RECEIPT, repeat reconcile/download and check
   stability. Req94 deferred documents must remain DEFERRED/UNPAID.
6. Test duplicate signed completion delivery and browser return loss. Refund/dispute
   tests need their own explicit scope approval; they place evidence under review
   and block downloads. Never create replacement Sessions after ambiguous results.

## Validation

- Backend focused regressions: 304 passed, zero failed/skipped.
- Frontend focused regressions: 68 passed, zero failed/skipped.
- Shared Stripe + shared Req92 disposable coexistence transaction test: 1 passed,
  zero failed/skipped, including owner/scope checks, paid/deferred receipts and
  reversal blocking. Stripe SDK mocked; real MongoDB transaction writes only in
  runner-owned temporary databases on an independent ephemeral loopback port.
- Client production build passed. Targeted lint/syntax and git diff --check passed.
- Genuine Stripe/evaluation acceptance: BLOCKED pending independent authorization,
  schema/index preflight/provisioning approval as needed, fresh credentials and
  listener configuration. No claim of genuine Stripe acceptance is made.

```powershell
node --test server/test/req91SharedStripeConfig.test.js server/test/req92SharedProjectConfig.test.js server/test/stripeCheckoutProvider.test.js server/test/stripeHostedPayment.test.js server/test/stripeWebhookRoutes.test.js server/test/extraHoursConfirmationWiring.test.js
node server/test/runReq92ReplicaSet.mjs --stripe-only
```

No shared connection, shared financial writes, activation, environment edits,
service restart, commit, push, merge or branch switch occurred.
