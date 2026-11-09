# Requirement 91 precommit review

Branch: `feature/req-91-extra-hours-immediate-payment-complete`.
Reviewed base/HEAD: `a2c6b98`, unchanged. Nothing was staged, committed, pushed,
merged, reset, cleaned, stashed or switched. All existing untracked files remain.

## Decision

The explicit 19-file staging set in `Reports/req-91-safe-to-stage.txt` is suitable
for a review PR after the user commits it. No newly introduced code/security/test
blocker was found after the fixes below. Do not use `git add .`.

This is **not final acceptance of a complete external Paymob integration**. Before
marking Requirement 91 fully complete or merging it as a verified deployable payment
feature, obtain actual merchant sandbox acceptance and review the deployment gates
below. A PR can be reviewed as the explicitly gated implementation plus local mock
testing infrastructure; passing mocks must not be described as real connectivity.

The cached `origin/main` is an ancestor of HEAD (0 main-only / 1 branch-only commit).
No remote fetch was performed in this review, so this does not certify compatibility
with commits subsequently added to main. Refresh main and run CI before final merge.

## Security review and fixes

- Fictional addresses are limited to exactly `req91.advisor@test.local`,
  `req91.coordinator@test.local`, and `req91.student@test.local`, with the matching
  role. They cannot grant a different role or bypass password/account/profile checks.
- The exception requires `NODE_ENV=test`, explicit mock/Pay Now flags, fictional
  mode and the exact credential-free loopback URI on port 27099 with the dedicated
  database and replica-set options. Production, normal mode and Atlas URIs deny it.
- Hardened the identity policy to also require a live Mongoose connection to that
  exact loopback host/port/database. Environment variables alone no longer authorize
  an exception while disconnected or connected to a different/shared database.
  Startup/provisioning separately verifies replica-set/server identity and scope.
- Added real MongoDB + bcrypt + normal HTTP authentication tests for all three
  fictional roles, bad passwords, inactive accounts, model domain validation,
  production, mock-disabled and shared-URI configurations, plus normal GUC login.
  The shared URI is only a negative test string; it is never connected to.
- Mock helper rejects production, disabled test mode and remote/shared URI before
  importing the normal app or constructing its session database client. Manual
  launcher also refuses production before reading local credentials or connecting.
- Normal production startup never imports/mounts mock checkout endpoints. Their
  owner session, advising role, CSRF, ID/body/outcome validation, expiry/review holds
  and duplicate/concurrent completion controls remain enforced. Server-side callback
  HMAC, authenticated inquiry and atomic settlement are still exercised.
- `/test-provider` forwarding is a Vite development proxy, not payment activation.
  The unconditional local proxy fixes ordinary/IPv6 Vite startup reaching React's
  fallback while the isolated backend is on IPv4. No production mock API is added.
- Local launcher skips normal `.env`/external frontend API configuration and omits
  real provider/preload settings. Strong random local passwords use bcrypt cost 12;
  credentials/session secret/process leases are ignored under `.req91-local/`.
- All modified/untracked files were read for the inventory and scanned for known
  local secret values, private keys, credentialled MongoDB URIs and live-provider
  key patterns. No such secret was found. `.env` contents were not read or copied.
- Fixed a shared browser-helper navigation race discovered by regression testing:
  waits now require `document.body` before evaluating UI conditions. This preserves
  assertions instead of treating a temporarily empty document as a product failure.

## Actual verification

| Check | Final result |
| --- | --- |
| Full backend | 1,041 tests: **1,030 passed**, 0 failed, 11 opt-in skips |
| Full frontend | **225 passed**, 0 failed/skipped |
| Disposable integration/auth/browser | **53 passed**, 0 failed/skipped |
| Focused identity/provider/wallet/eligibility | **145 passed**, 0 failed/skipped |
| Production frontend build | Passed |
| Changed backend lint + `node --check` | 12 files passed |
| Changed frontend/config lint | 2 files passed |
| Git whitespace/staging/conflict checks | Passed; nothing staged/unmerged |

Focused suites overlap the full results; do not add them together. The integration
suite includes real transactions/indexes, normal role creation/approval, wallet,
mock gateway success/failure/pending/cancellation, replay/concurrency, exactly-once
authorization/evidence and existing Req92 Pay Later regression. It uses fresh
random databases on the verified owned loopback replica set, preserving the manual
testing profile. No real payment or Atlas connection was initiated.

