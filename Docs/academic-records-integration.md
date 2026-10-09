# Requirements 54–56 integration

## Implemented in this change

- Academic history, transcripts and PDF downloads have their own database-backed session policy: active coordinator, active advisor with active membership, or an advising student reading their own record. Administrators and normal students have no bypass. The directory remains advisor-only.
- `me` resolves the student's internal ID from the authenticated account. It is never an identity supplied through a header or body.
- History returns `availableYears` from all recorded attempts, including failed/unattended results, and `availableTerms` for explicit term selection. Transcript years must be consecutive and present in recorded history.
- Current courses use only a processed advising schedule for the selected term, deduplicate course identities, and reject missing/cross-term references. Draft/review schedules are excluded.
- PDF downloads use PDFKit (approved by the user as covered by Yasmin's approval) and the same transcript read service. Responses use PDF content type, attachment disposition and no-store. Errors remain JSON and the client decodes blob errors.

## Routes

- Advisor: `/advisor/students/:studentId/academic-records`, linked from directory details.
- Coordinator: `/coordinator/students/:studentId/academic-records`.
- Advising student: `/student/academic-records`.
- Existing API prefix retained: `/api/advising-students/:studentId/academic-history?termId=...`, `/transcript?academicYear=...`, `/transcript/pdf?academicYear=...`.
- On these three subresources, `:studentId` accepts `me` for self-access. Other directory endpoints still require Mongo IDs.

## Differences from the earlier proposed contract

The existing API prefix and flat response were preserved for compatibility rather than migrating to `/api/students`. History without a term provides metadata and historical records, with an explicit select-term note instead of claiming there are no registrations. Selecting a term supplies current courses. This additive behavior should be included in the shared contract review.

PDF reads fresh data through the same service as the displayed transcript; it is not a versioned snapshot. If another process changes records between viewing and downloading, the downloaded values reflect the newer records.

## Still needs coordination / verification

- Scheduling owner: confirm processed Schedule is authoritative after reopening. No permanent registration ledger was invented.
- Farida/schema owners: remaining courses still use the existing major-only catalogue calculation. Faculty-wide placements, electives, transfer equivalencies and undeclared-major policy are not resolved by this change.
- Gina/Yasmin: shared navigation and login landing pages should link student/coordinator records. Existing login remains untouched. Replace feature-specific session loading with shared helpers once compatible helpers are available.
- Bunled Unicode TTF font asset: PDF generator now supports custom font configuration (`TRANSCRIPT_PDF_FONT_PATH`); adding a bundled font asset (e.g. Amiri or Noto Sans) to the repository requires Yasmin's asset approval.
- Final browser end-to-end user evaluation with seeded database.

## Validation

- **24 feature tests passed** (16 backend tests covering access policy, year options, registration deduplication, multipage PDF generation, processed-schedule fixture, pending-request pipeline stages, query validation, and 8 frontend tests covering directory state, filter combinations, and presentation formatting).
- Frontend production build (`npm run build --workspace=client`) succeeded with zero errors.
- No Git write commands, commits, pushes, database resets, or unauthorized dependencies were executed.

Keep this conversation for the course AI chatlog, with secrets removed. No Git writes, seeds, account changes or shared model changes were performed.

## Requirement 54 decisions from Farida (8 October 2026)

- Remaining catalogue lookup includes major-specific and faculty-common placements; major placement takes precedence for recommended semester. Completed records are excluded, without duplicating courses matching both placements.
- The existing API remainingCourses array is preserved. The frontend separates ELECTIVE courses into Available Elective Choices and displays non-electives separately. An empty list does not establish degree completion. No elective quotas or fulfilment calculations are inferred.
- Transfer credit counts only through explicitly recorded completed Course references. The transfer advising reason does not establish equivalency or recognized credits.
- Undeclared-major curriculum selection remains unresolved: major is required and an undeclared-reason seed record has DMET stored. The advising reason does not override major. No schema change is made.
- A future elective-fulfilment calculation would require an approved curriculum-level quota/slot rule; no additional persistent field is needed for the current display correction.

### Browser verification and data limitation

Advisor access to another advisor's student, coordinator access, student self-access, cross-student denial, normal-student denial, processed-term registrations, empty-term switching and persisted reload were verified against the connected frontend. The sampled database has 60 CS placements, 3 DMET placements and no MET placements; this prevents live verification of faculty-common curriculum coverage. Schema/seed owners should correct or complete curriculum data through the coordinated process. No database records were edited during these tests.


## Requirements 53–54 follow-up (9 October 2026)

- Removed the unsupported four-elective/sixteen-credit quota, progress bar, and fulfilment claims.
  Available elective choices remain visible regardless of how many completed elective attempts exist.
  Missing recommended semesters show Not available rather than an invented semester range.
- Clarified that transfer credit counts only through explicit completed records, and undeclared-major
  curriculum selection remains pending. No new curriculum, schema, quota, or equivalency rule is added.
- Coordinator academic-record links are supplied only from the coordinator student directory and
  displayed only for advising students. The shared student-details component no longer constructs
  a coordinator link for administrator viewers or normal students. Server permissions remain authoritative.
- Added links to existing advisor/coordinator schedule pages. Academic-record return navigation now
  goes to the coordinator student directory or the student's schedule as appropriate.
- Fixed the missing closing dl tag in the older academic-records component so feature lint can run.
- User explicitly cancelled the snapshot implementation. Current courses continue to come only from
  processed schedules; revision states show a notice instead. No snapshot field or migration remains.
  Communicate this scope decision to Yasmin to reconcile her earlier snapshot recommendation.

Verification: 33 focused feature tests passed; frontend production build passed (bundle-size warning);
feature-scoped ESLint passed; rendered component checks passed for electives after four completed
attempts, absence of quota claims, revision notice, and academic-record link visibility. The running
API returned 200 for health and 401 for unauthenticated directory, history, transcript, and PDF reads.
Browser automation failed to initialize, so a fresh authenticated browser walkthrough is still pending.

Remaining: workflow field writers and their integration tests (workflow owners); Req 52 term/pending
stage definitions (Yasmin/request owners); complete MET/DMET evaluation data and undeclared-major
rule (Farida/schema owners); authentication review (Gina/Yasmin). Current checkout uses a replacement
CSRF implementation and updates login context; the old generateToken defect is no longer a current
finding. Authentication mutation exemptions still need owner review. No authentication changes were
made in this follow-up. Do not treat these checks as full end-to-end completion of requirements 50–56.


### Curriculum clarification pending TA response

The supplied curriculum shows two elective slots in semester 9 and two in semester 10 for each of CS and DMET, within faculty MET. The UI now states this as curriculum context, without assigning a missing recommendedSemester to a particular elective. Four slots are supported by the workbook; the rules mapping distinct completed courses to those slots and the credit interpretation still need TA confirmation. The current choices-only display is retained pending that answer. MET is the faculty, and CS/DMET are majors; undeclared status remains ambiguous when a record already stores a major.


### Connected API verification (9 October 2026)

Using the existing evaluation-account credentials (without seeding or changing academic records),
HTTP checks passed for advisor paginated directory, exact student-number search, empty search,
filter options, details, explicit-term history, attended-year transcript, and PDF attachment/type/signature.
Coordinator history and advising-student self history succeeded; administrator history, cross-student
history, and student directory access were denied. Browser automation again failed at startup, so this
is API verification, not a visual or click-through browser acceptance result.

With a browser-like Origin header, all four tested roles passed token issuance, missing-token rejection,
valid logout, and subsequent /auth/me rejection. The first test-client cleanup omitted Origin and was
correctly rejected with 403; those earlier test sessions were not deleted and will expire normally.
No production account reset or academic-data write was performed. Existing login/reset CSRF exemptions
and session rotation still need Gina/Yasmin review; successful logout does not settle those concerns.
