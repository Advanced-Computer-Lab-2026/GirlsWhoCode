# Req92 / Req102 compatibility integration

Final follow-up: the original eight-file import is now deliberately strengthened
locally with strict reverse ObjectId validation, review-hold and conflicting
financial-operation rejection, and amount/method/currency consistency checks.
These precede all transactional mutation. Shared Pay Later startup checks the
successful-reversal unique index; shared connections disable implicit Mongoose
schema creation/index deployment. Added negative tests prove rejected cases
leave charge, ledger, wallet and tagged schedule additions unchanged.

Req102 contract is now established by `f431cfa`, merged into origin/main by
`470dfbf` (PR #132). The eight files from that commit were copied exactly into
the existing Req92 branch after refusing locally edited/untracked collisions.
No merge, rebase, commit, or database operation was performed. Req92 Stage 1/2
files, deployment proposals, .env and existing reports were fingerprinted before
integration and remain unchanged. This follow-up supersedes the prior assessment
that the Req102 writer/metadata contract was unavailable.

## Established contract

InstallmentDeferredCharge supports OUTSTANDING and CANCELLED. cancelledAt (Date),
cancelledByUserId (User ObjectId) and cancellationReason (String) default to null;
the upstream schema does not make them conditionally mandatory or immutable.
Do not add stronger legacy validation by inference. Existing immutable identity,
amount, currency, unique postingKey/request indexes and disabled autoCreate/
autoIndex remain intact. No stored historical record needs migration.

The merged reversal service requires a Coordinator/Administrator, a 3–500
character trimmed reason, a successful original financial record, no previous
successful reversal, and an already-CANCELLED owned request. It uses one
snapshot/majority primary transaction. Deferred cancellation conditionally changes
OUTSTANDING to CANCELLED, records the metadata, writes a linked successful
DEFERRED_CHARGE_CANCELLATION, changes request settlement/history, and removes
tagged unapplied draft/review additions (releasing reserved slot counts). It never
credits the wallet for deferred cancellation. Paid refunds credit the wallet.
Duplicate request/charge locks and the unique successful reversal index exclude
double reversal. Failure rolls all transactional changes back.

Controller, strict body schema, authenticated Coordinator/Admin route, API client,
financial-details UI and details reader come from the same commit. The existing
global CSRF middleware in index.js protects the new reverse POST. The UI exposes
the existing upstream reversal action; it is not controlled by the Req92 shared
posting flag. No application instance was restarted and no reversal was invoked
on Atlas during this integration.

Req92 shared activation/import/posting remains unchanged. Req94 requires an
OUTSTANDING linked charge and blocks cancelled/reversed outcomes. Cancelling a
request also removes its eligibility for Extra Hours authorization. Successful
historical charges/ledgers are retained rather than rewritten into new payments.

## Additional deployment prerequisite

The earlier Req92 deployment proposal lists charge/import indexes. Req102 also
depends on the existing ExtraHoursFinancialRecord schema's partial UNIQUE index:

```javascript
// PROPOSAL ONLY — no shared command executed.
// First audit duplicates in this EXACT partial scope; stop on any conflict.
const reversalScope = {
  status: 'SUCCEEDED',
  recordType: {$in: ['REFUND', 'DEFERRED_CHARGE_CANCELLATION']},
  reversesRecordId: {$type: 'objectId'}
};
target.extrahoursfinancialrecords.aggregate([
  {$match: reversalScope},
  {$group: {_id: '$reversesRecordId', count: {$sum: 1}}},
  {$match: {count: {$gt: 1}}}
]);
// WRITE: separate explicit approval and verified backup required.
target.extrahoursfinancialrecords.createIndex(
  {reversesRecordId: 1},
  {name: 'reversesRecordId_1', unique: true, partialFilterExpression: reversalScope}
);
```

Review actual deployed index options first; do not drop/replace an existing
conflicting index automatically. Atlas presence and duplicates for this index
were NOT inspected in this task. It must be verified before deploying reversal
operations. Coordinate other instances sharing the database. The Req92 gate
disables new deferrals, not Req102 financial reversals; maintenance/rollback must
also control access to that upstream route or stop its application instances.

Backup verification, approved fictional source/manifest/dates, index deployment,
import approval, deployment review, and separate Pay Later execution approval
remain outstanding. No new installment records or actual cancellations are
authorized by this code integration. No owner clarification of field names is
needed now; team deployment approval is still required.

## Regression coverage

New schema/command tests cover both charge statuses, nullable metadata, invalid
statuses, retained uniqueness/isolation settings and strict reversal reason.
Opt-in real loopback tests cover outstanding Req94 confirmation, cancelled-charge
rejection without reversal evidence, full cancellation, unchanged wallet,
authorization revocation, removal of tagged schedule additions, atomic rollback,
duplicate/concurrent rejection, forbidden actors, request-state guards and paid
refund-once behavior. These use only their own random local replica-set database
and never load application .env or accept an Atlas URI. Existing Req92 shared
import/deferral/Req94 tests run alongside them.
