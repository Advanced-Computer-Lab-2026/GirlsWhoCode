# TeamUp integration and manual verification

Requirements 168–174 and 181–182 use the Sprint 3 User Stories PDF. Requirements 175–180 and 183–185 belong to Farida. The TeamUp workspace is available to active Normal and Advising students through the existing sidebar and role guard.

## Shared persistence and ownership

- `TeamUpCollaborationProfile` belongs to one Student and is private by default. It stores self-reported experience separately from academic records. Weekly availability uses Monday = 1 through Sunday = 7 in Africa/Cairo. Recruitment availability and discoverability are independent.
- `TeamUpProject` is the authoritative project and team. Its ID is the team ID. Ownership is immutable and set by the authenticated server identity. Project roles have stable IDs and seat counts. The owner is created atomically as the first accepted `TeamUpMembership` and occupies one team seat. Pending candidates reserve no seats.
- Use `acceptedMembers`, `recruitment`, `inRecruitment`, and `academicGaps` for the shared membership, capacity, expiry, and criteria semantics. Academic criteria are optional major codes, minimum semester, and verified completed course codes. Required skills are self-reported matching factors. A missing skill remains visible as a qualification gap.
- Acceptance and membership mutations share the TeamUp transaction and acquire `lockProject` first, then `lockParticipants` for affected students in sorted order, before capacity or meeting checks. Revalidate available seats, role, deadline, recruitment status, account/enrollment, and criteria at acceptance. Keep resolved application and membership records. Use the partial unique index for one active membership per student and project. For an acceptance that changes existing confirmed meetings’ participants, check the incoming member’s conflicts against those meetings in the same transaction. Membership and booking use current accepted members, not archived participants.
- `TeamUpMeeting` records current state, with cancellation retained. Each successful mutation writes one revision of `TeamUpMeetingEvent` atomically, carrying the project, meeting, action, relevant student IDs, and date/time snapshot. Notification consumers should make event handling idempotent using the event ID or the meeting ID and revision.
- The feature needs the application MongoDB replica set and its TeamUp indexes. TeamUp writes its own records and relevant entries in the shared Notification collection. Read queries use existing student schedule visibility policy. Academic schedule changes in other workflows are not locked or modified by TeamUp and do not retroactively cancel meetings.

## API under /api/teamup

| Method and path | Access and purpose |
|---|---|
| GET and PUT `/profile/me` | Read and save the active student’s own profile |
| GET `/terms` | Read academic terms for existing API consumers |
| GET `/academic-options` | Read distinct major and semester options for the project editor. The editor reuses the authenticated `/api/course-filter-options` catalogue for course names and codes |
| GET `/projects?scope=open&search=&category=&page=1` | Browse open announcements, 12 per page. `scope=owned` returns the signed-in student’s projects including closed ones. Optional `recruitment=recruiting` or `recruitment=closed` filters before pagination. Closed means explicitly closed |
| GET `/projects/summary` | Owner totals across all projects, independent of search and pagination. Recruiting uses the actual open, future-deadline, non-full state. Closed counts explicitly closed recruitment |
| POST `/projects` | Create announcement and owner membership. `termId` is optional for all categories |
| GET `/projects/:projectId` | Read an open announcement or a project you own or belong to |
| PATCH `/projects/:projectId` | Owner updates project. Preserve role IDs on existing roles. Omitted `termId` preserves any existing reference |
| POST `/projects/:projectId/close` | Owner closes recruitment and retains history |
| GET `/projects/:projectId/recommendations/teammates?roleId=…` | Owner ranks eligible students for a vacant role |
| GET `/recommendations/projects` | Rank open projects for the signed-in student |
| GET `/teams` | Accepted teams with capacity and the next non-ended confirmed meeting, if one exists |
| GET `/teams/:teamId/availability?from=YYYY-MM-DD` | Member reads seven Cairo dates of common availability from `from` or today. An owner may also pass the ID of a current confirmed meeting as `meetingId` to exclude that meeting when choosing a new time |
| GET and POST `/teams/:teamId/meetings` | Accepted members read meetings. Owner can create |
| PATCH `/teams/:teamId/meetings/:meetingId` | Owner reschedules after revalidation |
| POST `/teams/:teamId/meetings/:meetingId/cancel` | Owner cancels and retains the meeting record |

Writes use the existing CSRF protection. Meeting inputs use ISO timestamps with an offset and are stored as UTC instants. The UI uses Cairo local date/time. Public responses allowlist collaboration or project fields. Owned project listings and accepted team listings may include up to eight member initials for the roster display. Public discovery and recommendations do not include these initials. Availability returns verified common intervals and team-level flags for missing declarations or unavailable schedules. It does not return affected member identities or individual schedules. Each date uses the academic terms that cover it in Cairo time. Overlapping terms require authorized schedules for each accepted member in each covering term. Busy intervals from all covering terms are combined. Dates without a covering term stay unconfirmed. The academic term and schedule models do not supply holiday exceptions to TeamUp, so a holiday does not clear a recurring academic slot. The availability response adds `outsideAcademicTerms` and returns today as `first`, `last: null`, and the legacy project `termId` or null. These metadata fields do not bound booking to a project term. Meeting title, start and end are the supported booking fields.

