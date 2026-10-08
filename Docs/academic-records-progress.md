# Requirements 54–56: independent preparation

Not integrated; these requirements are not complete. No endpoint, route, authentication substitute, model change, seed data or dependency was added. Work remains on the existing feature/50-53-advising-directory branch; branch naming can be coordinated before review.

## Implemented

- `server/src/services/academic-records/records.js`: pure record preparation and year-specific transcript grouping. Retains regular, first-makeup and second-makeup records in Winter/Spring/Summer order, including failed/unattended attempts. Missing referenced courses/terms fail explicitly instead of silently losing rows.
- `readAcademicRecords.js`: unmounted database read service using canonical models and limited projections. GPA/hours are supplied values. Current courses come only from a processed advising schedule in an explicitly supplied term; without a term they are unavailable. A known term with no processed schedule produces an empty current-course list under the provisional processed-registration rule.
- `AcademicHistory.jsx` and `AcademicCourseTable.jsx`: academic summary and completed/current/remaining tables, including missing/loading/error states. Completed courses currently show all explicitly COMPLETED attempts, not a calculated final grade.
- `AcademicTranscript.jsx`: controlled attended-year selection, result groups and loading/error states. It rejects mismatched student/year data for display. A parent must own requests, selection, cancellation and retry. PDF control is disabled until a download callback exists; it does not generate a PDF.

These are internal data/view interfaces, not approval of a shared API contract. Backend records retain canonical enum values pending the approved boundary adapter.

## Decisions still unresolved

- Remaining curriculum: elective placeholders, transfer equivalency and undeclared-major policies are not defined sufficiently by the models. The database service returns remainingCourses: null. The pure formatter accepts an explicitly resolved remainingCourseIds list from a future academic-policy service; it never infers that every catalogue elective is mandatory.
- Completed display: keep all successful attempts provisionally. A later final-grade/repeat policy may change the completed summary, but must not discard original transcript attempts.
- Attended years currently mean years represented by courseRecords. Years with attendance but no recorded attempts need an agreed source. Years are sorted as supplied strings; chronological order requires a standardized year format.
- Current-course interpretation remains provisional: processed schedule only. Reopened schedules may need historical registration data; the current Schedule model alone does not establish it.
- PDF library and visual template need approval. A real PDF renderer should consume buildTranscript output, and the protected endpoint must independently validate access and year. No browser-print substitute is provided.

## Required integration and authorization

Use trusted authenticated identity. Advising students can read/download only their own records; advisors and coordinators can access advising-student records under the requirements. The internal service does not enforce this and must not be mounted directly. No administrator bypass. Missing advising student returns null for the controller's 404 handling.

Add strict Zod validators, controllers, error mapping, protected routes, feature API modules and shared-layout pages after the contract is approved. Student identity for ownership comes from the database, not client actor/owner fields. For requirement 56, verify PDF bytes/content type, filename, pagination, selected year, denied access and consistency with the displayed transcript.

## Verification

Pure Node tests in records.test.js cover year separation, failed/unattended attempts, makeup attempts, preserved grades/zeros, course metadata, missing references and empty history. Database execution, authorization, JSX build/rendering, browser interaction and actual PDF generation remain unverified.

Native transcript select is a temporary feature-local control pending the approved shared form components. No dependencies or shared UI primitives were changed. Retain AI chatlogs for the course.
