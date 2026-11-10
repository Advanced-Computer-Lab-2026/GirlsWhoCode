# Requirement 92 - local transaction validation

Normal-application integration follow-up: [requirement-92-normal-application.md](requirement-92-normal-application.md) supersedes the older unmounted-route/demo-only limitations below. The NORMAL backend now mounts protected confirmation behind disabled-by-default local activation and verified isolation/provisioning/index/transaction checks. The NORMAL frontend uses server-confirmed readiness, without requiring demo mode. Current commands, results and changed files are in that runbook; historical results below are retained for context. Production/shared activation remains disabled.

A later explicitly approved fictional demo is now implemented and browser/database validated; see [requirement-92-demo.md](requirement-92-demo.md) for its isolated entry point, provisioning manifest, current test results and complete changed-file list. The archive verification below remains applicable. Production activation remains disabled.

## Verified environment and archive

Validation ran on Windows using the user-approved official MongoDB Community Server 8.0.17 portable ZIP. No Windows service, persistent system setting or cloud resource was installed. The existing partial archive was resumed, not restarted. A transient DNS failure was retried using only missing ranges.

Official archive: https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.17.zip

Official checksum: https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.17.zip.sha256

Archive size: 792260461 bytes. SHA-256:

`39f0b72797f73e0909da3b454739d0f86bfcd5df436509f43d3df1aeeafc30e3`

The full archive (original prefix plus ordered range files) matched the freshly retrieved official checksum. ZIP CRC/extraction and byte comparison verified the previously extracted mongod.exe against that archive before any execution. Executable SHA-256:

`a8dd02ace2f649ff6cfd0b3ee3c6081b9e93b57fe5fc1719ba02252bca132111`

Authenticode reported NotSigned; authenticity/integrity validation used the complete archive checksum published over official MongoDB HTTPS instead. The verified archive pieces, checksum, executable and verification record remain in the dedicated gwc-req92-tools-d15c64b938174bc28afa80012ac4e878 directory under the user's temporary directory.

## Repeat the real tests

From the repository root, set the approved binary path for that shell only:

```powershell
$env:REQ92_MONGOD_PATH = 'C:\path\to\verified\mongod.exe'
node server/test/runReq92ReplicaSet.mjs
```

The runner refuses an occupied port, creates its own temporary dbpath, binds exclusively to 127.0.0.1:27099, verifies server PID and dbpath before initializing req92-isolated, and waits for primary election. It never reads application .env, accepts a database URI, reuses a shared server or enables production routes. mongosh is not required. It stops only its own process; logs/storage are retained for inspection unless separately cleaned after shutdown.

The suite creates a random req92_disposable_<UUID> database and actual unique indexes. Its cleanup drops only that database. All identity, term, approved-request and installment fixtures are explicitly synthetic. The actual billing provisioning library validates supplied ownership, term, dates, EGP and provenance; dates are not generated from university schedules.

## Results

- Real MongoDB suite: 10 passed, 0 failed, 0 skipped (9 scenarios plus enclosing test).
- Full backend regression: 685 passed, 0 failed, 1 opt-in real suite skipped; real execution is the separate result above.
- Full frontend regression: 146 passed, 0 failed, including all 44 extra-hours tests.
- Production build with --configLoader runner: passed.
- Targeted deferred-payment frontend lint, changed JavaScript syntax and git diff --check: passed.
- Full frontend lint: 10 errors and 10 warnings in unchanged Sidebar, BachelorProjectAssignmentForm, AdvisingDirectoryPage, GraduationPlanPage, MyAssignedAdvisorPage and ResetPassword files. No unrelated fixes were made.

Real tests verified successful posting and persisted read-back; correct earliest owned same-term eligible installment and stable tie-breaking; closed, disabled, overdue, other-student and other-term exclusion; unique postingKey/request/provenance indexes; duplicate and same-request concurrency protection; shared-installment write conflicts with observed transaction-callback retry; full rollback after charge insertion; WALLET/PAYMENT_GATEWAY reservations; matching financial record/history/status; unchanged wallet; session/CSRF/strict-body HTTP protections; and course/hour authorization after commit.

The precision regression also passes: an EGP 600.254 ledger amount cannot round into a verified EGP 600.25 charge. The separate Axios-to-Express HTTP test uses actual frontend resource/interceptors and protected backend contracts with synthetic in-memory persistence. The real database HTTP test uses actual MongoDB persistence. Together with component tests these validate integration layers; no browser-driven end-to-end run is claimed.

## Cleanup and activation gates

The test database was dropped by suite cleanup. The owned MongoDB process was stopped and port 27099 verified free. Remaining engine/journal files in the exact owned gwc-req92-IVHyo4 temporary directory were removed after verifying its parent and stopped process. Only mongod.log remains there; verified downloads were preserved. No shared Atlas connection, real charge, wallet debit or gateway call occurred. Both unrelated Requirement 117 reports retain their original hashes.

Production confirmation remains UNMOUNTED in server/src/index.js. Outside the separately approved development-only demo, frontend execution remains disabled and the normal eligibility endpoint reports readyForConfirmation=false. Real database validation is complete, but financial activation still requires:

1. An approved authoritative university installment source and reviewed provisioning/import operation. The tested provisioning library alone does not establish the truth of supplied university records.
2. Approval of next-installment policy: earliest OPEN, EGP, accepting record for the same student/term, dueAt >= server time; reference then ID breaks ties.
3. Explicit unique-index rollout/verification and production-equivalent session/CSRF/deployment review.
4. Explicit approval to mount the protected confirmation route and enable frontend submission, followed by deployment/browser validation.

Requirement 92 is transaction-validated with synthetic data, but remains disabled and is not fully deployed or approved for production use. No commits, pushes, merges or pull requests were created.
