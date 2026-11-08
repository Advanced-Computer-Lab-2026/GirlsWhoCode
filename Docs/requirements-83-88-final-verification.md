# Requirements 83–88 final verification — 2026-11-08

Branch: `feature/sprint3-req83-88`. This review used source inspection, mocked
persistence, real Mongoose query casting with collection writes intercepted, and
server-rendered frontend tests with mocked boundaries. No Atlas connection, live
submission, decision, settlement, seed, migration or database write was performed
in this review. No commit, push, merge, rebase or PR was made.

## Source of requirements

Reviewed descriptions and Extra Notes for 83–88 in the available original workbook:
`/Users/karenossama/Downloads/Advanced Computer lab/uni scheduling system.xlsx`,
worksheet 1, rows 84–89. Also compared adjacent payment requirements 90–92 and the
existing `docs/contracts/requirements-83-88-extra-hours.md` implementation reference.

## UI refinements

- Coordinator search input, dropdowns and search/reset actions use consistent
  38px heights; labels, padding, focus indicators and responsive grouping align.
- Every list role uses one fixed-size, single-line View details link style with
  unchanged role-specific routes. Narrow tables scroll within their container.
- Coordinator decision and request status have separate labels in list rows;
  settlement has its own column. Details retain independently labelled metadata.
  An Approved/Cancelled/Refunded combination remains three distinct facts.
- Approved details use a compact Payment status section immediately after the
  response, with pending/settled/failed/neutral treatments. Historical explanation
  is integrated instead of stacked in a separate text box. No payment buttons
  were added. Paid/deferred states do not claim the schedule has been updated.

## Requirement verification

| Requirement | Result and boundaries |
| --- | --- |
| 83 | Implemented path passes automated checks: assigned Advisor, term/draft access, published eligible courses, prerequisites, placement, semester, completion, repeated/new pricing, positive bounded hours, totals, reservation limits, probation, 34-hour cap, duplicates and errors. The missing Student timestamp fix still passes actual Mongoose update casting, compare-and-set conflict and rollback tests. Graduating-within-one-year exception remains intentionally blocked pending plan-applicability policy; this is not fully verified fulfillment of that exception. |
| 84 | Coordinator list/detail fields, historical evidence, itemization, statuses, scope and pagination pass automated checks. Previous user manual testing passed; this review did not repeat browser execution. |
| 85 | Exact university ID search passes backend tests; frontend test executes the real search handler and verifies trimming, combined filters and pagination reset. Previous user manual testing passed. |
| 86 | Four filters combine server-side; frontend tests confirm search/filter preservation and Clear Filters. Empty results are helpful. Previous user manual testing passed. |
| 87 | Required trimmed notes, role authorization, approval revalidation of eligibility/prices, optimistic version checks, repeated/concurrent decisions and read-only finalized forms pass. Approval leaves schedule unchanged and unsettled hours unauthorized. Concurrency uses mocked serial transactions, not real replica-set races. User previously reported successful live approval; no real decisions occurred in this review. |
| 88 | Own Coordinator-approved list/detail, itemized piaster-to-EGP amounts, response and historical statuses pass. Other owners and pending/rejected requests are inaccessible. User previously confirmed Layla's historical approvals are visible. Payment-choice mutations are not part of 88 and are not implemented here. |

The latest request to distinguish pending/rejected student requests does not change
Req88's explicit approved-only scope. Coordinator/Advisor views show those decisions;
Student Extra Hours deliberately does not expose pending/rejected resources.

## Test results

- `node --test server/test/*.test.js`: **563 passed, 0 failed**, 10 suites.
- `node --test client/test/*.test.js client/src/features/extra-hours/formSchemas.test.js client/src/features/advising-directory/*.test.js`:
  **133 passed, 0 failed**.
- After adding malformed/missing request-ID assertions to the existing HTTP test,
  `node --test server/test/extraHours83to88.test.js`: **29 passed, 0 failed**.
- Extra Hours client code/API/pages/tests ESLint: passed.
- Modified backend test ESLint with Node globals and existing unused-argument
  convention: passed. There is no repository-wide backend lint script/config.
