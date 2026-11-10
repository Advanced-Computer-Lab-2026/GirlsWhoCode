# Req91 shared-project wallet implementation — DISABLED / deployment not approved

Subsequent explicit user approval and successful deployment are recorded in the
[shared-wallet deployment receipt](../deployment/req91-shared-wallet-deployment-receipt-2026-11-10.md).
The original plan below is retained. The running backend on 5053 now has the
approved wallet flag enabled alongside Pay Later; no student payment was submitted.

Pay Now was unavailable on the shared website because the only Req91 runtime
required isolated local MongoDB. Req92 shared activation does not enable Req91.
This follow-up adds a separate INTERNAL_WALLET-only shared runtime. It does not
activate Paymob, create a provider, top up wallets, or record shared payments.
Existing local-only activation and shared Pay Later flags are unchanged.

## New runtime and financial integrity

REQ91_SHARED_WALLET defaults disabled. Enabled configuration requires an exact
SRV host/database, TLS verification, separate approval reference, the explicit
acl-fictional-project declaration and fictional-project-wallets attestation.
The declaration must be approved by the database owner; software cannot infer
that an arbitrary wallet balance is fictional or authoritative. No accounts or
student/term IDs are hardcoded. Local and shared payment modes cannot be mixed.

Startup verifies the actual connected database target, the StudentWallet unique
studentId index, all three payment-evidence unique indexes, and the precise
Req102 partial successful-reversal uniqueness index. A committed read-only
snapshot transaction validates all existing wallet owners and nonnegative,
exact-piaster balances and requires at least one active Advising Student wallet.
It creates no collections/indexes. Shared connections disable automatic Mongoose
schema creation/index deployment. No readiness check modifies wallet funds.

The existing protected immediate-payment router reloads the active session user,
checks Advising Student role and ownership, rejects forged command fields, and
requires CSRF/origin protection on payment POST. The existing wallet service
still atomically claims the request, conditionally debits the wallet, creates a
successful ledger and independent INTERNAL_WALLET evidence, and records status
history using snapshot/majority transactions. Shared mode additionally checks
active account/profile linkage, term existence and unresolved gateway attempts
inside that same transaction before mutation. Review holds are included in the
conditional claim; pending/successful refund and cancellation operations now also
block payment. All existing exact-price, insufficient-funds and precision checks
remain active. No paid status is fabricated from a client response.

GET readiness uses a single read snapshot and existing Req94 payment verifier.
Only exact valid wallet balances with sufficient funds enable wallet action;
gatewayConfigured/gatewayEnabled are always false. Initiate/reconcile/webhook
methods reject with GATEWAY_DISABLED and no external transport is instantiated.
The normal webhook handler still requires the existing local gateway runtime;
the shared wallet flag cannot enable provider callbacks.

Req94 continues to use the same independent payment evidence reader. Verified
wallet payments display paid receipts, deferred charges display outstanding
confirmations, and Req102 reversals block current financial confirmation. No
changes to the Req94/Req102 producer-reader contract are required.

## Read-only Atlas readiness (implementation task)

Target: cluster0.8p1giqu.mongodb.net / acl_eval_sprint1. Observed 22 existing
wallets: zero invalid balances, zero missing student owners; all 22 map to active
Advising Student accounts. Unique studentId index exists without partial/sparse
options. The existing Req102 partial reversal index matches and scoped duplicate
checks pass. Transactions passed a committed read-only snapshot probe.

extrahourspaymentevidences is absent. All three corresponding duplicate/missing
key preflights are empty because the collection does not yet exist. This is the
only currently identified schema-write prerequisite for wallet activation.

Two existing pending requests remain free of financial conflicts/review holds:

| Request | Approved EGP | Current wallet covers |
|---|---:|---|
| 6af2466a7f184583118ac0e1 | 1600 | yes |
| 6af3868afafd496335d18812 | 1000 | no |

No funds were added. The second request must remain blocked until a separately
approved legitimate fictional funding operation or another approved payment
method is available. A new runtime cannot turn insufficient funds into payment.

## Exact proposed deployment — NOT EXECUTED

1. Review/approve this code, fictional wallet dataset declaration, schema writes,
   operator/window and backup/recovery risk. The prior Req92 backup succeeded but
   was not restore-verified; prior approval does not silently authorize this new
   wallet deployment. Preserve existing Req92 shared settings and all balances.