## Scoring and scheduling

Teammates are screened for active account/enrollment, discoverability, mandatory academic criteria, and existing membership. The weights are required skills 30, complementary skills 20, verified academic experience 20, interests 10, and availability 20. Academic experience uses requested completed courses when specified, otherwise it checks relevant course names against role skills internally. Project weights are role compatibility 30, skills 30, interests 15, and availability 25. Recommendations show missing qualifications and keep all underlying records private. Scores normalize each factor to 0–1. Unknown factors contribute zero, ties use stable IDs, and the best 12 results are returned. Verified availability scores reach full credit at 180 minutes of common time. Legacy projects keep their explicit term for recommendation lookahead. Termless projects use date-based availability for the next seven Cairo dates. The recommendation weights and academic eligibility criteria are unchanged.

Availability intersects every member’s declared windows, then subtracts the union of occupied academic intervals and confirmed team meetings. An absent declaration or inaccessible schedule yields unknown. Booking and rescheduling lock the project and each current member’s record in stable order, re-read availability inside the transaction, then write the meeting and notification event together. Participant locks serialize competing bookings across teams and profile availability edits. The isolated replica-set suite exercises simultaneous bookings across two projects with a shared participant.

## Manual testing

Sign in as a Normal Student or Advising Student and select **TeamUp**. Choose a future Cairo date covered by an academic term. Every accepted member, including the owner, needs an active account, a visible schedule for each covering term, and at least one declared weekly availability window. For a solo project the owner fills the first team seat and supplies both inputs.

| Requirement | Page and action | Verify |
|---|---|---|
| 168 | `/student/teamup/profile` · add React and SQL with the skill picker, a prior project, Robotics, Developer, and a weekly window. Save and reload | Save opens a confirmation with View my profile and Discover projects. View my profile opens the saved summary. Edit profile returns to the populated form. An end time before start time shows a validation error. The account profile and avatar remain separate. |
| 169 | Same page · toggle discoverability and save. Use a separate owner account to check recommendations | A hidden or inactive candidate does not appear. The owner sees collaboration data only. |
| 170 | `/student/teamup/projects/new` · enter Campus Garden Lab, a description, Academic Project and a future Cairo deadline. Continue to Build Your Team, set max 4 and add Developer with 2 role seats. Continue through optional academic criteria and publish from Review & Publish | The project opens on `/student/teamup/projects/:projectId` with three team positions left. A past deadline is rejected. |
| 171 | `/student/teamup/my-projects` · open your project, then Edit at `/student/teamup/projects/:projectId/edit`. Save and use Close recruitment | Edits persist and the project leaves Discover on closure. A second account cannot edit or close it. With accepted members, reducing capacity below membership fails. |
| 172 | `/student/teamup` · type Garden to search live, filter Academic Project, open details, and use the clear icon or category chip | View role seats, skill and academic criteria, deadline, and remaining capacity. Search a nonexistent title to see the empty state. |
| 173 | `/student/teamup/projects/:projectId/recommendations` · as owner choose Developer | With a discoverable eligible second student, see a stable score and explanations. Try an ineligible or hidden candidate and a non-owner view. |
| 174 | `/student/teamup` · with a saved profile review Picked for you | Open projects rank by preferred role, skills, interests and availability. An unavailable schedule stays unknown. |
| 181 | `/student/teamup/my-teams` · Schedule a meeting (owner) or View common availability (member), `/student/teamup/teams/:teamId/availability` | See team-level intervals. Check the readiness list before choosing dates. Missing or private schedules and dates outside academic terms remain unconfirmed. A verified week without overlap offers another week. A nonmember cannot access the page data. |
| 182 | `/student/teamup/teams/:teamId/meetings` · as owner choose Schedule a meeting, select a verified interval, continue to Meeting details, enter a title, choose a start and duration within the window, and confirm. After Meeting scheduled appears, open View team meetings and reload the agenda. Choose Reschedule to select a new verified interval or Cancel meeting to retain a cancelled history entry | The list reflects confirmed and cancelled states. A conflicting booking or booking by a member who is not owner fails. |

For multi-person team testing, apply from an eligible second account, accept the application as owner, then verify the updated roster, remaining seats and common availability before booking. Open Tasks & milestones and assign a task to the accepted member.

The replica-set tests are opt-in using `TEAMUP_RUN_DISPOSABLE_TESTS=yes node --test server/test/teamUpReplicaSet.integration.test.js`. The runner expects a dedicated instance on loopback port 27097 with replica-set name `gwc-teamup-isolated` and generates a fresh database for each run. The browser suite uses a mock HTTP server, a build created with `GWC_LOCAL_API_PORT=59999`, and an isolated Chrome debugging instance on port 9223. Run `node client/test/teamUp.browser.mjs` with `GWC_TEAMUP_DIST` and `GWC_TEAMUP_SCREENSHOTS` to override the artifact directories.

## Requirement 175 — applications

