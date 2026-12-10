// Pure, server-authoritative focus-session state machine. All times come from
// the server clock; client-supplied timestamps are never accepted.
//
// Recorded focus time is the time the timer ran in the ACTIVE state. It is a
// self-reported study record, not proof that the student actually studied.

export const OPEN_STATES = Object.freeze(['ACTIVE', 'PAUSED', 'BREAK']);
export const CLOSED_STATES = Object.freeze(['COMPLETED', 'ENDED_EARLY', 'EXPIRED']);
export const LIMITS = Object.freeze({
    MIN_PLANNED_MINUTES: 5,
    MAX_PLANNED_MINUTES: 180,
    MAX_BREAK_MINUTES: 30,
    // A paused or break session that is not resumed within this window is
    // closed automatically, so an abandoned tab cannot keep a session open.
    MAX_INTERRUPTION_MINUTES: 30,
    // After the planned focus time is reached the student must confirm
    // completion within this window; otherwise the session expires without
    // reward eligibility (recorded time is still capped at the plan).
    COMPLETION_GRACE_MINUTES: 15,
    MAX_INTERRUPTIONS: 30,
    // Very short sessions are recorded but never reward-eligible, so rewards
    // cannot be farmed with rapid 5-minute timers.
    MIN_REWARD_PLANNED_MINUTES: 15,
});
const MINUTE = 60_000;
const TOLERANCE_MS = 1_000;

export class SessionPolicyError extends Error {
    constructor(code, message, status = 409) {
        super(message);
        this.code = code;
        this.status = status;
    }
}
const fail = (code, message, status) => { throw new SessionPolicyError(code, message, status); };
const ms = value => new Date(value).getTime();

export const plannedMs = session => session.plannedMinutes * MINUTE;

export function focusMs(session, now) {
    const running = session.state === 'ACTIVE' && session.focusStartedAt
        ? Math.max(0, ms(now) - ms(session.focusStartedAt)) : 0;
    return Math.min(plannedMs(session), session.accumulatedFocusMs + running);
}

export const isFinished = (session, now) => focusMs(session, now) >= plannedMs(session) - TOLERANCE_MS;

function close(session, { state, endedAt, creditedMs, endReason, rewardEligible, extra = {} }) {
    return {
        ...session, ...extra, state, endedAt: new Date(endedAt), focusStartedAt: null, interruptedAt: null,
        accumulatedFocusMs: creditedMs, creditedFocusMinutes: Math.floor(creditedMs / MINUTE),
        rewardEligible, endReason,
    };
}

// Apply automatic expiry for sessions left unattended. Returns the session
// unchanged when nothing has expired. Pure and deterministic for a given now.
export function settle(session, now) {
    if (!OPEN_STATES.includes(session.state)) return session;
    if (session.state === 'ACTIVE') {
        const plannedEnd = ms(session.focusStartedAt) + plannedMs(session) - session.accumulatedFocusMs;
        if (ms(now) > plannedEnd + LIMITS.COMPLETION_GRACE_MINUTES * MINUTE) {
            return close(session, { state: 'EXPIRED', endedAt: plannedEnd, creditedMs: plannedMs(session),
                endReason: 'COMPLETION_NOT_CONFIRMED', rewardEligible: false });
        }
        return session;
    }
    const deadline = ms(session.interruptedAt) + LIMITS.MAX_INTERRUPTION_MINUTES * MINUTE;
    if (ms(now) <= deadline) return session;
    const field = session.state === 'PAUSED' ? 'pausedMs' : 'breakMs';
    return close(session, { state: 'EXPIRED', endedAt: deadline, creditedMs: session.accumulatedFocusMs,
        endReason: session.state === 'PAUSED' ? 'PAUSE_TIMEOUT' : 'BREAK_TIMEOUT', rewardEligible: false,
        extra: { [field]: session[field] + LIMITS.MAX_INTERRUPTION_MINUTES * MINUTE } });
}

function interrupt(session, now, state, extra = {}) {
    if (session.state !== 'ACTIVE') fail('INVALID_TRANSITION', 'Only a running session can be paused or put on a break.');
    if (isFinished(session, now)) fail('SESSION_FINISHED', 'The planned focus time is complete. Complete the session instead.');
    if (session.interruptionCount >= LIMITS.MAX_INTERRUPTIONS) {
        fail('TOO_MANY_INTERRUPTIONS', 'This session has been interrupted too many times. End it and start a new one.');
    }
    return { ...session, ...extra, state, accumulatedFocusMs: focusMs(session, now), focusStartedAt: null,
        interruptedAt: new Date(now), interruptionCount: session.interruptionCount + 1 };
}

