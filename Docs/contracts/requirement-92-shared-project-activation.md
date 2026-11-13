# Req92 Stage 2: controlled shared ACL project deployment

Final submission and manual checklist: [Req92 release preparation](../deployment/req92-final-submission-checklist.md).
Req102 compatibility is established by merged commit f431cfa; see
[integration contract](requirement-92-req102-compatibility.md).

Implementation only. No Atlas connection, import, migration or activation was
performed. Existing Stage 1 edits are retained. Local activation and Req91 are
unchanged. This mechanism is for the team's fictional project data; it is not a
university billing deployment. The team must approve the actual records and
source before any shared write. There is no invented installment default.

## Gates and startup verification

All gates default to disabled. `REQ92_SHARED_IMPORTS=enabled` allows authenticated
preview; apply additionally requires `REQ92_SHARED_IMPORT_APPLY=enabled`.
`REQ92_SHARED_PAY_LATER=enabled` independently enables posting after startup
checks. `REQ92_LOCAL_PAY_LATER` and `REQ91_LOCAL_PAY_NOW` cannot be combined with
shared mode and retain their original isolation checks.

Enabled shared mode requires these explicit shell/deployment variables:

```powershell
# Fill placeholders only with team-approved values; do not copy sample dates.
$env:REQ92_SHARED_PROJECT = 'acl-fictional-project'
$env:REQ92_SHARED_APPROVAL_REFERENCE = '<team-review-reference>'
$env:REQ92_SHARED_EXPECTED_HOST = '<exact-cluster-host>.mongodb.net'
$env:REQ92_SHARED_EXPECTED_DATABASE = '<exact-existing-database-name>'
$env:REQ92_SHARED_SOURCES = '["<approved-source-name>"]'
$env:REQ92_SHARED_IMPORTS = 'enabled'
$env:REQ92_SHARED_IMPORT_APPLY = 'disabled'
$env:REQ92_SHARED_PAY_LATER = 'disabled'
```

The existing deployment supplies MONGO_URI, SESSION_SECRET and CLIENT_ORIGINS.
No secrets or URI should appear in reports. Use the existing secure session,
TLS and origin configuration. Configuration verifies the SRV URI host/database,
rejects insecure TLS options, requires an approval reference and distinct
non-demo sources. Runtime checks the actual client target/database, required
non-partial/non-sparse unique indexes, and commits a read-only snapshot
transaction. There is no automatic index migration or provisioning at startup.
Pay Later startup additionally requires an eligible controlled-import installment.

## Approved deployment sequence — not executed

1. Obtain approval for the branch, source facts, selection policy (earliest OPEN,
   EGP, same student/term, future due date, acceptsExtraHours), source allowlist,
   and target database. Identify the operator and evidence reference. A project
   administrator role does not make unverified billing facts authoritative.
2. Back up the target and review duplicate data. An authorized migration operator
   explicitly creates the three model collections and calls `createIndexes()`
   for StudentInstallment, InstallmentDeferredCharge and InstallmentImportAudit
   on the verified target. Required unique indexes are studentId/reference,
   sourceSystem/sourceReference, postingKey, extraHoursRequestId and importKey.
   Do not drop conflicting indexes or delete financial rows to make migration
   pass. Resolve conflicts under separate review. Use existing schema-declared
   indexes; no competing billing schema is introduced.
   Req102 additionally requires the partial unique reversal index on the existing
   ExtraHoursFinancialRecord collection. Inspect deployed options and preflight
   duplicate reversals in this exact scope before an approved migration:

   ```javascript
   const reversalScope = {status: 'SUCCEEDED',
     recordType: {$in: ['REFUND', 'DEFERRED_CHARGE_CANCELLATION']},
     reversesRecordId: {$type: 'objectId'}};
   target.extrahoursfinancialrecords.aggregate([
     {$match: reversalScope},
     {$group: {_id: '$reversesRecordId', count: {$sum: 1}}},
     {$match: {count: {$gt: 1}}}
   ]);
   // WRITE: only after clean preflight, backup verification and approval.
   target.extrahoursfinancialrecords.createIndex({reversesRecordId: 1},
     {name: 'reversesRecordId_1', unique: true,
      partialFilterExpression: reversalScope});
   ```

   Do not drop/replace an existing index with different options automatically.