`POST /projects/:projectId/applications` accepts `{ roleId, message }` and returns the created pending application (201). The authenticated student is the applicant; a saved collaboration profile is required, but discoverability is not. A student may apply for different vacant roles, with at most one pending application per project and role. Academic criteria are mandatory; self-reported skill gaps are not automatic disqualifiers. Pending applications do not reserve capacity. The write locks the project then the applicant, and revalidates recruitment, membership, capacity and eligibility. Project details expose only the signed-in student's pending role IDs. Owners review these records through the applications endpoint. Resolved records remain visible in recruitment history.

## Requirement 176 — invitations

`POST /projects/:projectId/invitations` accepts `{ studentId, roleId, message? }` from the project owner only. The target must be active, discoverable, academically eligible and not an accepted member. Project and participant locks protect the vacancy and duplicate checks. Pending invitations do not reserve seats. The teammate recommendation response includes `invitationPending: true` for candidates with a pending invitation for the selected role. Invitations appear in recipient history and generate an in-app notification.

## Requirement 177 — owner application decisions

- `GET /projects/:projectId/applications` lists pending and resolved applications for the owner only, including applicant name, role, message and timestamps; no academic records.
- `POST /projects/:projectId/applications/:applicationId/decision` takes `{ decision: "ACCEPTED" | "REJECTED" }`. The project lock serializes decisions with project changes and competing acceptances. Acceptance locks affected students, revalidates enrollment, academic eligibility, capacity and confirmed meetings, then creates membership and records the outcome in one transaction. Rejection retains history even after recruitment closes.
- `acceptRecruitmentMember` is shared with invitation acceptance (caller must hold the project lock and transaction). Other pending applications/invitations remain pending and cannot be accepted if membership or capacity no longer permits it.
- In project details as owner, review Project applications, confirm Accept or Reject in the shared ActionDialog, and verify the outcome and team capacity after refresh. A rejected application does not consume capacity.

### Requirement 178 — Personal recruitment history

- `GET /applications/me` and `GET /invitations/me` return only the authenticated student's records, including resolved outcomes and project titles.
- `POST /invitations/:invitationId/decision` accepts `ACCEPTED` or `DECLINED` only. The recipient alone can decide; acceptance uses the same project transaction and membership checks as requirement 177. Decline preserves history without consuming capacity.
- My Teams displays personal applications and received invitations even when the student has no accepted teams. No global navigation changes.

### Requirement 179 — Withdraw applications

`POST /applications/:applicationId/withdraw` is restricted to the authenticated applicant and transitions only PENDING records to WITHDRAWN. The project lock serializes withdrawal with owner decisions. Resolved records remain in both personal and owner history; no membership or capacity changes occur. Withdrawal is allowed after recruitment closes. A new application is allowed if all existing application checks pass. Use My Teams → My applications → Withdraw application and confirm in the shared ActionDialog.

### Requirement 180 — Team membership management

`GET /teams/:teamId/members` returns accepted members' names, membership IDs, roles and owner/self flags to accepted members only. `POST /teams/:teamId/members/:membershipId/end` lets an owner remove a non-owner member or lets a non-owner member leave. Project and participant locks serialize changes with acceptance and meeting bookings. Membership status becomes REMOVED or LEFT; recruitment history remains intact and capacity is calculated from accepted members. Closed recruitment stays closed. Existing meetings remain confirmed for remaining members. Incoming members are checked against each upcoming meeting using its Cairo date and the same academic term resolution as booking, including projects with no explicit term. The owner cannot leave without an ownership-transfer workflow. Manage roles reuses the existing project editor and its occupied-role guards. Team members is available in the existing project action row and My Teams cards.

### Requirement 184 — tasks and milestones
- `GET /teams/:teamId/work-items` is restricted to accepted members; `POST` is owner-only and uses the project transaction lock shared with membership removal.
- `TeamUpWorkItem` stores milestones and tasks, optionally grouped by a milestone from the same project. Tasks reference an accepted membership ID, not just a student ID. Former-member assignments remain historical and cannot be selected for new tasks.
- Tasks start `TODO` and use the status endpoint in requirement 185. Milestones are shared goals. UI deadlines are end-of-day Cairo time.

### 185 — Task progress

`PATCH /teams/:teamId/work-items/:itemId/status` accepts only `TODO`, `IN_PROGRESS`, or `DONE`. The project owner or current accepted assignee can update a task; former members cannot. Updates share the project transaction lock with membership writes. Milestone progress is derived from its child tasks; milestones are not directly editable via this endpoint. All status transitions, including reopening completed tasks, are allowed. The project work section shows completion counts and a personal task filter.

### Requirement 183 — in-app notifications
Recruitment, membership and meeting mutations write to the existing Notification collection in the same transaction. Both student types are supported; recipients are resolved from authoritative student and membership records. Event keys deduplicate delivery per user. The server checks confirmed meetings on startup and every minute and delivers a reminder during the 30 minutes before start, once per meeting revision and current accepted recipient. Rescheduled meetings have a new revision; cancelled meetings do not generate reminders. Existing historical actions are not backfilled. No email delivery is required. Previously delivered messages remain history.
