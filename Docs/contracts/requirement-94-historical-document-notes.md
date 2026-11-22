# Req 94 — Historical receipt and refund documents

The Wallet documents in this change are **generated in memory on request**. No PDF is persisted.
The existing current-settlement confirmation endpoint is unchanged.

## Database prerequisite (one-time, reviewed maintenance)

The `ExtraHoursPaymentEvidence` model previously declared a **unique** `requestId` index. A request
can have multiple independent payment events if a previous payment was refunded. The model now
uses a nonunique request index and continues to enforce unique `recordId` and `transactionKey`.
**Changing the Mongoose schema does not automatically remove an existing MongoDB index.**

Before allowing new multi-payment evidence on a shared database, the database administrator should:

1. Inspect `db.extrahourspaymentevidences.getIndexes()` to confirm the actual collection/index names.
2. Schedule a controlled change with a backup and an agreed write-maintenance window.
3. If and only if `requestId_1` is the old unique index, drop that specific index.
4. Create a nonunique `{ requestId: 1 }` index, and confirm the existing unique indexes on
   `recordId` and `transactionKey` remain in place.
5. Test payment/refund/re-payment flows and old receipt lookup on a nonproduction copy first.

Do **not** remove transaction uniqueness on `recordId` or `transactionKey`.
The GatewayAttempt model separately has a one-checkout-per-request constraint. This patch does
not change provider checkout retry semantics.

## Important test-data limitation

A ledger row with `status: SUCCEEDED` does not itself prove that a payment was verified.
The historical document service requires a matching unblocked `ExtraHoursPaymentEvidence`
record and, for gateway transactions, matching successful `ExtraHoursGatewayAttempt` evidence.
If a seed creates synthetic successful financial records without matching evidence, the new
endpoint correctly returns `UNAVAILABLE`. Restore valid **test-only** evidence for such
transactions through approved seed workflows; never fabricate a paid receipt merely from
an unverified status.

## Document rules

- `PAYMENT_ATTEMPT` verified: historical PDF receipt; if subsequently refunded, marked clearly.
- `REFUND` verified and linked to the above payment: separate PDF refund confirmation.
- `DEFERRED_CHARGE`: retains the existing request-based confirmation route and eligibility.
- Failed/cancelled or unverifiable events: no paid/refund document.

The endpoint authenticates the advising student and verifies record ownership inside a
single snapshot on every download. It does not write to the database or store PDFs.
