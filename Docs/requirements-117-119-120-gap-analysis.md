# Requirements 117, 119 and 120: specification and implementation audit

This is the initial pre-implementation audit. The user subsequently authorized integration with existing workflows, excluded Requirements 80–82, and confirmed that no new pending financial-reversal workflow should be invented. See [the implementation and verification report](requirements-117-119-120-implementation.md) for the current outcome, limitations and test results. Statements below about pending clarification and code not yet changed describe that earlier checkpoint.

## Repository checkpoint

- Branch: `feature/sprint2-req117-119-120`, created directly from fetched `origin/main`, `fddf6bab3bc9762be92ec2b6974f74ffb56fc35b`.
- The original working tree was clean. Local `main` was not advanced or used as the branch base.
- Extra Hours commit `b2c0946` is an ancestor of the new branch; its committed work is preserved.
- No commit, push, merge, environment-file change, database connection, fixture creation, or financial operation was performed.

## Authoritative sources

Original workbook: `/Users/karenossama/Downloads/Advanced Computer lab/uni scheduling system.xlsx`, first worksheet, Excel rows 118, 120 and 121. The IDs in column one are 117, 119 and 120; Excel row numbers are one greater than requirement IDs. These statements match `server/evaluation/sources.json` exactly. The workbook's comments supply the additional acceptance criterion for 117; comments for 119 and 120 are empty. No additional acceptance criteria should be attributed to those empty cells.

The folder is accessible. It also contains `report.xlsx`, `Final Schema.html`, `ACL_Sprint_1_Requirements.txt`, the shared authentication contract and course/team/Git documents. Both workbooks were searched for the requested IDs. No files need to be supplied merely for filesystem access.

All three requirements explicitly depend on Requirement 5: "view my in-app notifications and mark them as read", for Normal Student / Advising Student / Advisor / Coordinator / Administrator. Their dependency on the event-producing workflows below follows from their required events; it is not an additional explicit dependency cell in the workbook.

## Requirement 117

Role: **Normal Student / Advising Student**.

Exact statement:

> receive notifications about open or completed group-based schedule swaps, advising schedule review and slot-change decisions, schedule processing or reopening, extra-hours decisions, payments, deferred charges, refunds, graduation-plan decisions and exit-exam decisions

Exact additional acceptance criterion:

> Only events relevant to the student's type and own requests are sent.

Existing main: authenticated notification list and mark-read API, ownership filters, pagination, validation, Notification model, responsive NotificationsPage and navigation. The page uses shared UI/theme tokens. Current main has no business-event notification producer for these categories.

Gina's unmerged branch `origin/feature/req-117-clean-start-20261016` ends at `dbd2fd4`. Relevant original commits: `57b12ba`, `dbd2fd4`. It contains standard-schedule processing notifications, swap opening/completion notifications, insert-only delivery, deduplication/index readiness and focused tests. Preserve and selectively adapt this implementation; do not replace current service files wholesale with older branch versions.

Current event coverage gaps:

| Event | Current main integration point or dependency |
| --- | --- |
| Standard schedule processed | `studentScheduleService.js`, assignment transaction exists; notification absent. |
| Swap opened/completed | `swapRequestService.js`, real submission/completion exist; notifications absent. Normal students only; completion concerns both participants. |
| Advising schedule ready for review | Requirement 80 transition is absent. Validation and read visibility exist but do not produce the transition. |
| Advising schedule processed | Requirement 81 transition is absent. Standard schedule processing is a different operation. |
| Advising schedule reopened | Requirement 82 transition is absent. History supports REOPENED records but has no producer for the transition. |
| Slot-change decisions | `staffSlotChangeDecisionService.js` exists; notification absent. |
| Extra-hours decisions | `extraHoursService.js` exists; notification absent. |
| Wallet/gateway payment | `extraHoursWalletPaymentService.js` and `extraHoursHostedPaymentService.js` persist settlement/evidence; notification absent. Emit only after verified successful settlement, not checkout creation. |
| Deferred charge | `extraHoursDeferralService.js` posts an authoritative charge transactionally; notification absent. |
| Refund | `extraHoursFinancialReversalService.js` refunds transactionally for eligible cancelled requests; notification absent. No application operation setting the related request to CANCELLED was found. |
| Graduation-plan decision | `graduationPlanService.js` implements accept/reject; notification absent. Rejection returns the plan to a private advisor draft, so notification text must not expose private draft contents. |
| Exit-exam decision | `exitExamService.js` implements decisions; notification absent. |

Relationships: Notification.recipientUserId references User; student event ownership resolves through Student.userId and the relevant request's student reference. Schedule, SwapRequest, SlotChangeRequest, ExtraHoursRequest, ExtraHoursFinancialRecord, GraduationPlan and ExitExamRequest supply event identities. Notification.relatedEntityId is a generic ObjectId paired with relatedEntityType, not a populated model reference.

Required implementation rules: keep student-type and ownership checks in the existing authoritative workflows; retain their authorization, deadlines, validation and state guards. Integrate notifications with successful writes, using the same transaction where available. Invalid actions, failed writes and reads must not fabricate events. Preserve read state on delivery retry. Test recipient isolation, duplicate/retry behavior and each event. The exact final design of missing lifecycle operations needs an explicit scope decision before expanding this task to implement Requirements 80–82.

