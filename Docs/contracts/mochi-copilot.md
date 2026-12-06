# Mochi Copilot — Sprint 3 integration contract

Status: approved architecture; shared API and generic tool schemas implemented locally and contract tests reported passing. Feature implementation pending. Scope: requirements 129–141. Deadline: 10 December 2026, 23:59 Cairo time.

## Ownership and Git

| Owner | Branch | Scope |
|---|---|---|
| Salma | `feature/mochi-agent` | 129, 130, 137–140: provider, registry, orchestration, actions, auditing, main router |
| Yasmine | `feature/mochi-tools` | 133–136: academic read tools, slot alternatives, record-level permissions |
| Gina | `feature/mochi-ui` | 131, 132, 141: UI, voice, history, cards; shared chat/action rendering |

All three branches start from `feature/mochi-copilot` after the foundation commit. PRs target that branch; merge to main after end-to-end acceptance. Use normal merges, not force pushes or rebases. Each member needs at least three meaningful commits.

## Architecture and file ownership

React → Express (session authentication and CSRF) → agent → provider-native tool calling → authorized tools → existing domain services → MongoDB. The LLM has no database credentials or direct write access.

Shared root: `server/src/features/mochi/`. `contracts.js` and `toolContracts.js` are the executable source of truth for generic shapes; `contracts.test.js` tests them. Salma owns `router.js`, `config.js`, `agent/`, `tools/actions/`, `confirmationService.js`, `auditService.js`, and registration in `server/src/index.js`. Yasmine owns `tools/read/` and its `index.js`. Gina owns `history/`, `client/src/features/mochi/`, `client/src/api/mochi.js` and authenticated layout integration. Models reside in `server/src/models/`: Gina owns `MochiConversation.js`; Salma owns `MochiPendingAction.js` and `MochiActionAudit.js`. Coordinate changes to existing services or shared files before editing.

## Providers

Primary: Groq, `openai/gpt-oss-120b`; alternative `openai/gpt-oss-20b`. Backup: Gemini via a separate adapter, manually selected by configuration. Proposed environment variables: `MOCHI_ENABLED`, `MOCHI_PROVIDER`, `MOCHI_MODEL`, `GROQ_API_KEY`, `GEMINI_API_KEY`. Keys server-side only, never committed. Normalize model responses and tool calls in adapters; Gemini may require schema conversion. No fake production responses when a provider fails. Use mock providers in tests. Live quota and compatibility remain to be verified. Use synthetic data for external provider calls unless institutionally authorized.

## Authentication

Use existing `requireFeatureUser` and CSRF middleware. Build context from `req.user` and the verified conversation ID; never accept identity from the model or client. Context: `{id, actor, studentId?, studentType?, studentNumber?, conversationId}`; student fields can be null. Actor values: `normal_student`, `advising_student`, `advisor`, `coordinator`, `administrator`. IDs are serialized MongoDB ObjectIds. Check current role and record permissions at each tool invocation and history retrieval. Advisor assignment restrictions and hidden incomplete drafts must be preserved.

## HTTP API

Base `/api/mochi`. All routes authenticated, mutations CSRF-protected. JSON response envelope `{data: ...}`; errors `{error:{code,message}}`.

| Method/path | Owner | Request and response |
|---|---|---|
| POST `/conversations` | Gina | `{}` → `{data:{conversation}}` |
| GET `/conversations` | Gina | → `{data:{conversations:[summary]}}` |
| GET `/conversations/:id` | Gina | → `{data:{conversation}}` |
| POST `/conversations/:id/messages` | Salma | `{message,pageContext?:{pathname}}` → `{data:{conversationId,message}}` |
| POST `/actions/:id/confirm` | Salma | `{}` → `{data:{conversationId,action,message}}` |
| POST `/actions/:id/cancel` | Salma | `{}` → same envelope |

The history/action response envelopes above are proposed extensions for implementation; only chat/message/card/preview schemas currently exist in `contracts.js`. `summary={id,title,createdAt,updatedAt}`; conversation adds `messages` array. Message shape `{id,role,content,cards:[],pendingAction:null,createdAt}`. `role` is user or assistant. Times use UTC ISO strings; display in Cairo time. Non-streaming initially. Prevent concurrent turns in the same conversation or serialize them; refresh history after a failed request to reconcile saved messages. Never persist hidden chain-of-thought or provider secrets.

