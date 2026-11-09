# Requirement 92 / main merge review — 2026-11-09

Local merge on `feature/req-92-extra-hours-deferred-payment`:

- Branch HEAD remains `b3f5401` (no merge commit).
- Merged source: `origin/main` at `54a813de0fde7fe6d4a2ad96ac90661aa2589d85`.
- Merge base: `18a4f7e4480446488a8e6036c49b22ec7b3823a4`.
- Command: `git merge --no-commit --no-ff origin/main`.
- All nine conflicts resolved and staged; merge remains open for user review.

## Resolution of the nine conflicts

| File | Reconciliation |
| --- | --- |
| `client/src/api/extraHours.js` | Keep 83–88 CRUD/context/decision API and main's 97/98 financial-history reads; preserve their existing response contracts. Requirements 90/92 retain their separate API modules. |
| `client/src/features/advising-directory/AdvisingStudentSummary.jsx` | Keep main's styled Advisor-only request action, remove the duplicate branch action, preserve nullable auth handling. |
| `client/src/features/extra-hours/ExtraHoursDetails.jsx` | Keep main's accessible back button and Coordinator decision UI; retain the branch's guarded student payment-choice link. |
| `client/src/features/extra-hours/ExtraHoursUI.jsx` | Keep main's optional backButton presentation, preserving other header callers. |
| `client/src/features/extra-hours/extra-hours.css` | Keep main's back-button styling alongside all existing styles. |
| `client/test/extraHoursActions.test.js` | Keep all main assertions, including back-button navigation and accessibility. |
| `server/src/index.js` | Retain 83–88 request routes, 90 choice, 92 eligibility/confirmation and local activation; retain main's financial-record and slot-change routes. |
| `server/src/routes/extraHoursRoutes.js` | Retain all main routes and the branch's explicit Advising Student type guard. Students still cannot create requests or approve them. |
| `server/test/extraHours83to88.test.js` | Retain main's tests with the branch's studentType fixture required by the additional guard. |

The 83–88 service, eligibility policy, validation schemas and request-creation
component are identical to main after reconciliation. No eligibility, price or
billing policy was invented or changed.

## Integration fixes beyond textual conflicts

- `client/src/App.jsx`: removed duplicate lazy declarations and repeated student,
  Advisor and Coordinator routes introduced by automatic merging. Kept one owned
  student list route, shared request details, payment-choice and deferred-review
  routes, as well as main's new financial-history and slot-change routes.
- `client/src/components/layout/navigation.js`: removed the duplicate Extra Hours
  destination; main's financial records and other navigation remain available.
- `client/src/features/advising-directory/AdvisingDirectory.jsx`: main supplied an
  empty Suspense branch for a selected student. The first actual browser run
  reproduced the resulting blank details page and could not create a request.
  Restored the existing lazy student summary, matched ownership/selection data,
  loading/error/retry and back callbacks. Retained the redesigned directory.
- `client/test/studentExtraHours.test.js`: added duplicate-destination regression.
- `client/test/faridaAdminFrontend.test.js`: changed the stale old-header assertion
  to check the actual profile link rendered by main's new AppShell.
- `server/src/services/advising-directory/httpContract.test.js`: updated a stale
  Advisor-only assertion to reflect existing active Coordinator directory access;
  retains inactive-account, non-staff and Advisor-membership rejection checks.
  No application permission was changed.
- Removed trailing whitespace found by the staged diff check in navigation,
  directory, main's removal dialog, slot-change details and profile page. These
  last three files otherwise retain main's incoming implementation unchanged.

Other incoming main files are preserved by the merge. The complete staged file
inventory is `Reports/req-92-merge-changed-files.txt`; it distinguishes imported
main changes from the resolution files described above.

## Final verification

| Check | Actual result |
| --- | --- |
| All `*.test.js` under `server/test` and `server/src` | 889 tests: 885 passed, 0 failed, 4 opt-in suites skipped |
| All `*.test.js` under `client/test` and `client/src` | 203 passed, 0 failed, 0 skipped |
| Verified owned MongoDB replica-set runner with installed Chrome | 28 passed, 0 failed, 0 skipped; includes all four opt-in database suites |
| Production Vite build | Passed after final source changes |
| Targeted frontend ESLint | Passed, including reconciled components, API, navigation and affected tests |
| Changed backend entry point/router syntax | Passed |
| Conflict-marker scan and unmerged index entries | None remaining |
| Staged and working-tree whitespace checks | Passed |

Final raw evidence: `Reports/req-92-merge-backend-final-results.txt`,
`req-92-merge-frontend-final-results.txt`, `req-92-merge-replica-browser-results.txt`,
`req-92-merge-build-results.txt`, and `req-92-merge-lint-results.txt`.
Earlier logs retain the initial stale-test failures; those were corrected and
rerun. Expected negative API scenarios log errors in the real database output;
its final test totals are all passing.

The browser began with zero extra-hours requests. Through normal role interfaces,
the Advisor created a one-hour new-course request, the Coordinator approved EGP
800, and the student selected Pay Later, followed the review link, reviewed the
next installment, acknowledged and confirmed. Refresh retained the outstanding
charge; a repeat confirmation returned 409. Persistence assertions verified one
owned OUTSTANDING 80000-piaster charge linked to DEMO-92-FIRST for the correct term,
one matching ledger record/history entry and immediate course/hour authorization.
Wallet remained EGP 1000. No wallet/gateway mutation or automatic slot assignment
occurred. The suite also verifies authorization, CSRF, strict amounts/ownership,
cancelled/unapproved rejection, installment selection, transaction rollback,
concurrent confirmation and conflicting immediate-payment reservations.

MongoDB used only a verified portable executable and an owned process on
127.0.0.1:27099. Synthetic databases were dropped by suite cleanup; the owned
MongoDB/browser/application processes stopped. No shared Atlas, personal browser
profile, real payment or real obligation was used.

## Remaining limitations and review state

- No unresolved merge, product or billing decision remains for local Requirement
  92. Production/shared activation remains deliberately disabled and still needs
  authoritative installment provisioning, approved billing policy and deployment
  configuration/index review, as documented before this merge.
- Main's `listMyExtraHoursFinancialHistory` in
  `server/src/services/extraHoursFinancialService.js` is an existing empty
  Requirement 97 stub. It was preserved, not implemented as unrelated merge work;
  its history page cannot be claimed functional. Requirement 92's own persisted
  charge read-back passed and does not depend on that service.
- The main-only opt-in Requirement 48 database script was not run against a
  database; its regular service/route tests passed in the combined backend suite.
- Both untracked Requirement 117 reports remain unstaged and byte-identical:
  backend SHA-256 `5EA2ECDDF97FF6768F471860A9714F1F25708225D7556DCFE611B7ECB6F8AA63`;
  regression SHA-256 `903283B66CDDDB2BDCD64BBBDDF0FED1C4187AF08903AD96844BA9A2F4D70C19`.
- No commit, push or PR was performed. Main was not changed. Review the staged
  merge before authorizing a merge commit.