- Frontend production build: passed.
- Git whitespace/diff check: passed.
- Repository-wide frontend ESLint: **10 errors, 10 warnings**, in files outside
  this change: Sidebar, BachelorProjectAssignmentForm, AdvisingDirectoryPage,
  GraduationPlanPage, MyAssignedAdvisorPage and ResetPassword. These were not changed.

Added frontend coverage executes search, combined filters/reset, role-specific
navigation, independent lifecycle labels, empty states and all eight supported
settlement presentations. Added backend assertions cover malformed detail/decision
IDs (400) and a nonexistent request (404). No backend business code was changed.

## Explicit limits and unresolved policy

- No browser, screenshots, real keyboard/screen-reader pass or layout measurements
  were available. Responsive/focus/label behavior was inspected in source and rendered
  markup only. These tests are not authenticated end-to-end browser verification.
- No verified isolated MongoDB replica set was available. Database integration scripts
  under `server/test/private` and `requirement77Concurrency.integration.js` were not run;
  they can write data and were deliberately excluded. Real transaction contention,
  multi-process races, network/commit failures and rollback remain integration checks.
- Accepted graduation-plan evidence is retained, but current applicability/expiration
  and classification without a plan are not defined. No expiration or exception was
  invented. More than three reserved/requested hours remains blocked.
- Requirement 90 payment choice, 91 wallet/sandbox payment, and 92 confirmed university
  installment settlement are outside this implementation. No completed payment or
  real activation workflow is claimed. Schedule authorization requires a submitted,
  approved, course-specific PAID or DEFERRED_TO_NEXT_INSTALLMENT request; approval
  alone is insufficient. The extra-hours endpoints do not apply schedule courses.

## Exact remaining browser checks

Read-only checks against existing data:

1. Log in as **Evaluation Advisor 2**. Extra Hours → open Mai's existing approved
   1-hour CSEN703 request. Expect EGP 800, approved decision, the actual recorded
   request/settlement statuses, response note and a separately headed Payment status.
   Refresh: the same values remain. No payment button should appear.
2. Advisor → Advising Students → **Mai Mahmoud AdvisingStudent (61-9000)** → Request
   extra hours → **2026/2027 WINTER**. Inspect course checkboxes, requested-hour inputs,
   responsive totals and plan evidence. CSEN703 may now be excluded because the
   existing active approved request reserves it. Select another displayed course
   only to inspect pricing, then navigate away without submitting.
3. Log in as **Coordinator**. Extra Hours → search **61-9000**. Combine requesting
   Advisor, decision, settlement option and settlement status using values from the
   existing row. Expect only matching records. Clear Filters restores all records.
   Search an unknown ID: expect an empty state with Clear Filters.
4. Search **64-20000**. Existing Layla historical approvals should separately show
   Coordinator decision Approved, Request status Cancelled, Settlement status Refunded.
   All View details links should have the same size and focus treatment.
5. Log in as **Layla Evaluation 1**. Extra Hours should retain her own two historical
   approvals and their itemized costs. Paste another student's request detail URL:
   expect not found; do not change records. Pending/rejected resources remain hidden.
6. At desktop and 390px viewport widths, tab through search, filters, links and course
   controls. Expect visible burgundy focus, matching filter heights, no overlapping
   labels/actions and confined table scrolling. Inspect long response notes wrapping.

Write-path checks only in a separately verified isolated test database:

7. As assigned Advisor, use a disposable eligible student with editable draft. Select
   2 new hours plus 1 repeated hour: expect EGP 2,600. Submit once; reload and confirm
   pending/not started, one request and unchanged usable schedule. Test invalid hours,
   unassigned Advisor, probation and non-editable draft (409). Legacy students missing
   updatedAt should submit without a CastError; no manual timestamp repair is needed.
8. As Coordinator, test a blank note, then rejection on one disposable request and
   approval on another. Expect required-note feedback, outcome-specific success,
   read-only finalized response and unchanged usable schedule before settlement.
9. Open one pending disposable request in two tabs; decide in one and submit from the
   stale tab. Expect one saved decision and a conflict. Test simultaneous duplicate
   Advisor submissions: exactly one active request may persist.
10. Request over three total extra hours with and without accepted-plan evidence:
    expect the existing applicability/exception blocker. Test the 34-hour cap. Do not
    force eligibility or manually alter shared data to get past these restrictions.

No further live write-path checks are authorized by this report.