History service exports proposed named async functions `createConversation(ownerId)`, `listConversations(ownerId)`, `getConversation(ownerId,conversationId)`, `appendMessage(ownerId,conversationId,message)`. Return serialized DTOs; append returns saved message. Validate ownership in each operation. Use reference/provenance metadata internally to remove or redact stored assistant answers/cards whose permissions are no longer valid; ownership alone does not authorize historical student data. Coordinate exact persistence and pagination before coding history.

Errors: 400 VALIDATION_ERROR, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 ACTION_CONFLICT, 410 ACTION_EXPIRED, 429 RATE_LIMITED, 503 LLM_UNAVAILABLE, 500 INTERNAL_ERROR. Preserve safe existing domain error codes when appropriate. Never expose internal stack traces.

## Tool interface

```js
import { defineTool, toolSuccess, toolFailure, termInputSchema, STUDENT_ACTORS } from '../../toolContracts.js';
export const getMySchedule = defineTool({
  name: 'get_my_schedule',
  description: 'Retrieve the authenticated student’s visible schedule.',
  allowedActors: [...STUDENT_ACTORS],
  kind: 'read',
  inputSchema: termInputSchema,
  execute: async (args, context) => {
    // Implement using authorized domain service; no fake results.
    return toolFailure('NOT_IMPLEMENTED', 'Schedule tool is not implemented yet.');
  },
});
```

Example path assumes file under `tools/read/`. Export a named `readTools` array from `tools/read/index.js`. Agent uses `isToolAllowed`, Zod `safeParse`, `getToolInputJsonSchema`, and validates returned `toolResultSchema`. Success shape `{success:true,data,cards:[],pendingAction:null}`; failure `{success:false,error:{code,message}}`. Data must be JSON-serializable, minimized, bounded and authoritative. Read tools may not mutate academic data or return pending actions. Proposal tools return a backend-created pending action, never execute academic writes. Registry rejects duplicates and unauthorized tools. `pageContext` is a hint only.

### Read tool catalog

The input column is the proposed v1 contract for coordination; individual output DTOs and strict schemas must be agreed/implemented with the actual services before integration. Optional term resolves to an authorized active term or requests clarification if ambiguous. Missing schedules are not verified free time.

| Tool name | Actors | Input | Output data |
|---|---|---|---|
| `get_my_schedule` | both students | `termId?` | term, visible schedule, sessions/state |
| `get_my_registered_courses` | both students | `termId?` | registered courses |
| `get_my_free_periods` | both students | `termId?` | known free intervals or unavailable status |
| `get_my_academic_history` | advising student | `termId?` | authorized academic records |
| `get_my_preferences` | advising student | `termId?` | scheduling preferences |
| `get_my_slot_change_requests` | advising student | `termId?` | requests/statuses |
| `get_my_wallet` | advising student | `{}` | balance and permitted financial records |
| `get_my_graduation_plan` | advising student | `termId?` | accepted plan only |
| `find_advising_student` | advisor/coordinator | `query, limit?` | authorized matches with IDs |
| `get_student_academic_records` | advisor/coordinator | `studentId,termId?` | permitted records |
| `get_student_eligible_courses` | advisor/coordinator | `studentId,termId?` | eligibility and reasons |
| `validate_student_schedule` | advisor/coordinator | `studentId,termId?` | validation issues |
| `get_student_graduation_plan` | advisor/coordinator | `studentId,termId?` | authorized plan information |
| `get_pending_work` | coordinator | `termId?` | workflow status/blockers |
| `get_workflow_statistics` | coordinator | `termId?` | authorized aggregate counts |
| `get_academic_terms` | administrator | `{}` | terms |
| `get_course_offerings` | administrator | `termId,page?,pageSize?` | offering list and pagination |
| `get_admin_statistics` | administrator | `termId?` | authorized statistics |
| `get_slot_alternatives` | advising student | `termId,courseOfferingId,currentSlotId` | eligible alternatives and reasons |

Use shared `termInputSchema`, `studentInputSchema`, `studentSearchSchema`, `emptyInputSchema` where appropriate. No arbitrary database queries or generic write tools.

## Action proposal tools

| Tool | Actor | Stored validated arguments |
|---|---|---|
| `propose_slot_change_request` | advising student | `termId,courseOfferingId,currentSlotId,preferenceNote?` |
| `propose_slot_change_withdrawal` | advising student | `requestId` |
| `propose_academic_term_creation` | administrator | existing create term body |
| `propose_course_publication_change` | administrator | `offeringId,isPublished` |

