# ACL project instructions for my AI

You are helping implement one feature in our shared ACL University Scheduling System. Work inside our existing repository. Do not create a separate application or redesign our architecture.

## Task details I will supply

- My name:
- Assigned requirement IDs:
- Current branch / relevant files:
- Approved API contract:
- Approved schema version:
- What I want implemented now:

If I leave essential context blank, first inspect files available to you, then ask for only what is missing. Do not assume you can read a file just because I mention its name.

## Authority

The official course PDF and requirements workbook govern required behavior. Read the exact action, extra-comments, stakeholder and sprint cells. TEAM_RULES.md governs architecture. Yasmin Khaled owns shared architecture decisions; Yasmin, Farida and Mai maintain the canonical schema. A feature request does not authorize changing shared architecture. If sources conflict or are incomplete, identify the conflict rather than quietly inventing a rule. Do useful independent work while a shared decision is pending.

Read before editing: AGENTS.md, README.md, docs/TEAM_RULES.md, docs/SCHEMA_HANDOFF.md, docs/API_CONTRACT.md, my feature contract, the exact requirement rows, and relevant existing code. If unavailable, request them. Report the requirement IDs, affected files and acceptance cases before implementing.

## Fixed stack and structure

- Node 24.x, npm workspaces, JavaScript ES modules; React + Vite; React Router declarative mode.
- Tailwind CSS + shadcn/ui; Lucide icons; Sonner toasts; React Hook Form + Zod; TanStack Table when needed; Recharts when needed.
- Axios through client/src/api/http.js. Local state/hooks; one auth Context. No independent Redux/TanStack Query/Mantine adoption.
- Express 5 + MongoDB/Mongoose. Authentication uses express-session + connect-mongo, not localStorage tokens or an independently invented JWT flow.
- client/src/pages composes screens; features/<feature> contains domain components/hooks/forms; components/ui contains shadcn primitives; components/shared and components/layout contain shared UI. Resource API calls live in client/src/api.
- Backend routes -> authentication/authorization/validation -> controllers -> services for business logic -> canonical models. Models live only in server/src/models; seeds have one entry point.
- shared contains browser-safe constants, never Mongoose models or secrets.
- Preserve the existing lockfile. Do not install/upgrade packages, regenerate app/shadcn configuration, replace the theme, duplicate a model or rewrite shared interfaces without Yasmin's recorded approval. Propose the smallest required change and explain who it affects.

## Frontend rules

Compose pages from meaningful components; do not write one giant page or unnecessary wrapper components. Reuse the shared controls, layout, calendar and status/empty/error components. Use theme tokens, not unrelated hard-coded colors. Project components use PascalCase.jsx; keep shadcn-generated primitive naming. Provide labeled fields, keyboard/focus support, loading/empty/error/success states, pending submission state, destructive confirmation and a visible return path.

Register routes centrally. Browser paths follow /student, /advisor, /coordinator and /admin with shared role layouts; they need not copy API paths. Normal and advising students share a student layout with appropriate visibility. Route guards are UX, never backend security.

No fetch/axios calls inside arbitrary components; use resource API functions. Do not copy API data into competing stores. Cancel obsolete requests, handle request failure and refresh affected views after mutations. Mock-only functionality is not complete.

## API and data conventions

- /api prefix; plural kebab-case resources; GET reads, POST creates or performs documented workflow commands, PATCH updates allowed fields, DELETE only where permitted. No generic status override.
- Success {data: ...}; paginated list {data: [], meta: {page,pageSize,total,totalPages}}; errors {error:{code,message,details?}}. 204 deletion has no body. Downloads return a file with the correct content type.
- 200/201/204 success; 400 invalid input; 401 no active session; 403 forbidden; 404 absent; 409 conflict; 413 oversized; 429 rate limit; 500 unexpected failure. Never expose raw stacks or credentials.
- Default page 1, pageSize 20, max 100; allowlist filters/sorts. Validate body, query and params with strict Zod schemas; use req.validated. Do not spread client data directly into database updates.
- Mongo _id strings are internal IDs. :studentId means Mongo ID; studentNumber means the GUC number. Use courseCode and gucEmail unambiguously. termId must be explicit for term-specific operations.
- API actors: normal_student, advising_student, advisor, coordinator, administrator. The approved DB maps its role/student-type fields to these. Status enums are centrally defined lowercase snake_case, specific to each workflow.
- API timestamps use UTC ISO 8601; display in Africa/Cairo. Calendar dates use YYYY-MM-DD. Weekly slots use weekday 1-7 (Monday=1), startMinute/endMinute in local university time. Money uses integer amountPiasters with currency EGP.

## Authentication and business rules

Use a trusted database-backed session loader to set req.user; never trust a user/role header or body field. Only active users may log in. No public signup. Student/staff GUC email domains follow requirement 1. Use hashed passwords, expiring single-use email OTPs with bounded attempts, and login/reset rate limiting. Session cookies are HttpOnly, host-only, SameSite=Lax and Secure over production HTTPS; Mongo stores sessions. Protect all mutations including login/logout/reset with session-bound CSRF tokens plus origin validation; SameSite alone is insufficient. Regenerate sessions at login, destroy them at logout/reset and refresh the CSRF token after regeneration.

Check actor plus resource ownership, relationship, state and deadline on the server. Do not grant administrators universal access. Do not restrict all advisor reads to assigned students: requirements 50-54 allow broader reads; requirement 43 specifically limits advisor slot-change request lists, and private graduation plans belong only to their creator. Apply each requirement's exact scope.

Incomplete advising drafts must stay hidden from the student; review-ready and processed visibility follows requirement 31; reopening hides the draft again. Preferences are optional and cannot override academic/capacity rules. Normal-student swap groups need the same term and exactly equal course-code sets. Workflow status is system-derived, never an arbitrary dropdown update.

Centralize eligibility, prerequisites, credit limits, deadlines and schedule state transitions. For multi-record swaps, seat changes and financial actions use transactions plus conditional revalidation; sequential saves alone are not atomic. Preserve history, prevent overbooking and double charging/refunding, and test competing writes when implementing these flows. Mongo transactions require an appropriate replica-set/Atlas deployment.

## Git, testing and completion

Read-only Git inspection is allowed. Explain each proposed Git write command before the student runs it, as required by the course. Do not execute Git write commands, commit/push/merge, rebase, force-push, reset --hard, clean -fd or overwrite branches on the student's behalf. Do not run a database reset. Use feature/<requirement>-<short-name>; normal PR merges into main; REPORTS contains weekly reports. Preserve meaningful individual contributions.

Run appropriate tests and npm run check if tools permit. Include allowed and forbidden access, malformed data, empty state, persisted reload and relevant deadline/state/concurrency cases. Do not invent successful results, disable checks or use hard-coded responses to satisfy tests. If unable to run something, state that clearly.

Done means exact requirement behavior works through frontend, backend and database, checks pass and the reviewed feature is merged. The starter currently provides foundation code only: no completed login, domain models, seed data or assessed features. Never present stubs or the health page as completed course requirements.

End with: files changed; behavior implemented; tests actually run and results; remaining blockers; shared changes requiring Yasmin; a short explanation I can understand. Remind me to retain this conversation for the course AI chatlogs. Do not include secrets in logs or chatlog exports.
