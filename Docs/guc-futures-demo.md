# GUC Futures demo and stakeholder checks

Use two synthetic student accounts (one normal, one advising), the advising student's assigned advisor, a coordinator, and an administrator. Do mutations in a dedicated demo database. Refresh the receiving role after each change. The feature does not require real-time updates to open tabs.

Run the read-only catalogue and account coverage audit from `server`:

```powershell
node --env-file=.env src/scripts/auditGucFuturesDemo.js
```

For a database named `guc_futures_demo` that already has synthetic SIS accounts and a GUC Futures catalogue, add two starter profiles. From `server`, replace both arguments with the synthetic student numbers:

```powershell
node --env-file=.env src/scripts/seedGucFuturesDemoProfiles.js NORMAL_NUMBER ADVISING_NUMBER
```

The profile seed adds personal evidence, saved pathways, matching preferences and tracking examples. It leaves academic records, existing tracking statuses and existing sharing decisions intact. To show transcript-backed skills evidence, select a demo student with a completed course or capstone recorded on their transcript and map that specific course to a skill it assesses. To show deadline notices, use a test listing whose deadline is within three days, or archive a saved test listing as administrator. Verify the notification with its owner and check a different account receives no copy.

| Story | Demo action and expected result |
| --- | --- |
| 199, 200 | Administrator edits a published pathway or opportunity. Refresh the student's guide or shortlist and confirm accepted edits display there. |
| 201 | As a coordinator, I can map a specific course or an assessed project recorded as a course to a competency so students can see which completed coursework supports their pathway skills. Map a course, refresh the student's skills, and verify the course name and code. |
| Pathway Coverage | As a coordinator, I can review the courses mapped to each skill in a published pathway for a selected faculty. Open Pathway Coverage, choose a pathway and faculty, and confirm that a core course mapping, an elective-only mapping, and a skill with no mapping display distinct labels. Map a suitable course from a skill with no mapping and verify that the review updates after saving. |
| 202, 206 | As each student type, save three pathways, compare them in the simulator, then remove one. Private saves stay private. |
| 203 | Change the fields in Your Usual Order, reload, and verify ranking and workload use the saved preferences. |
| 204 | Open Skills & Prep. Show completed mapped courses as verified evidence, current coursework and assigned projects as in progress, accepted-plan courses as planned, and personal evidence as self-reported. Only verified completed coursework counts toward readiness and documented skill requirements. |
| 205, 220 | Open a pathway guide and the preparation ticket. Show why an action was suggested and the preparation milestones across terms. |
| 207, 218 | Use the opportunity filters. Open an eligible listing, one needing confirmation, and a hidden ineligible listing to show the reasons. |
| 208 | Open the official source, change the personal tracking state, reload, then choose Not tracking. |
| 209 | Show a student with a processed schedule and declared capacity. Use a listing that overlaps the schedule or exceeds capacity, then show a student with no recorded schedule. |
| 210 | Open Route Comparison and compare a postgraduate route with a research or exchange route. |
| 211, 212 | Advising student shares a pathway and goal. Verify the assigned advisor sees it, another advisor cannot access it, and revocation removes it on refresh. |
| 213 | In Admin insights, show a group with at least five distinct students and verify groups below the threshold remain absent. |
| 214 | Administrator retires a competency. Refresh the coordinator picker and verify it is unavailable for new mapping while its existing mappings remain. |
| 215 | Add, edit, open a source link, and remove a personal evidence item. Confirm neither the advisor nor the coordinator receives its private details. |
| 216, 217 | Administrator re-verifies, archives or removes a test listing. Verify the expiry guard, the change in matching and the student's in-app notice. |
| 219 | Request the same student, term and pathway from the advisor and coordinator workspaces. Compare aligned courses, then switch students in the advisor view and check for stale results. |