## Requirement 119

Role: **Advisor**.

Exact statement:

> receive notifications when I am assigned an advising student or when an assigned student submits or withdraws a slot-change request

No additional comments/acceptance criteria are specified in the workbook.

Gina's unmerged branch `origin/feature/req-119-advisor-notifications` ends at `f463377`; implementation commit `951fb17` adds assignment/reassignment notifications inside the existing transaction, with retry-stable event identity, insert-only delivery, uniqueness/startup readiness and tests. Her report correctly identified slot-change submission/withdrawal as missing in that older checkout.

Current main now implements both slot-change operations in `slotChangeRequestService.js`. Submission uses a database transaction, checks the advising deadline and READY_FOR_STUDENT_REVIEW schedule, and creates a pending request. Withdrawal conditionally changes the student's own PENDING request to WITHDRAWN; it is currently not transactional. Neither operation sends notifications. Advisor assignment in `advisingStudentService.js` also lacks Gina's notification integration.

Required backend gaps: selectively restore assignment notification integration, resolve the assigned Advisor through Student.assignedAdvisorId, attach submission delivery to the existing transaction, and make withdrawal plus notification atomic without changing its ownership/state behavior. Do not notify previous or unrelated Advisors, use client-supplied recipients, or notify on rejected/duplicate transitions. Existing notification frontend/API can display these events; a separate screen is unnecessary.

Relationships: Student.assignedAdvisorId references the Advisor's User identity; SlotChangeRequest.studentId references Student and scheduleId references Schedule. Notification targets that Advisor's User ID and links to Student or SlotChangeRequest. Submission's upstream READY_FOR_STUDENT_REVIEW producer remains absent under Requirement 80.

## Requirement 120

Role: **Coordinator**.

Exact statement:

> receive notifications when a graduation plan is submitted or when an exit-exam, mandatory-course removal, extra-hours or financial-reversal request requires action

No additional comments/acceptance criteria are specified in the workbook.

Gina's unmerged branch `origin/feature/req-120-coordinator-notifications` ends at `0616279`. It implements graduation-plan submission notification delivery and transactional submission, with tests. Her report records an earlier team decision to use exactly one active Coordinator, with explicit errors for missing/ambiguous recipients. That is evidence from her report, not a workbook acceptance criterion. Preserve this routing behavior when adapting her code unless the team supersedes it.

| Event | Current main status and gap |
| --- | --- |
| Graduation plan submitted | Real draft/final submission in `graduationPlanService.js`; Gina's notification/transaction additions are not merged. Adapt them to current code, including rejection/resubmission. No event for private draft saves. |
| Exit-exam request | Real submission in `exitExamService.js`; notification absent. Request persistence currently has no transaction with notification delivery. |
| Mandatory-course removal | Real submission in `mandatoryCourseRemovalSubmissionService.js`; notification absent. Retain assigned-Advisor, eligibility and duplicate-pending checks. |
| Extra-hours request | Real submission in `extraHoursService.js` and Bachelor Project helper; notification absent. Reassess actual current paths rather than relying on Gina's historical pricing/controller blockers. |
| Financial-reversal request requires action | No pending financial-reversal request submission/decision workflow exists. Immediate reversal is implemented by Requirement 102. Missing business specification described below. |

Relationships: GraduationPlan, ExitExamRequest, MandatoryCourseRemovalRequest and ExtraHoursRequest identify the actionable work. Delivery targets active Coordinator User identity; notification input must not choose recipients. Reuse shared authenticated notification frontend/API, and keep business permissions in the submitting routes/services.

### Specification gap requiring clarification

Requirement 102 says:

> refund a paid extra-hours charge or cancel an unpaid deferred charge for an eligible cancelled request

Its comments require wallet refunds, no double refunds, cancelling unpaid deferred charges without wallet credit, revoking related hours/unapplied additions, and retaining history. The existing route performs that action immediately for Coordinator/Administrator. The reversalRequestedByUserId and reversalRequestedAt fields are populated on the completed reversal record, not by a prior actionable request. No request cancellation producer was found either.

Requirement 120 needs an event when a financial-reversal request requires action. The documents reviewed do not define who submits that request, its eligibility, pending state, cancellation transition, or whether an eligible cancellation should itself create Coordinator work. Emitting an action-needed notification after the reversal has already completed would not satisfy that wording. Inventing a student refund request or a new approval workflow would add unspecified business rules affecting financial records.

Clarification requested: identify the intended trigger, authorized submitter, and pending request workflow; or confirm that notification should be triggered when an eligible cancelled request first requires reversal, and define the cancellation operation. Separately confirm scope for implementing missing Requirements 80–82 versus leaving their notification triggers blocked until those workflows are merged.

## Verification and current deliverables

This is a specification/audit checkpoint, not a completed implementation. Only this report was created. No feature code has been changed while the missing business rule is pending. No automated test pass/fail claims are made; tests, lint and production build have not been run for a feature implementation. A subsequent implementation must run the requested backend/frontend/regression/security checks and whitespace validation.

No isolated database has been created. Actual transaction, rollback, concurrent delivery and index tests will require an approved isolated replica set; do not use shared Atlas, production financial records or environment-file edits. Database-free tests can run without that approval.