Existing `slotChangeRequestService.js` exports `submitSlotChangeRequest(studentId,input)` and `withdrawSlotChangeRequest(studentId,requestId)`. Submission is a request, not a reservation or schedule reassignment. The existing withdrawal implementation checks ownership and pending state but does not check deadline or schedule state; add Req. 138 checks with appropriate concurrency protection before executing. Reuse existing term and publication validators (`academicTermSchemas.js`, `courseOfferingSchemas.js`). Term fields: `academicYear`, `season`, `registrationStartDate`, `registrationEndDate`, `termStartDate`, `termEndDate`, `teachingStartDate`, `teachingEndDate`, `advisingDeadline`, `wholeScheduleSwapDeadline`. Dates are YYYY-MM-DD; season WINTER/SPRING/SUMMER. Publication uses boolean `isPublished`.

Preview shape `{id,type,title,summary,details:[{label,value}],status,expiresAt}`. Types: SUBMIT_SLOT_CHANGE_REQUEST, WITHDRAW_SLOT_CHANGE_REQUEST, CREATE_ACADEMIC_TERM, CHANGE_COURSE_PUBLICATION. Lifecycle PENDING → REVALIDATING → EXECUTING → SUCCEEDED/FAILED; pending may become CANCELLED/EXPIRED. Confirm/cancel require ownership and action ID, no replacement arguments. Revalidate current permissions, deadline, schedule and publication restrictions. Atomically claim action to avoid duplicate execution; handle interrupted execution without blind retry, and reconcile outcome with domain records. Never mark success until domain operation is verified. Persist audit and outcome consistently with domain changes where feasible; handle ambiguous outcomes explicitly. Keep one actionable proposal per turn initially.

## Interactive cards

`{type,title,data,navigation?:{target,params}}`. Types: schedule, course, request, statistics. Parameters are strings. Backend must allowlist targets and validate record permissions; Gina maps approved targets to existing routes. Initial logical targets proposed: MY_SCHEDULE, MY_COURSES, MY_SLOT_CHANGE_REQUESTS, STUDENT_ACADEMIC_RECORDS, COORDINATOR_PENDING_WORK, ADMIN_ACADEMIC_TERMS, ADMIN_COURSE_OFFERINGS. Agree exact mappings and type-specific card data with Yasmine before wiring; do not trust arbitrary LLM-generated URLs. Use shared mint/navy design, responsive layouts, voice fallback.

## Persistence and limits

Conversation: ownerId, title, messages, timestamps. Pending action: ownerId, conversationId, type, validated args, status, expiresAt, execution/result metadata. Audit: actionId, actorId, operation, outcome, affected record references, timestamp. No unnecessary sensitive payloads or secrets in logs. Pending expiry checked server-side; preserve outcome history.

Defaults from `MOCHI_LIMITS`: 8 tool calls, 6 LLM iterations, 45 seconds per turn, 4000 characters per user message, 20 recent messages subject to token budget, 10-minute action validity. Enforce limits in runtime, not just schemas. Rate-limit per user and respect provider quotas; minimize tool data sent to provider.

## Milestones and acceptance

Dec 6: shared foundation and branches; Dec 7: first live student-data conversation; Dec 8: all five actors and multi-step tools, voice/cards; Dec 9: confirmed actions, integration and target main merge; Dec 10: final regression and demo preparation. Dates are planning targets.

Verify all 13 requirements: 129 authenticated launcher and actual LLM; 130 contextual authoritative answers; 131 voice/text fallback; 132 persistent owner-only history; 133 student schedule/courses/free periods; 134 advising records; 135 advisor/coordinator analysis; 136 staff statistics; 137 genuine dynamic bounded tool execution; 138 student confirmation/cancel and revalidation; 139 administrator confirmation/cancel and restrictions; 140 verified outcomes and auditing; 141 authorized cards/navigation. Test unauthorized targets, revoked assignments, hidden drafts, malformed calls, provider outages, expiry, duplicate confirms, stale records, failure paths and regressions. Demonstrate student multi-step journey and admin action, compare manual vs assisted task time without invented savings. All three members should understand the feature.

## Open integration details

The shared generic schemas are tested by the developer; individual per-tool input/output schemas, history/action response schemas, exact navigation mappings, persistence concurrency and live provider compatibility still need implementation and verification. Do not interpret this document as evidence that runtime authorization or actual LLM calls already work. Coordinate any refinements through the shared branch before dependent code is merged.
