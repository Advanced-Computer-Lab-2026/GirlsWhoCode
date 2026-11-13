# Requirement 92 controlled installment import — Stage 1

Stage 2 follow-up: [shared-project activation procedure](requirement-92-shared-project-activation.md)
documents the separately gated administrator HTTP interface and shared runtime.
The Stage 1 implementation/history below is retained; shared operations remain
disabled until separately approved and explicitly configured.

Stage 1 supplies `createInstallmentImportService`, an inert server-side library.
It opens no database connection, loads no environment file, mounts no route and
does not enable deferrals. Existing Atlas and local activation guards are unchanged.
No authoritative university billing feed exists in the current integration.

## Import contract

A trusted server caller supplies an authenticated administrator actor and a
deployment-owned `approvedSources` list (empty by default). The service reloads
the active administrator from MongoDB. Never take the actor or approved sources
from an upload body. A verification reference is operator attestation: software
cannot establish that an invented date is an authoritative university fact.

`run({ actor, manifest, dryRun: true })` defaults to snapshot validation without
persistent writes. Apply requires the explicit boolean `dryRun: false`.
The strict manifest has `importKey`, `sourceSystem`, `verificationReference`, and
1–500 `installments`. Each row must explicitly supply `studentId`,
`academicTermId`, `reference`, `dueAt` (ISO instant with offset), `currency: EGP`,
`acceptsExtraHours` (boolean), and `sourceReference`. No defaults manufacture
installment facts. Students must exist and be ADVISING; terms must exist; dates
must be future. Source selection and evidence approval remain operator duties.

Duplicate identities within a batch are rejected. Existing records are reused
only if all supplied facts agree and the record remains OPEN and non-demo;
conflicts never overwrite existing records. A canonical batch digest and unique
import key allow exact replay; changed content with that key rejects. A replay
reports the prior committed import, without reopening or changing installments.

Apply uses the existing billing provision method with the same MongoDB session.
All inserted installments and the immutable-field audit record commit in one
snapshot/majority transaction. Failure rolls everything back. Concurrent unique
conflicts return 409 and permit retry of the original manifest. Audit stores
actor, source, evidence reference, digest, counts, IDs and timestamps. Replays
reuse the audit; rejected attempts and dry-runs do not persist audit rows. The
future authenticated caller should log rejected attempts to its security log
without logging uploaded financial data.

An operator must explicitly deploy the StudentInstallment student/reference and
source/provenance unique indexes and the InstallmentImportAudit importKey unique
index. The importer verifies their presence and never creates indexes itself.
No charges, wallet changes, approvals, or settlement status changes occur here.

## Stage 2 — requires separate team approval

1. Billing owner approves a real source, evidence process, student/term mapping,
   future-date interpretation, and earliest OPEN same-term installment policy.
2. Implement an authenticated administrator-only importer boundary (route or
   reviewed operator tool), with existing session authorization, CSRF for HTTP,
   source allowlist from trusted configuration, preview/apply workflow, security
   logging and an explicit deployment activation guard. Do not mount Stage 1's
   service on shared Atlas until provisioning is separately authorized.
3. Review existing data and deploy collections/indexes through an approved
   migration. Import only verified source records after team approval.
4. Add separate disabled-by-default shared Pay Later activation; retain the
   local-only flag unchanged. Verify intended database, required charge/import
   indexes, transaction support, approved source scoping and all eligibility
   blockers. Reuse existing authorization, request claim, posting, ledger,
   duplicate prevention and Req94 evidence readers. Do not hardcode accounts.
5. Test on isolated MongoDB with representative normal-account records, then
   approved staging. Cover source conflicts, replays, concurrency, rollback,
   student ownership, Req91 conflicts, authorization and Req94 view/download
   after refresh. Obtain explicit approval before shared financial execution.

This design assumes billing posting is authoritative in the same MongoDB
deployment. An external billing writer requires durable posting/reconciliation
design before shared activation; an HTTP call cannot join this transaction.

## Tests

`installmentImportReplicaSet.integration.test.js` is opt-in using
`REQ92_RUN_DISPOSABLE_TESTS=yes`. It connects only to the fixed loopback replica
set on port 27099, verifies identity/bind, and creates/drops its own random
`req92_import_test_` database. It does not load `.env` or accept an Atlas URI.
With the existing isolated replica set running:

```powershell
$env:REQ92_RUN_DISPOSABLE_TESTS = 'yes'
node --test server/test/installmentImportReplicaSet.integration.test.js
```