2. Recheck the target, schema/index options, owner/balance data, request state,
   evidence duplicates and transaction support immediately before approved writes.
   If another teammate created evidence meanwhile, audit all three unique keys
   and stop on conflicting options/data; never drop or overwrite to make it fit.
3. After separate schema-write approval, in the verified target MongoDB shell:

   ```javascript
   // APPROVAL REQUIRED — NOT EXECUTED
   const target = db.getSiblingDB('acl_eval_sprint1');
   if (!target.getCollectionNames().includes('extrahourspaymentevidences')) {
     target.createCollection('extrahourspaymentevidences');
   }
   target.extrahourspaymentevidences.createIndex({requestId:1}, {name:'requestId_1', unique:true});
   target.extrahourspaymentevidences.createIndex({recordId:1}, {name:'recordId_1', unique:true});
   target.extrahourspaymentevidences.createIndex({transactionKey:1}, {name:'transactionKey_1', unique:true});
   ```

   No wallet, installment, ledger, reversal or gateway indexes should be changed
   when the observed existing indexes remain valid. Create no financial records.
4. After separate activation approval, add ONLY these variables to the reviewed
   backend launch environment, retaining its existing Req92 settings, secrets,
   CLIENT_ORIGINS and port 5053. This is a proposed approval ID, not a granted one:

   ```powershell
   $env:REQ91_SHARED_WALLET = 'enabled'
   $env:REQ91_SHARED_PROJECT = 'acl-fictional-project'
   $env:REQ91_SHARED_WALLET_DATA = 'fictional-project-wallets'
   $env:REQ91_SHARED_APPROVAL_REFERENCE = 'ACL-REQ91-SHARED-WALLET-APPROVAL'
   $env:REQ91_SHARED_EXPECTED_HOST = 'cluster0.8p1giqu.mongodb.net'
   $env:REQ91_SHARED_EXPECTED_DATABASE = 'acl_eval_sprint1'
   # Existing local-only flags stay disabled. Existing Req92 shared flag stays enabled.
   # Restart ONLY the approved backend 5053 after coordinating its current process.
   npm run start --workspace=server
   ```

   The existing frontend 127.0.0.1:5174 already proxies to 5053; no database
   replacement or frontend URL change is needed. Do not launch into an occupied
   port or start without carrying over the Req92 shared environment. No .env edit
   is needed. Until restart with the approved flag, the running backend remains
   unchanged and Pay Now still returns PAYMENT_DISABLED.
5. With an authorized student account and a separately approved payment smoke
   test, open the approved Pay Now request and verify exact cost/balance and that
   gateway is disabled. The owning student personally selects Wallet and pays.
   Check one debit, one ledger, one independent evidence, PAID/history and approved
   hours. Refresh and download the Req94 paid receipt; repeat POST must conflict.
   The insufficient-funds request must make zero changes. Recheck Pay Later and
   existing deferred confirmations. Any refund/cancellation smoke test needs its
   own approval and the existing Req102 workflow.

Rollback: disable REQ91_SHARED_WALLET and restart the approved backend while
retaining Req92 shared Pay Later settings. Preserve evidence, ledger, balances,
indexes and history; do not undo payments by editing or deleting records. Req94
can still verify valid historical receipts with wallet execution disabled.
Req102 reversal access is independent and is not disabled by the wallet flag.

## Test scope

Final results: 1160 backend regressions, 248 frontend regressions, all 82 opt-in
isolated replica-set/browser tests and the 73-test focused wallet/config/integration
run passed (these suites overlap). Zero final failures. Production build and
recommended-rule lint for the changed runtime/service/entrypoint/new tests passed.
An initial existing unit assertion expected the old conditional claim filter;
it was updated to assert the new review-hold guard and broader conflict set,
then focused and full backend regressions were rerun successfully.

Config tests verify disabled default, separate approval/data declaration,
identity/TLS refusal and unchanged local isolation. Real disposable MongoDB tests
cover startup/index/invalid-balance refusal, atomic deduction and proof, Req94
refresh, Req102 refund, duplicate/concurrent refusal, wallet/ledger/request rollback,
insufficient funds, foreign owner, Pay Later conflict, holds, pending reversal,
HTTP authorization, CSRF and forged fields. Existing local Req91/Req92/Req94/Req102
regressions run alongside. No shared payment/provider request is part of these tests.
