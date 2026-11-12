# Requirements 95 and 96

## Original specifications

Source: `/Users/karenossama/Downloads/Advanced Computer Lab/uni scheduling system.xlsx`, first worksheet, rows 96 and 97. The two capitalizations of the Downloads folder resolve to the same workbook on this Mac. The worksheet provides stakeholder, action, dependency and extra rules; it does not provide separate numbered acceptance criteria for these requirements.

**95**, Sprint 2, 3 marks, depends on **82**:

- Stakeholders: **Advising Student / Advisor / Coordinator**.
- Action: **view the status and decision history of an extra-hours request**.
- Full extra comment: **The history shows the Coordinator decision and whether the request is Awaiting Payment Choice, Paid, Deferred to Next Installment, Failed, Cancelled or Refunded.**

**96**, Sprint 2, 2 marks, depends on **90**:

- Stakeholder: **Advisor**.
- Action: **withdraw an extra-hours request before Coordinator approval**.
- Full extra comment: **An approved, rejected, paid or deferred request cannot be withdrawn. Approved requests use the cancellation or refund flow.**

Related original requirements reviewed: 82 (reasoned reopening of a processed schedule), 83 (eligibility, three-hour reservation, prices and 34-hour maximum), 87 (Coordinator decision and required response note), 88 (approved itemized student view), 90–94 (payment choice, payment, deferral, retry and confirmations), 97–102 (financial history and reversal), 117/119/120 (event notifications). The written dependency of 95 is **82**, even though its action concerns Extra Hours; this is preserved as written and no additional reopening rule is inferred. Both dependencies are already implemented in this branch's base.

Repository cross-checks included the 83–88, 90, 91, 92 and 94 contracts; the models, service policies and notification contracts; and local teammate branch references for Requirements 92, 94, 97 and 102. `origin/feature/req-92-final-audit-follow-up`, `origin/feature/req-94-extra-hours-payment-confirmation-complete`, `origin/feature/97-extra-hours-financial-history` and `origin/feature/102-reverse-extra-hours-financial-action` are ancestors of HEAD. Existing integrated implementations were reused without switching branches, fetching, cherry-picking or merging.

## Implementation

95 reuses the existing statusHistory audit events and introduces a history presenter and authenticated `GET /api/extra-hours-requests/:requestId/history`. Advising Students can read the history of their own requests in every state; Advisors retain the existing requesting-Advisor ownership restriction; Coordinators can review requests. A dedicated history endpoint avoids broadening Requirement 88's approved-only itemized view. It exposes current request/Coordinator/settlement status and recorded event type, value, time and note, without financial account data or actor credentials. It remains usable when legacy monetary evidence is incomplete.

Advisor/Coordinator details and approved student details show a shared history section. Every student card also links to a dedicated history page, including undecided, rejected, withdrawn and cancelled requests. Current states remain visible when a legacy record has no history; missing historical events are not invented. Existing typography, theme classes, badges, buttons and Cairo date formatting are reused. Notes render as escaped React text.

96 adds authenticated, Advisor-only `POST /api/extra-hours-requests/:requestId/withdraw` with a strict body containing only `expectedUpdatedAt`. It reuses requesting-Advisor ownership, the Student concurrency lock and a MongoDB transaction. Only SUBMITTED/PENDING/NOT_STARTED requests without a payment choice, settlement option or payment review hold qualify. The version and state are compared again in the atomic update so approval/withdrawal races have one winner.

Withdrawal sets WITHDRAWN, fills the existing withdrawnByUserId and withdrawnAt fields, appends an audit event, and preserves itemization, original history, Coordinator decision and settlement status. The existing reservation query then excludes the withdrawn request. No financial, payment, installment or schedule records are touched. No new notification event is invented: the original notification requirements do not specify extra-hours withdrawal notifications.

The Advisor details page offers explicit confirmation, duplicate-submit protection, progress, unmount cancellation, failure feedback and refresh after success. Decided/settled/held requests do not offer withdrawal. Authentication and global CSRF protection apply through the existing route mount.

## Verification

- Final backend and notification regression suites: **400 passed** (267 Extra Hours service/policy/HTTP/payment/deferral/confirmation/student checks and 133 notification checks).
- Frontend Extra Hours and student UI suites, run sequentially: **126 passed**.
- Production frontend build: **passed**.
- Changed client files: repository ESLint configuration **passed**.
- Changed server files: ESLint recommended Node rules, allowing the repository's existing underscore-prefixed unused callback argument convention, **passed**. The temporary lint configuration lives outside the repository because the server has no ESLint configuration.
- `git diff --check`: **passed**.

New backend coverage includes history ownership and each settlement status, legacy inconsistent money, withdrawal audit/allowance release, unauthorized roles and other Advisors, strict request validation, stale versions, all prohibited states, repeat withdrawal, transactional rollback, withdrawal/approval races, actual HTTP routes, and ObjectId assignment normalization. New frontend tests render history/card links and exercise confirmation, duplicate-click protection, progress, success refresh, stale-state error display, retaining the request and abort on unmount.

Tests use injected models and isolated in-process HTTP servers. No test connects to the existing Atlas database. A separate raw-driver script performs only the explicitly requested read-only investigation. No fixtures were seeded, deleted or reset.

