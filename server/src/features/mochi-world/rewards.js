import { cairoDateKey } from './time.js';

// Reward integration contract (Phase 1 emits; later phases consume).
//
// A milestone is written to the mochi_world_study_milestones outbox exactly
// once per idempotency key (unique index). Consumers (companion rewards,
// inventory) must:
//   1. read unconsumed milestones for a student, oldest first;
//   2. grant rewards keyed by the milestone's idempotencyKey in their own
//      ledger (unique), so a retried grant is a no-op;
//   3. set consumedAt with a conditional update { consumedAt: null }.
// Phase 1 grants nothing; it only records eligible milestones.
export const MILESTONE_TYPES = Object.freeze({ FOCUS_SESSION_COMPLETED: 'FOCUS_SESSION_COMPLETED' });

export const focusCompletionKey = sessionId => `focus-session:${sessionId}:completed`;

export function focusCompletionMilestone(session) {
    if (session.state !== 'COMPLETED' || session.rewardEligible !== true) return null;
    return {
        studentId: session.studentId,
        idempotencyKey: focusCompletionKey(String(session._id)),
        type: MILESTONE_TYPES.FOCUS_SESSION_COMPLETED,
        sourceId: String(session._id),
        occurredAt: session.endedAt,
        payload: {
            focusMinutes: session.creditedFocusMinutes,
            courseOfferingId: session.courseOfferingId ? String(session.courseOfferingId) : null,
            cairoDate: cairoDateKey(session.endedAt),
        },
    };
}