The initial integration run caught the `document.body` navigation race. Its log
is preserved; the full rerun after the helper fix passed all 53 tests.

Raw evidence (preserved locally, **not recommended for staging**):

- `req-91-precommit-backend-final-results.txt`
- `req-91-precommit-frontend-results.txt`
- `req-91-precommit-integration-final-results.txt`
- `req-91-precommit-focused-results.txt`
- `req-91-precommit-build-results.txt`
- `req-91-precommit-server-lint-results.txt`
- `req-91-precommit-client-lint-results.txt`
- `req-91-precommit-secret-scan-results.txt`
- `req-91-precommit-dependency-audit.json`
- `req-91-precommit-file-inventory.json`

All are under `Reports/`. Intermediate/older reports also remain untouched.

## Exact files safe to stage

```text
.gitignore
client/vite.config.js
client/test/mockCheckoutProxy.test.js
server/src/controllers/auth.controller.js
server/src/models/User.js
server/src/services/req91MockIdentityPolicy.js
server/test/fixtures/req91ProviderFixture.js
server/test/fixtures/req92DemoFixture.js
server/test/helpers/req91TestServer.mjs
server/test/helpers/req92DemoBrowser.mjs
server/test/req91FullWorkflowReplicaSet.integration.test.js
server/test/req91MockIdentity.test.js
server/test/req91MockAuthReplicaSet.integration.test.js
server/test/req91MockWebsite.mjs
server/test/stopReq91MockWebsite.ps1
server/test/runReq92ReplicaSet.mjs
Docs/contracts/requirement-91-mock-website-testing.md
Reports/req-91-precommit-review.md
Reports/req-91-safe-to-stage.txt
```

The three shared files named Req92 (fixture, browser helper and replica-set runner)
belong in this Req91 follow-up: their changes provide per-account fictional
credentials, mock-payment browser cases/navigation handling and registration of
the new Req91 authentication test. Default fixture behavior remains compatible;
existing Req92 regression passed. No Req92 billing/feature implementation changed.

The staging manifest can be used later with:

```powershell
git add --pathspec-from-file=Reports/req-91-safe-to-stage.txt
```

This command was **not run** during review. Inspect the staged diff before committing.

## Preserve but exclude

- Every `Reports/req-117-*`, `Reports/req-90-92-*`, `Reports/req-92-*`, and
  `Reports/req-94-*` file. No unrelated source modifications were found.
- All historical/raw Req91 reports except the two explicit staging-manifest entries.
  They include superseded counts, intermediate failures and workstation snapshots.
- Every `.env` file, `.req91-local/**`, generated `dist`, `node_modules`, temporary
  MongoDB data/browser profiles, credentials, session secrets and process leases.
- No package manifest/lockfile changes, refund/cancellation feature changes or
  Requirement 94 branch changes are included.

Requirement 117 reports remain unchanged (SHA256):

- backend: `5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63`
- regression: `903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`

## Outstanding acceptance/deployment gates and repository risks

1. Actual Paymob test merchant credentials/identity, intention/hosted checkout
   response contract and billing-field acceptance, callback HMAC and authenticated
   inquiry delivery over reviewed public HTTPS have not been tested against Paymob.
2. Provider-side single-capture and authoritative order-finality/recovery guarantees
   are not proven by mocks. Unknown/expired/processed orders remain reserved; no
   replacement order or wallet switch is silently enabled. A second verified
   capture/reversal produces a review hold, not duplicate activation.
3. Financial execution remains deliberately local-only. Shared/production rollout
   requires reviewed wallet/billing sources, indexes/transactions, session/proxy/
   callback configuration and explicit activation. No unsafe deployment bypass added.
4. Req94 paid-receipt consumer integration remains separate; the evidence producer
   is tested without modifying that requirement's branch.
5. Current `npm audit --omit=dev`: **17 existing production advisories** (9 high,
   7 moderate, 1 low, 0 critical). No dependency was added/changed by this follow-up;
   remediation and deployment/security-policy acceptance need a separate review.

These external/repository items are not solved by the mock website follow-up.
Do not represent this review as approval to deploy real financial execution or
as proof that the full third-party gateway requirement has external acceptance.
