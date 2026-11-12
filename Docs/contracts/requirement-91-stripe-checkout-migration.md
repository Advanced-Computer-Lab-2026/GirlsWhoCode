# Stripe Checkout migration (test mode)

The normal Req91 gateway now uses Stripe Checkout. No genuine Stripe Session was
created during implementation: no fresh sandbox API key or signing secret was
available. The previously exposed restricted key was not accessed or reused.

## Files and contracts

- `server/src/services/stripeCheckoutProvider.js`: official SDK adapter; test-only
  config; account identity checks; integer EGP Checkout; server metadata; Session,
  PaymentIntent and captured-charge verification; signature validation; reversal
  evidence. API errors are sanitized.
- `server/src/services/extraHoursHostedPaymentService.js`: existing reservation and
  MongoDB transaction remain authoritative. Stripe creation keys are persisted
  before the remote call. UNKNOWN recovery reuses the same key/parameters while
  the original checkout remains unexpired and within a conservative 23-hour
  window. No replacement Session or automatic wallet switch is introduced.
- `server/src/models/ExtraHoursGatewayAttempt.js`: provider, creation key and
  processed event IDs. `providerOrderId` stores Stripe's Checkout Session ID;
  `transactionReference` stores its PaymentIntent ID after successful payment.
  Event IDs are committed with settlement/review, and transaction write conflicts
  prevent concurrent duplicate fulfillment. Existing unique indexes remain.
- `server/src/models/ExtraHoursPaymentEvidence.js` and
  `server/src/services/extraHoursPaymentEvidenceService.js`: STRIPE proof support,
  account/Session/PaymentIntent linkage, preserving INTERNAL_WALLET and PAYMOB.
- `server/src/services/req91PaymentRuntime.js`: Stripe selection; fictional
  student/term scope, loopback replica-set and index guards remain intact.
- `server/src/routes/stripeWebhookRoutes.js` and `server/src/index.js`: bounded raw
  callback before JSON/session/CSRF; no student authentication exception elsewhere.
  The old public Paymob callback is removed. Historical Paymob tests remain.
- `server/src/routes/extraHoursImmediatePaymentRoutes.js`,
  `client/src/api/extraHoursImmediatePayments.js`,
  `client/src/pages/ExtraHoursImmediatePaymentPage.jsx`: gateway POST now takes
  `{}`; no Paymob phone requirement. Hosted Stripe URL, no Stripe.js dependency.
- `server/package.json`, `package-lock.json`: official Stripe SDK 23.1.0.
- `server/.env.example`: names/placeholders only, no credentials.
- New Stripe adapter, hosted settlement, webhook HTTP, fixture and disposable
  replica-set tests live under `server/test/stripe*` and
  `server/test/fixtures/stripeProviderFixture.js`.
- Receipt wiring and immediate-payment frontend tests now cover Stripe. The
  historical local mock server calls its Paymob fixture through an authenticated,
  CSRF-protected test-only operation, not a public Paymob callback. The browser
  helper no longer fills a removed phone input. The mock launcher strips Stripe
  environment variables. The replica runner includes Stripe and supports
  `--stripe-only` for focused real-transaction verification.

Req90 payment choice, Req91 wallet, Req92 installment posting/activation and
Req94 rendering/download semantics are preserved. Deferred confirmations remain
unpaid. Req93 unrestricted retries are not implemented. No schema migration or
shared financial database action was performed.

## Events and permissions

Subscribe to snapshot events matching the SDK API version:

- checkout.session.completed
- checkout.session.expired
- checkout.session.async_payment_succeeded
- checkout.session.async_payment_failed
- charge.refunded
- charge.dispute.created / updated / closed
- refund.created / updated

Payment methods are managed in the Stripe Dashboard. Session creation omits
`payment_method_types`: the approved sandbox rejected that parameter with HTTP
400 during genuine testing on 2026-11-12. A declined attempt normally leaves its
Session open/unpaid; browser cancellation never proves nonpayment. Refund/dispute
events retain review holds and block receipts, including after payment. A closed
or unsuccessful refund/dispute event conservatively retains a review hold; no
automatic review release or refund execution is implemented.

The fresh restricted key must support Checkout Session create/read, account read
(`/v1/account`), and reading PaymentIntents/Charges including expanded charge
facts. Confirm dependent permission requirements for inline price/product data
in the sandbox; do not guess or grant broad permissions to bypass a denial.
Webhook endpoint management is an operator task, not a runtime permission.
Signature verification uses a separate `whsec_` secret; CLI forwarding requires
its own valid sandbox access. Actual permissions, EGP availability and anonymous
sandbox feature limits have NOT been verified. An authorization error fails closed.

