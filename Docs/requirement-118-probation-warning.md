# Requirement 118: probation warning email

## Status

**Blocked — reusable decision and delivery logic is implemented, but no authoritative production workflow currently records finalized probation assessments or calls it.** Requirement 118 must not be reported complete until that workflow is supplied and integrated.

The official source is `server/evaluation/sources.json`, Requirement 118. It applies to an Advising Student after the second consecutive probation semester. The comment says the warning should state that continued probation in the following semester may expose the student to termination. It does not specify appeal steps, a deadline, or a lifetime warning limit.

## Repository investigation

The following existing files were inspected:

- `server/src/models/Student.js`: defines `academicStanding`, `academicStandingHistory`, and the `probation` / `good_academic_standing` values.
- `server/src/models/AcademicTerm.js`: defines validated `YYYY/YYYY` academic years and `WINTER`, `SPRING`, `SUMMER` seasons.
- `server/src/services/advising-directory/readAcademicHistory.js`, `server/src/services/academic-records/records.js`, and `server/src/services/academic-records/readAcademicRecords.js`: read and present academic history; they do not assess or write standing.
- `server/src/services/student-management/readDetails.js`, `server/src/services/student-management/query.js`, `server/src/controllers/studentManagementController.js`, `server/src/routes/students.js`, and `server/src/validation/studentManagementSchemas.js`: student-management is read-only.
- `server/src/services/academicTermService.js`, `server/src/controllers/academicTermController.js`, and `server/src/routes/academicTerms.js`: manage term metadata, not final grades or student standing.
- `server/src/controllers/profile.controller.js` and `server/src/routes/profile.routes.js`: read the current standing for a profile.
- `server/src/services/advising-directory/advisingAcademicRules.js`: uses GPA for credit-hour guidance; it does not set `Student.academicStanding`.
- `server/src/services/mailer.service.js`: existing Nodemailer transport and `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, and `EMAIL_PASS` configuration.
- `server/src/models/Notification.js` and `server/src/services/studentFeatureService.js`: existing notification storage supports unique event keys and `EMAIL` delivery status.
- `server/src/index.js`: initializes the shared Notification indexes at startup.

The only application code assigning `academicStanding` or populating `academicStandingHistory` is evaluation/seed data. Student records and historical academic records have no production status-assessment writer, semester-finalization route, or trigger. The evaluation fixtures are not an authoritative workflow.

## Reusable logic and required integration

`server/src/services/probationWarningService.js` provides:

- Chronological term ordering by academic year and `WINTER` → `SPRING` → `SUMMER`, including adjacency across academic years.
- Fail-closed checks for an active Advising Student, current standing, distinct and valid term assessments, latest-term consistency, and consecutive probation history.
- One event at the transition into the second consecutive probation semester; continued probation in the third or later semester does not create another event for that streak.
- A unique EMAIL Notification event keyed to the student and qualifying second semester, using the existing recipient/channel/event unique index.
- Recipient resolution only through `Student.userId` to an active STUDENT account. The caller cannot supply an email or recipient.
- Email dispatch after the qualifying notification event is recorded. Provider failures mark the event `failed` and surface an error without changing academic records.

The future authoritative academic workflow must call `deliverProbationWarningAfterCommit({ studentId, academicTermId })` **only after** its transaction successfully commits the finalized `Student.academicStanding` and corresponding `academicStandingHistory` record. The service intentionally does not create a route, choose an assessment actor, or change standing.

The event key permits a new warning for a later, separate two-semester probation streak after good standing resumes; the workbook does not specify a lifetime suppression rule. No warning is emitted again while the same probation streak continues beyond its second semester.

## Email and UI

The warning uses the existing Nodemailer transport. Real sending requires the existing `EMAIL_HOST`, `EMAIL_USER`, and `EMAIL_PASS`; `EMAIL_PORT` defaults to 587 and uses TLS when set to 465. `EMAIL_TEST_RECIPIENT` is not used for this warning, so the linked student's GUC email remains the destination. Automated tests use an injected mock transport. No frontend was added because the official criterion is email-only.

The service is post-commit but there is no production caller, delivery worker, or real provider configuration verified in this worktree. A failed event is recorded as `failed` and is not automatically retried; delivery recovery policy remains an operational integration requirement.
