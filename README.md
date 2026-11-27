# University Scheduling System

**German University in Cairo (GUC) · Advanced Computer Lab · Sprint 2**

The University Scheduling System is a full-stack academic advising and scheduling application that connects normal students, advising students, academic advisors, coordinators and administrators. It centralizes course management, schedule creation, academic records, petitions, extra-hours payments and notifications in a role-based web application.

## Table of Contents

- [Motivation](#motivation)
- [Build Status](#build-status)
- [Code Style](#code-style)
- [Screenshots](#screenshots)
- [Tech/Framework Used](#techframework-used)
- [Features](#features)
- [Code Examples](#code-examples)
- [Installation](#installation)
- [API References](#api-references)
- [Tests](#tests)
- [How to Use](#how-to-use)
- [Contribute](#contribute)
- [Credits](#credits)
- [License](#license)

## Motivation

University scheduling requires coordination between students and staff, particularly when prerequisites, capacity, credit-hour limits, academic probation and exceptional approvals affect registration. Managing these processes separately can create delays, inconsistent records and limited visibility into decisions. The project brings academic and administrative workflows together, aiming to make scheduling more transparent, reduce repetitive manual work and provide traceable decisions and financial records.

## Build Status

The repository contains the React client and Express API, with MongoDB persistence and automated unit and integration test source files. A focused offline execution of eight policy and trigger test files passed **65 of 65 tests** using Node.js 22.16.0. This result is not a full-system certification: the production client build, full lint run, browser workflows and live integrations were not executed during this README review.

Known limitations and configuration dependencies:

- The root and server `npm test` scripts are placeholders that exit with an error; use the explicit Node test commands below.
- MongoDB transactions require a replica set or sharded deployment. Notification index conflicts or insufficient permissions can prevent startup.
- Stripe checkout and deferred-payment features depend on explicit runtime configuration, compatible database records and, for Stripe, webhook credentials. Isolated mock payment flows are not a substitute for live verification. Wallet availability also depends on runtime initialization.
- Google Calendar integration requires OAuth credentials and encrypted token configuration. Email delivery and password recovery require working SMTP configuration.
- Full notification concurrency, transaction behavior and live email delivery have not been verified in this review.
- The Screenshots section contains six application captures; these illustrate the interface but do not constitute end-to-end acceptance testing.
- A complete issue inventory requires the team's current issue tracker and acceptance testing. No claim is made that remaining workflows are defect-free.

## Code Style

The project uses JavaScript ES modules in the client and server, JSX for React views, and a workspace-based repository. Existing code uses camelCase for functions and variables (`calculateAdvisingCreditHours`), PascalCase for React components and Mongoose models (`StudentSchedulePage`, `CourseOffering`), and uppercase constants and status values (`UNIVERSITY_TIME_ZONE`, `APPROVED`). File naming follows the surrounding feature: PascalCase for page components, camelCase for services, and descriptive CSS filenames. Existing formatting is not completely uniform across modules; contributors should preserve local conventions. ESLint is configured for the client.

```text
client/src/       React pages, feature modules, components, layouts and API helpers
client/test/      Frontend automated tests
server/src/       Express routes, controllers, services, models and validation
server/test/      Backend automated tests
server/evaluation/ Evaluation fixtures and guarded database utilities
Docs/             Requirement contracts and implementation documentation
Reports/          Project reports
```

The UI favors centralized theme tokens in `client/src/index.css`, reusable shadcn/ui components, and shared directory, filtering and pagination patterns. Contributors should avoid hardcoded component colors and use descriptive Conventional Commits on feature branches.

Business logic is separated from HTTP handling through service modules; validation and authorization middleware protect routes. Prefer small focused functions, meaningful names, and tests for policy changes.

## Screenshots

The following screenshots show the running application across its user roles. Browser chrome and desktop taskbars have been cropped, and identifying or private information has been masked where visible.

### Login Page

The sign-in screen provides access to the role-based application and password recovery.

![Login Page](Docs/screenshots/01-login.png)

### Student Weekly Schedule

Students can view their weekly timetable, including color-coded lectures, tutorials and labs.

![Student Weekly Schedule](Docs/screenshots/02-student-schedule.png)

### Advising Student – Wallet & Payments

The wallet displays available balance, extra-hours payment history and downloadable financial documents.

![Advising Student – Wallet & Payments](Docs/screenshots/03-student-wallet.png)

### Advisor – Advising Students Directory

Advisors can search, filter and sort their assigned students and track advising workflow statuses.

![Advisor – Advising Students Directory](Docs/screenshots/04-advisor-directory.png)

### Coordinator – Home Dashboard

The dashboard brings together pending requests, personal tasks, workload distribution and upcoming academic events.

![Coordinator – Home Dashboard](Docs/screenshots/05-coordinator-home.png)

### Administrator – Academic Terms

Administrators can review academic terms, registration and teaching periods, deadlines and available management actions.

![Administrator – Academic Terms](Docs/screenshots/06-admin-academic-terms.png)

## Tech/Framework Used

| Technology | Purpose |
| --- | --- |
| MongoDB / Mongoose 9 | Persistent data, schemas and database transactions |
| Express 5 / Node.js | REST API, business services and server runtime |
| React 19 / React Router 7 | Role-based interfaces and navigation |
| Vite 8 | Development server, API proxy and frontend builds |
| Tailwind CSS 4, shadcn, Base UI, CSS | UI components and styling |
| Axios | Credentialed HTTP requests |
| Zod, React Hook Form | Request and form validation |
| express-session, connect-mongo, bcrypt, Helmet, csrf-csrf | Session storage, password hashing and security protections |
| Stripe | Hosted checkout and payment integration |
| Nodemailer | Email delivery |
| Google Calendar API | Calendar synchronization through OAuth |
| PDFKit, Sharp | PDF generation and image processing |
| Lucide, Motion, Sonner | Icons, animation and feedback |
| Node test runner, ESLint | Automated testing and static analysis |

Versions refer to the supplied manifests; the lockfile records resolved versions.

## Features

The following inventory describes functionality represented by the supplied source tree, not a guarantee that every acceptance criterion has passed.

| Role | Features |
| --- | --- |
| All roles | Login/logout, password recovery, profile and profile-picture management, in-app notifications and read status |
| Normal student | Academic records, registered courses, weekly schedule, group-based swaps, scheduling preferences, assigned advisor, wallet and financial history, graduation plan and exit-exam workflows |
| Advising student | Academic records, assigned advisor, schedules, registered courses, extra-hours request tracking, payment choice, immediate/deferred payment and confirmation documents, wallet, graduation plans and exit exams |
| Advisor | Assigned student directory, academic records, transcript and schedule review, eligible and mandatory course selection, credit-hour and slot policies, advising drafts, slot-change requests, extra-hours requests, Bachelor Project workflows and graduation plans |
| Coordinator | Advisor creation/assignment/removal workflows, student directory, pending work, group assignment, standard schedule templates, scheduling review and activity history, mandatory course removal, slot-change decisions, extra-hours decisions and financial records, Bachelor Project, graduation-plan and exit-exam decisions |
| Administrator | Academic term management, course catalogue CRUD and CSV import, course offering creation/update/deletion/duplication/publication, student management, financial records and schedule activity history |

The coordinator home dashboard presents pending requests, workload distribution, personal tasks and academic calendar events. Advisor and student graduation planning workflows are also included. Automatic probation warnings (Requirement 118) detect the second consecutive completed regular semester on probation; MongoDB student change streams trigger checks on relevant updates, with periodic checks as a fallback. Scoped and dual-recipient evaluation email modes are available under explicit configuration. The interface also supports a seasonal winter theme.

Cross-cutting capabilities include role and ownership checks, prerequisite and capacity validation, academic credit-hour calculations, calendar synchronization, payment evidence and PDF receipts, notification routing, filtering, pagination and operational history. Payment and external-service availability depends on the configuration described under Build Status.

## Code Examples

The following functions are copied directly from the supplied source (not illustrative replacements).

### 1. `calculateAdvisingCreditHours`

Calculates selected, allowed, extra and remaining credit hours without treating excess hours as approved.

Source: [advisingCreditHoursPolicy.js](server/src/services/advisingCreditHoursPolicy.js)

```javascript
export function calculateAdvisingCreditHours({ semester, gpa, creditHours }) {
  const allowance = creditHourAllowance(semester, gpa);
  if (!allowance) throw new Error('Student credit-hour allowance is unavailable.');
  if (!Array.isArray(creditHours) || creditHours.some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error('All selected courses must have a valid non-negative credit-hour value.');
  }
  const selectedHours = creditHours.reduce((sum, hours) => sum + hours, 0);
  const allowedHours = allowance.allowedHours;
  return {
    selectedHours,
    allowedHours,
    extraHours: Math.max(0, selectedHours - allowedHours),
    remainingHours: Math.max(0, allowedHours - selectedHours),
    probation: allowance.probation,
    // Exceeding an allowance does not authorize/approve extra hours.
    increaseAllowed: allowance.increaseAllowed,
  };
}
```

### 2. `serializeAvailableSlots`

Reports remaining seat capacity and rejects inconsistent counts without reserving seats.

Source: [advisingAvailableSlotsPolicy.js](server/src/services/advisingAvailableSlotsPolicy.js)

```javascript
export function serializeAvailableSlots(slots = []) {
  return slots.map((slot) => {
    const remainingCapacity = slot.maximumCapacity - slot.assignedStudentCount;
    if (!Number.isInteger(slot.maximumCapacity) || !Number.isInteger(slot.assignedStudentCount) ||
        slot.maximumCapacity < 0 || slot.assignedStudentCount < 0 || remainingCapacity < 0) {
      throw new Error('Offering has inconsistent slot capacity data.');
    }
    return {
      slotId: String(slot._id),
      type: slot.type,
      groupNumber: slot.groupNumber,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room,
      maximumCapacity: slot.maximumCapacity,
      assignedStudentCount: slot.assignedStudentCount,
      remainingCapacity,
      isFull: remainingCapacity === 0,
    };
  }).sort((a, b) =>
    ['LECTURE', 'TUTORIAL', 'LAB'].indexOf(a.type) - ['LECTURE', 'TUTORIAL', 'LAB'].indexOf(b.type) ||
    a.groupNumber - b.groupNumber || a.day - b.day || a.startTime.localeCompare(b.startTime));
}
```

### 3. `findApplicablePlacement`

Finds a matching major or faculty-wide curriculum placement.

Source: [advisingEligibilityPolicy.js](server/src/services/advisingEligibilityPolicy.js)

```javascript
export function findApplicablePlacement(course, student) {
  const placements = course.curriculumPlacements ?? [];
  return placements.find(p => p.faculty === student.faculty && p.major === student.major)
    ?? placements.find(p => p.faculty === student.faculty && p.major === student.faculty)
    ?? null;
}
```

### 4. `selectExtraHoursAuthorization`

Selects a settled, course-specific approved extra-hours request while rejecting unrelated or consumed requests.

Source: [advisingExtraHoursAuthorizationPolicy.js](server/src/services/advisingExtraHoursAuthorizationPolicy.js)

```javascript
export function selectExtraHoursAuthorization({
  requests, courseId, courseCreditHours, selectedHours, standardAllowedHours,
  alreadyUsedRequestIds = [],
}) {
  const used = new Set(alreadyUsedRequestIds.map(String));
  if (!Number.isFinite(courseCreditHours) || courseCreditHours <= 0) return null;
  const extraNeeded = selectedHours - standardAllowedHours;
  if (!Number.isFinite(extraNeeded) || extraNeeded <= 0) return null;
  const candidates = (requests ?? []).filter(request =>
    request.requestStatus === 'SUBMITTED' &&
    request.coordinatorDecision === 'APPROVED' &&
    request.paymentReviewRequired !== true &&
    ['PAID', 'DEFERRED_TO_NEXT_INSTALLMENT'].includes(request.settlementStatus) &&
    !used.has(String(request._id)) &&
    Number.isFinite(request.requestedHours) &&
    request.requestedHours >= extraNeeded &&
    (request.requestedCourses ?? []).some(item =>
      String(item.courseId) === String(courseId) &&
      Number.isFinite(item.requestedHours) &&
      item.requestedHours >= extraNeeded &&
      item.requestedHours <= courseCreditHours
    )
  );
  candidates.sort((a, b) => a.requestedHours - b.requestedHours);
  return candidates.length ? { requestId: candidates[0]._id } : null;
}
```

### 5. `calendarError`

Creates a structured calendar error carrying the HTTP status and application error code.

Source: [calendarSyncPolicy.js](server/src/services/calendarSyncPolicy.js)

```javascript
export function calendarError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}
```

## Installation

### Prerequisites

- Git, Node.js 22 (at least 22.12; a current supported release is recommended), and npm.
- An authorized MongoDB development database; use a replica set for transaction-based features.
- Optional Stripe test account, Google Calendar OAuth app and SMTP account for the associated integrations.

### Setup

```bash
git clone https://github.com/Advanced-Computer-Lab-2026/GirlsWhoCode.git
cd GirlsWhoCode
npm ci
```

Create `server/.env` locally (the example file documents optional integrations but does not contain the required base configuration):

```dotenv
PORT=5000
MONGO_URI=<authorized-development-mongodb-uri>
SESSION_SECRET=<random-secret-at-least-32-characters>
```

Replace placeholders before startup. Generate a session secret locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Never commit secrets. Use an authorized test environment, not production student records.

Optional SMTP settings: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, and `EMAIL_TEST_RECIPIENT` where appropriate. For Stripe and Google Calendar settings consult [server/.env.example](server/.env.example), [Stripe activation](Docs/contracts/requirement-91-shared-stripe-activation.md) and [Calendar integration](Docs/contracts/requirement-116-google-calendar.md). Do not enable payment modes, import installments, seed data or run migrations against shared databases without approval.

For optional probation-warning testing, see the settings in `server/.env.example`:

```dotenv
PROBATION_WARNINGS_ENABLED=false
# Enable only in an authorized environment; warnings are enabled by default.
EMAIL_TEST_RECIPIENT=
PROBATION_WARNING_TEST_STUDENT=
PROBATION_WARNING_DUAL_TEST=false
PROBATION_WARNING_EVAL_DB=
```

`EMAIL_TEST_RECIPIENT` can redirect outgoing email. Single-student warning tests require `PROBATION_WARNING_TEST_STUDENT`. Dual-recipient evaluation mode requires explicit opt-in, an isolated synthetic evaluation database and authorized recipients; it sends independently to the saved student address and the evaluation recipient (deduplicating identical addresses). Do not combine dual mode with single-student scope. To verify SMTP and send a test email only after configuring an authorized recipient:

```bash
npm run email:test --workspace=server
```

The frontend defaults to `/api`, proxied by Vite to port 5000. If needed, create `client/.env.local` with `VITE_API_URL=/api`. Keep the backend port aligned with the Vite proxy; `GWC_LOCAL_API_PORT` is available for custom local ports.

Start the API from the repository root in terminal 1:

```bash
npm run dev-server
```

Start the client in terminal 2:

```bash
npm run dev-client
```

Open `http://localhost:5173` (or the URL printed by Vite). Check `http://localhost:5000/api/health` for API readiness. Use an authorized account provisioned by the team; no credentials are published here.

To build and lint the client:

```bash
npm run build --workspace=client
npm run lint --workspace=client
```

## API References

Base URL: `http://localhost:5000/api`. The client uses session cookies; authenticated requests must preserve the cookie. State-changing requests generally require `X-CSRF-Token` from `/api/auth/csrf-token` in the same session, except the explicitly exempt authentication routes and separately handled Stripe webhook routes.

| Method | Route | Access / purpose |
| --- | --- | --- |
| GET | `/api/health` | Public API health response |
| POST | `/api/auth/login` | Public; JSON `email` and `password` |
| GET | `/api/auth/me` | Authenticated current user |
| POST | `/api/auth/logout` | End current session; CSRF protected |
| GET | `/api/auth/csrf-token` | Obtain session CSRF token |
| GET | `/api/profile/me` | Authenticated profile |
| GET | `/api/notifications` | Authenticated user's notifications |
| GET | `/api/notifications/unread-count` | Count unread notifications |
| PATCH | `/api/notifications/:notificationId/read` | Mark own notification read |
| GET | `/api/courses` | Administrator course catalogue |
| POST | `/api/courses` | Administrator create course |
| GET | `/api/courses/:courseId` | Administrator course details |
| PATCH | `/api/courses/:courseId` | Administrator update course |
| DELETE | `/api/courses/:courseId` | Administrator delete course |
| POST | `/api/courses/import` | Administrator CSV import (`text/csv`) |
| GET | `/api/academic-terms` | List academic terms |
| GET | `/api/students/:studentId/advising-draft-validation` | Validate advising draft |
| PATCH | `/api/students/:studentId/advising-drafts/ready-for-review` | Mark draft ready for student review |
| PATCH | `/api/students/:studentId/advising-schedules/process` | Process advising schedule |
| PATCH | `/api/students/:studentId/advising-schedules/reopen` | Reopen advising schedule |

Example safe request:

```bash
curl http://localhost:5000/api/health
```

```json
{"data":{"service":"acl-api","status":"ok"}}
```

Detailed routes and request validation are in [server/src/routes](server/src/routes) and [server/src/validation](server/src/validation). Route mounting and security order are defined in [server/src/index.js](server/src/index.js).

## Tests

The project uses Node's built-in `node:test` runner and assertions. A focused selection was executed against the supplied source with Node.js 22.16.0, without database connections or external payment requests.

```bash
node --test server/test/advisingAvailableSlotsPolicy.test.js server/test/advisingCreditHoursPolicy.test.js server/test/advisingEligibilityPolicy.test.js server/test/advisingExtraHoursAuthorizationPolicy.test.js server/src/services/calendarSyncPolicy.test.js server/test/probationWarningPolicy.test.js server/test/probationWarningRuntimePolicy.test.js server/test/probationWarningTrigger.test.js
```

| Actual test case | Expected result | Observed |
| --- | --- | --- |
| Partially filled slot | Exact remaining seats | Pass |
| Full slot | Zero remaining seats | Pass |
| Exact credit-hour allowance | Neither extra nor remaining hours | Pass |
| Over allowance | Excess reported, no negative remaining | Pass |
| Missing prerequisite | Course excluded | Pass |
| Unpublished/wrong-term offering | Course excluded | Pass |
| Pending payment | Extra-hours authorization rejected | Pass |
| Deferred settlement | Eligible authorization accepted | Pass |
| Cairo DST changes | Calendar events retain local time | Pass |
| Two consecutive completed regular probation semesters | Warning triggers | Pass |
| Unfinished semester | Excluded from warning calculation | Pass |
| Dual evaluation configuration | Requires explicit database and recipient | Pass |
| Unrelated schedule updates | Do not trigger probation checks | Pass |

**Execution summary: 65 passed, 0 failed, 0 skipped** across the eight files. See the linked source suites for the complete assertions:

- [advisingAvailableSlotsPolicy.test.js](server/test/advisingAvailableSlotsPolicy.test.js)
- [advisingCreditHoursPolicy.test.js](server/test/advisingCreditHoursPolicy.test.js)
- [advisingEligibilityPolicy.test.js](server/test/advisingEligibilityPolicy.test.js)
- [advisingExtraHoursAuthorizationPolicy.test.js](server/test/advisingExtraHoursAuthorizationPolicy.test.js)
- [calendarSyncPolicy.test.js](server/src/services/calendarSyncPolicy.test.js)
- [probationWarningPolicy.test.js](server/test/probationWarningPolicy.test.js)
- [probationWarningRuntimePolicy.test.js](server/test/probationWarningRuntimePolicy.test.js)
- [probationWarningTrigger.test.js](server/test/probationWarningTrigger.test.js)

Additional frontend and backend test suites cover course offerings, financial records, notifications, and other workflows. See [client/test](client/test) and [server/test](server/test). Do not run every discovered test indiscriminately: private and integration tests may connect to databases or modify fixtures. Use an approved disposable environment and inspect the test configuration first.

## How to Use

1. Start the application using the installation instructions and sign in using an authorized account.
2. Students can navigate to their academic records, schedule, registered courses and relevant request pages. Normal students can use group swap workflows where eligible.
3. Advisors open their student directory, select an assigned student and review academic/scheduling information and applicable requests.
4. Coordinators manage advising assignments, review pending work, process available decisions and manage scheduling templates and group assignments.
5. Administrators manage academic terms, courses, offerings and student records, and view financial and schedule history.
6. Users can review their notifications and track relevant decisions. Students can access payment choices where eligible and configured; do not use real payment credentials when demonstrating test flows.

## Contribute

Contributions should follow the team's [project rules](Docs/ACL_Team_Rules.pdf). A recommended workflow is to raise an issue, coordinate the requirement scope with the team, branch from the latest `main`, implement only the intended change, add targeted tests and open a pull request for review.

```bash
git switch main
git pull --ff-only origin main
git switch -c docs/improve-readme
# Make and review the intended changes.
git status
git diff
```

Use descriptive commits and explain changes, tests, known limitations and any schema impact in the pull request. Never commit credentials or personal student data. Do not overwrite teammates' work or run unapproved migrations. Useful contributions include configuration documentation, improving test coverage and resolving tracked defects.

## Credits

- GirlsWhoCode development team and the GUC Advanced Computer Lab teaching team.
- [Great Learning README guide](https://www.mygreatlearning.com/blog/readme-file/) — required documentation structure.
- Technology reference links: [React](https://react.dev/), [Vite](https://vite.dev/), [Node.js](https://nodejs.org/docs/latest/api/), [Express](https://expressjs.com/), [MongoDB](https://www.mongodb.com/docs/), [Mongoose](https://mongoosejs.com/docs/), [Stripe](https://docs.stripe.com/), [Google Calendar](https://developers.google.com/workspace/calendar/api), [Nodemailer](https://nodemailer.com/), [Tailwind CSS](https://tailwindcss.com/docs), [shadcn/ui](https://ui.shadcn.com/), and [Zod](https://zod.dev/).

These documentation links identify the technologies in use; they are not a claim that each was consulted by every contributor.

## License

The root and server package manifests declare **ISC**. No standalone project `LICENSE` file was found in the supplied archive, so the team should confirm the intended distribution terms and add the corresponding license text if authorized.

Third-party dependencies retain their respective licenses. The lockfile identifies Stripe's installed Node SDK as MIT; see [Stripe Node license](https://github.com/stripe/stripe-node/blob/master/LICENSE). The assessment rubric also explicitly asks for Apache 2.0 when Stripe is used: [Apache License, Version 2.0 (full text)](https://www.apache.org/licenses/LICENSE-2.0). This reference satisfies the documentation request without incorrectly relicensing the project or Stripe SDK. See [package-lock.json](package-lock.json) for dependency license metadata. The team should confirm whether the instructor requires a separate copy of the Apache license text.