## Genuine sandbox acceptance (BLOCKED pending fresh credentials)

1. Claim or replace the temporary sandbox before its user-reported 2026-11-18
   expiry. Rotate/revoke the exposed key. Grant teammates sandbox membership,
   not a secret pasted into source, chat, reports or shell history.
2. Resolve the installed Stripe CLI executable; `stripe` was absent from the
   implementation shell PATH. Authenticate privately to the intended sandbox.
3. Prepare an owned disposable `req92-isolated` replica set on 127.0.0.1:27099.
   Start it with `node server/test/runReq92ReplicaSet.mjs --serve-local` and
   leave its terminal open. Follow the existing local provisioning
   contract and never substitute a shared/Atlas URI. The existing explicit
   `prepareReq91LocalFixtures.mjs` requires an empty verified database and creates
   zero requests. Keep REQ91_LOCAL_PAY_NOW and fictional scope guards enabled.
4. Configure ignored `server/.env` privately with fresh test API key, endpoint
   signing secret, sandbox account ID and frontend return origin. Do not overwrite
   unrelated existing values. `npm run dev --workspace=server` uses server/ as cwd,
   so dotenv loads server/.env. Running `node server/src/index.js` from root instead
   loads the root cwd .env; use the workspace command. Never use VITE_* secrets.
5. In another terminal with private CLI authentication, forward events:

   ```powershell
   stripe listen --forward-to http://127.0.0.1:5000/api/extra-hours-payments/stripe/webhook
   ```

   Store the listener's signing secret privately as STRIPE_WEBHOOK_SECRET;
   a Dashboard endpoint has a different signing secret. Do not paste it into chat.
6. Use the normal Advisor -> Coordinator -> owned Advising Student workflow to
   create/approve a request. Confirm PAY_NOW, select Stripe and continue to the
   returned hosted checkout. Use only Stripe test cards, e.g. 4242 4242 4242 4242,
   future expiry and fictional CVC. Do not enter card data in the university app.
7. Verify exactly one matching successful ledger/proof and PAID history, no wallet
   debit/installment charge, existing authorization and downloaded paid receipt
   with the PaymentIntent transaction reference. Repeat download and reconcile.
8. Repeat with a declined card, 3DS challenge, abandoned/expired Session, callback
   delivery without browser return, duplicate signed event and concurrent reconcile.
   Unpaid/capture-incomplete/mismatched evidence must never activate hours.
9. From sandbox operator controls, test refunds/disputes and confirm review holds
   and blocked receipt downloads. Do not release reservations or create replacement
   Sessions just because the browser was cancelled or a response was lost.
10. Re-run wallet, Pay Later and deferred-document checks unchanged. A Stripe CLI
    generic trigger alone does not demonstrate settlement of the app-created Session.

## Verification

- Focused combined Req90/91/92/94 backend tests: 414 passed, 0 failed, 0 skipped.
- Focused frontend tests: 78 passed, 0 failed, 0 skipped.
- Stripe real disposable MongoDB transaction/receipt/reversal test: 1 passed,
  0 failed, 0 skipped; Stripe SDK responses mocked, no external Stripe requests.
- Client build and targeted frontend/backend lint passed; git diff --check passed.
- Broad disposable browser harness failed six existing Advisor-navigation scenarios
  before payment: req92DemoBrowser.mjs selects a missing anchor inside
  `section.extra-hours`. The product navigation was not changed to hide this
  failure. Full browser acceptance is not claimed.
- Initial default sandbox runs could not spawn Node/Vite processes (EPERM).
  Isolated reruns with subprocess permission passed. A temporary combined
  --test-isolation=none run exposed cross-file mock contamination; isolated backend
  rerun passed all 414. No failing test was silently skipped.
- npm reported 6 audit findings (3 moderate, 3 high); no unrelated audit fix ran.

Focused commands from repository root:

```powershell
node --test server/test/stripeCheckoutProvider.test.js server/test/stripeHostedPayment.test.js server/test/stripeWebhookRoutes.test.js server/test/extraHoursConfirmationWiring.test.js
node server/test/runReq92ReplicaSet.mjs --stripe-only
npm run build --workspace=client
git diff --check
```

Replica tests require REQ92_MONGOD_PATH pointing to the verified portable executable.
Full browser runner additionally needs REQ92_DEMO_BROWSER_PATH and currently has
the reported navigation blocker. Tests create only runner-owned disposable data.
No commit, push, merge, branch switch, real payment or shared DB operation occurred.

References: https://docs.stripe.com/checkout/fulfillment,
https://docs.stripe.com/webhooks, https://docs.stripe.com/keys/restricted-api-keys,
https://docs.stripe.com/api/idempotent_requests, https://docs.stripe.com/testing.
