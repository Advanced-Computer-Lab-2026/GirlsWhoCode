# Requirement 91: immediate extra-hours payment

Status: integrated read-only eligibility and disabled payment preview. The payment workflow is blocked and is not complete.

## Supported behavior

The existing Advising Student payment-choice route now loads the preview after a confirmed PAY_NOW choice in PAYMENT_PENDING. Request details link back to the confirmed choice screen. PAY_LATER does not render or load this preview. The eligibility wrapper fetches independently, supports refresh and cancellation on unmount, and hides old values while loading or after an error. Only a BLOCKED response renders the disabled panel; an unsupported READY response cannot enable checkout.

GET /api/extra-hours-payments/:requestId/payment-eligibility is mounted beside Requirement 90. Existing session authentication reloads the active user and Student; only an explicit ADVISING student type is accepted. Every request read includes the authenticated student ID. Missing and other students' requests return the same generic 404. The schema rejects supplied amounts, student IDs, currency and other unknown inputs. Responses are no-store and allowlisted.

Eligibility requires SUBMITTED, Coordinator APPROVED, a finite positive approvedTotalCost, confirmed PAY_NOW with a valid stored Date, and PAYMENT_PENDING. The displayed amount comes from the stored approvedTotalCost. It is not a locked payment quote. Eligibility remains read-only, with readyForSettlement always false. POST/PUT/PATCH/DELETE are unsupported on this endpoint.

## Infrastructure inspected and precise blockers

- Wallet API: GET /api/wallets/me, walletController and walletService expose balance and successful history only. StudentWallet stores a balance but has no currency field. There is no authorized wallet debit service, conditional balance reservation or debit/ledger/settlement transaction.
- Financial records: ExtraHoursFinancialRecord defines PAYMENT_ATTEMPT and financial statuses, but no runtime payment-attempt creation or settlement API exists. Its unique reversal index prevents duplicate successful reversals; it does not enforce payment initiation idempotency or a unique successful payment per request. Seed scripts are fixtures, not payment infrastructure, and were not run.
- Gateway: no configured provider adapter, checkout creation, server verification, authenticated webhook handling, or amount/currency/reference reconciliation exists. No provider or success response was invented.
- Lifecycle: no durable idempotency key contract, attempt state machine, cancellation reconciliation, duplicate notification handling, or recovery from uncertain provider outcomes exists. These must be implemented with the authorized provider before enabling payment.
- Approved price: the model stores approvedTotalCost and itemized requestedCourses; it has no explicit immutable versioned approval/quote and approved-currency contract. Other presentation code labels amounts EGP and wallet reads return EGP, but these labels do not establish a persisted approved payment currency. Future payment must revalidate server cost and approval version atomically with initiation/settlement.
- Settlement/activation: advising authorization consumes PAID or DEFERRED_TO_NEXT_INSTALLMENT and requested course/hour data, but no verified-payment transaction atomically updates the ledger and request while preserving course/hour authorization. A financial-record enum or frontend success message cannot establish verified payment.

Until these contracts exist, neither wallet nor gateway payment can be initiated. No success callback, debit, financial write, settlement transition, or activation was added. Failures, cancellation and repeat submissions cannot charge through this interface because it has no payment mutation. This is not a claim that a real payment lifecycle has been implemented or tested.

## Local validation

Run Node tests for client/test/extraHoursImmediatePayment*.test.js, extraHoursPaymentChoice.test.js and extraHoursDetailsPaymentChoice.test.js; server/test/extraHoursPaymentEligibility.test.js, extraHoursPaymentChoice.test.js, extraHours83to88.test.js and advisingExtraHoursAuthorizationPolicy.test.js. Backend tests use injected/mocked persistence; the eligibility suite explicitly forbids database connections and collection writes.

Production build: npm run build --workspace=client -- --configLoader runner. The default config bundler failed with a native Tailwind dependency bundling error; the runner builds the same production application without bundling the config. Sandbox process restrictions also required running local checks with elevated execution permissions.

No Atlas connection, real transaction, seed script, commit, push, merge or PR was performed. Both untracked Requirement 117 reports were preserved unchanged.