export function newSession({ studentId, plannedMinutes, now, courseOfferingId = null, courseCode = null,
    termId = null, goalId = null, startRequestId, sharedSessionId = null, planItemId = null }) {
    if (!Number.isInteger(plannedMinutes) || plannedMinutes < LIMITS.MIN_PLANNED_MINUTES
        || plannedMinutes > LIMITS.MAX_PLANNED_MINUTES) {
        fail('INVALID_DURATION', `Planned focus time must be ${LIMITS.MIN_PLANNED_MINUTES}-${LIMITS.MAX_PLANNED_MINUTES} minutes.`, 400);
    }
    return {
        studentId, courseOfferingId, courseCode, termId, goalId, startRequestId, sharedSessionId, planItemId, plannedMinutes,
        state: 'ACTIVE', startedAt: new Date(now), focusStartedAt: new Date(now), interruptedAt: null,
        accumulatedFocusMs: 0, pausedMs: 0, breakMs: 0, breakPlannedMinutes: null, interruptionCount: 0,
        endedAt: null, creditedFocusMinutes: 0, rewardEligible: false, endReason: null, version: 0,
    };
}

// Apply a student action to an already-settled open session.
export function transition(session, action, now, options = {}) {
    if (CLOSED_STATES.includes(session.state)) fail('SESSION_CLOSED', 'This focus session has already ended.');
    switch (action) {
    case 'pause':
        return interrupt(session, now, 'PAUSED');
    case 'break': {
        const minutes = options.breakMinutes;
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > LIMITS.MAX_BREAK_MINUTES) {
            fail('INVALID_DURATION', `A break must be 1-${LIMITS.MAX_BREAK_MINUTES} minutes.`, 400);
        }
        return interrupt(session, now, 'BREAK', { breakPlannedMinutes: minutes });
    }
    case 'resume': {
        if (session.state === 'ACTIVE') fail('INVALID_TRANSITION', 'This session is already running.');
        const field = session.state === 'PAUSED' ? 'pausedMs' : 'breakMs';
        return { ...session, state: 'ACTIVE', [field]: session[field] + Math.max(0, ms(now) - ms(session.interruptedAt)),
            interruptedAt: null, focusStartedAt: new Date(now), breakPlannedMinutes: null };
    }
    case 'complete':
    case 'end': {
        const elapsedInterruption = session.state === 'ACTIVE' ? 0 : Math.max(0, ms(now) - ms(session.interruptedAt));
        const field = session.state === 'BREAK' ? 'breakMs' : 'pausedMs';
        const extra = session.state === 'ACTIVE' ? {} : { [field]: session[field] + elapsedInterruption };
        if (isFinished(session, now)) {
            return close(session, { state: 'COMPLETED', endedAt: now, creditedMs: plannedMs(session),
                endReason: 'PLANNED_TIME_REACHED',
                rewardEligible: session.plannedMinutes >= LIMITS.MIN_REWARD_PLANNED_MINUTES, extra });
        }
        if (action === 'complete') {
            fail('SESSION_NOT_FINISHED', 'The planned focus time has not been reached. End the session early instead.');
        }
        return close(session, { state: 'ENDED_EARLY', endedAt: now, creditedMs: focusMs(session, now),
            endReason: 'ENDED_BY_STUDENT', rewardEligible: false, extra });
    }
    default:
        return fail('INVALID_TRANSITION', 'Unknown focus session action.', 400);
    }
}

// Client-safe snapshot. The client renders a ticking timer from serverNow and
// the snapshot, but every authoritative value is recalculated on the server.
export function present(session, now) {
    return {
        id: String(session._id), state: session.state, plannedMinutes: session.plannedMinutes,
        courseOfferingId: session.courseOfferingId ? String(session.courseOfferingId) : null,
        courseCode: session.courseCode ?? null, goalId: session.goalId ? String(session.goalId) : null,
        sharedSessionId: session.sharedSessionId ?? null,
        planItemId: session.planItemId ? String(session.planItemId) : null,
        startedAt: session.startedAt, endedAt: session.endedAt, focusStartedAt: session.focusStartedAt,
        interruptedAt: session.interruptedAt, breakPlannedMinutes: session.breakPlannedMinutes,
        focusMs: focusMs(session, now), pausedMs: session.pausedMs, breakMs: session.breakMs,
        interruptionCount: session.interruptionCount, creditedFocusMinutes: session.creditedFocusMinutes,
        rewardEligible: session.rewardEligible, endReason: session.endReason, version: session.version,
        finished: OPEN_STATES.includes(session.state) ? isFinished(session, now) : null,
        serverNow: new Date(now),
    };
}