3. Deploy with imports enabled, apply and Pay Later disabled, and the exact
   settings above. Startup must pass. Log in with an active existing Administrator.
4. Preview an approved manifest via `POST /api/admin/installment-imports`.
   Use the authenticated session cookie, an issued token from
   `GET /api/auth/csrf-token`, `X-CSRF-Token`, the configured browser Origin and
   Content-Type application/json. Body: `{ "dryRun": true, "manifest": ... }`.
   Query parameters and additional envelope fields are rejected. Manifest fields
   are defined in requirement-92-controlled-installment-import.md. No actor or
   source allowlist may be supplied by the client. Omitted dryRun means preview.
5. Review the preview and the exact uploaded facts. After explicit provisioning
   approval, set REQ92_SHARED_IMPORT_APPLY=enabled and restart. Submit the same
   approved manifest with dryRun=false. Audit and installments commit together.
   Exact retries replay without duplicate records; conflicting changes fail.
   Set apply back to disabled and restart when provisioning is complete.
6. Obtain separate approval for deferral execution. Set
   REQ92_SHARED_PAY_LATER=enabled and restart. Startup fails if transaction,
   index, database, or eligible imported-record checks fail. No startup charge
   is created. Imports may now be disabled independently.
7. With existing normal accounts, Advisor creates a request, Coordinator approves,
   owning Advising Student confirms Pay Later, reviews the installment and amount,
   acknowledges and confirms. No account IDs/emails are configured. Only approved
   non-demo source installments with a controlled import audit link qualify.
   Missing/unverified installments remain blocked. If an unaudited earliest row
   exists, reconcile it rather than silently selecting around it.
8. Verify one outstanding charge, matching successful ledger, committed request
   history/status and approved-hours authorization. Open Req94 confirmation,
   download the UTF-8 text and refresh. Deferral remains outstanding, not paid.
   Existing Req94 reads verify independent persisted evidence; no confirmation
   exception or fabricated success is introduced.

## Rollback / operational stop

Set REQ92_SHARED_PAY_LATER, REQ92_SHARED_IMPORT_APPLY and REQ92_SHARED_IMPORTS to
disabled and restart every instance using this database. Requests already in
flight may finish their atomic transaction; disabling configuration is not a
transaction cancellation mechanism. Coordinate a maintenance window if an
immediate stop is needed. New commands fail closed after restart.

Req102 POST `/api/extra-hours-financial-records/:recordId/reverse` is independent
of all Req92 gates. To stop reversals during maintenance/rollback, stop affected
application instances or explicitly block that exact mutation route in the
deployment's reviewed access controls. Verify both gates/routes after restart;
do not assume disabling Pay Later disables refunds or cancellations. Drain
in-flight requests before changes if the stop must be immediate.

Retain installments, audit, charges, ledger and indexes. Do not delete or rewrite
financial history, restore a database over teammates' work, or reverse completed
charges by changing settlement status. Req94 remains mounted and can read valid
existing evidence even with posting disabled. Any cancellation or data correction
requires a separately reviewed reconciliation workflow. Reverting the application
deployment is optional after checking schema compatibility; disabling gates is
the smallest rollback.

## Tests

Config tests require no database. Extended installmentImportReplicaSet tests use
only a random owned loopback database on port 27099: administrator HTTP route,
CSRF/origin checks, preview/apply gating, identity and index refusal, source and
eligibility gates, normal-account transactional posting, duplicate rejection,
and repeated Req94 evidence/document retrieval. They do not test Atlas networking
or production cookie/proxy settings. Perform the approved deployment smoke test
after activation; this report does not claim a live Atlas validation.