Initial HTTP test attempts were blocked by sandbox loopback restrictions and then passed with loopback access. A concurrent frontend run stalled and reported a student-page test failure; that test passes alone and the complete sequential run passes. No application behavior was changed to mask it. Replica-set concurrency is modeled by the injected serial transaction fixture; an actual disposable replica-set race has not been run. The authenticated manual browser walkthrough was completed by the user as documented below.

## Completed manual browser testing

The user completed the following checks through the website on `feature/sprint2-req95-96`:

- Student viewed pending and paid Extra Hours request histories.
- Advisor viewed request history and successfully withdrew an eligible pending request.
- Student and Coordinator saw the withdrawn request; the user also confirmed it appeared in the Advisor list.
- Coordinator viewed approved and withdrawn request histories.

The successful withdrawal was Samir Evaluation 4's request `6af5aafe64c2c17cca0e7406`, performed by Evaluation Advisor 1 on **12 November 2026 at 21:47 Cairo time**. Final read-only verification confirmed the recorded timestamp `2026-11-12T19:47:00.887Z`, the withdrawal audit event and the released reserved hour. Samir now has **2 reserved hours**, with **1 hour remaining** under the standard three-hour allowance, subject to other eligibility checks.

Backend authorization/status validation and isolated tests confirmed that Advisors cannot withdraw approved, rejected, paid, deferred or already-withdrawn requests. Coordinator approval and rejection both reject withdrawn requests with HTTP 409 (`REQUEST_ALREADY_DECIDED`) before writes; the UI hides those decision controls. No live mutation endpoints were called during final verification.

Deferred, cancelled and refunded states were verified against existing records and the history presenter/rendering coverage. No live request had settlement status `FAILED`; backend and frontend regression tests cover its display without creating a record. All final verification checks listed above passed. The investigation/reset work remains separate from this user-performed manual withdrawal.

## Recommended Requirements 95/96 commit files

- `client/src/App.jsx`: student history route.
- `client/src/api/extraHours.js`: history and withdrawal API calls.
- `client/src/features/extra-hours/ExtraHoursHistory.jsx`: shared history and student history page.
- `client/src/features/extra-hours/ExtraHoursWithdrawal.jsx`: Advisor withdrawal UI.
- `client/src/features/extra-hours/ExtraHoursDetails.jsx`: staff history/withdrawal integration.
- `client/src/features/extra-hours/StudentExtraHoursCards.jsx`: history navigation for every status.
- `client/src/features/extra-hours/StudentExtraHoursDetails.jsx`: history on approved details.
- `client/test/extraHours95and96.test.js`: frontend regressions.
- `server/src/controllers/extraHoursController.js`: history/withdrawal handlers.
- `server/src/routes/extraHoursRoutes.js`: authenticated routes and role gates.
- `server/src/services/extraHoursPolicy.js`: reusable history presenter.
- `server/src/services/extraHoursService.js`: history ownership and transactional withdrawal.
- `server/src/validation/extraHoursSchemas.js`: strict withdrawal validation.
- `server/test/extraHours83to88.test.js`: expanded isolated service/HTTP regressions.
- `docs/contracts/requirements-95-96-extra-hours.md`: this contract and verification report.

## Investigation-only files kept separate

The complete working-tree review found no unrelated application changes. Keep these two files outside the Requirements 95/96 implementation commit:

- `docs/investigations/extra-hours-evaluation-readonly-2026-11-12.md`: retain as a separate investigation deliverable, including the corrected manual-withdrawal outcome and remaining approval-gated reset proposal. It contains environment-specific record IDs and financial links beyond the feature contract.
- `server/src/scripts/inspectExtraHoursReadOnly.js`: retain locally, unstaged, as an investigation-only diagnostic. It uses raw-driver read operations and suppresses credentials/session identifiers, but reads the configured shared database, inventories evaluation records and inspects session account identities. It is not required by the application or tests and should not be bundled into the feature commit. Any future inclusion should be reviewed separately.

Neither file was deleted or staged. The recommended feature commit contains the 14 implementation/test files above and this contract (15 files total). The investigation report can be reviewed separately without changing feature functionality.

## Remaining limits and dependencies

Requirements 95/96 need no schema migration. Transactions require the same transaction-capable database used by existing Extra Hours writes. Older audit gaps are displayed honestly rather than backfilled. The existing >3-hour graduation-evidence ambiguity is unchanged.

No genuine application bug was confirmed for Samir; no authorization change or assignment rewrite was made. The historical browser identity and request parameters remain unverified; the live assignment matches Advisor 4 and a later successful Advisor 4 submission exists. See the investigation report for the session evidence and recommended identity check.

Reset work remains investigation only. Approved requests cannot use Requirement 96. Requirement 102 requires an already cancelled request, and the repository has no approved-request cancellation route. Nadia's older Paid record lacks financial evidence and needs reconciliation. These are reset blockers, not reasons to weaken withdrawal or erase financial history. The remaining record-by-record reset proposal requires explicit user approval and resolution of these prerequisites before any further writes; the user's completed Samir Evaluation 4 manual withdrawal is recorded above and excluded from further reset actions.

All changes remain uncommitted on `feature/sprint2-req95-96`. No `.env` edits, commits, pushes or merges were performed.
