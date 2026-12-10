import { createAcademicContext } from './academicContext.js';
import { markCompletedPlans } from './planCompletion.js';
import { generateSuggestions, subtractIntervals } from './planner.js';
import { focusCompletionMilestone } from './rewards.js';
import { CLOSED_STATES, newSession, present, settle, transition, SessionPolicyError } from './sessionPolicy.js';
import { createMongoStore, MAX_GOALS, MAX_PLAN_ITEMS_PER_WEEK, StoreConflict } from './store.js';
import { addDaysToKey, cairoDateKey, cairoDayRange, cairoWeekRange, parseDateKey, periodRange, TIME_ZONE } from './time.js';

export class MochiWorldError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}
const problem = (status, code, message, details) => { throw new MochiWorldError(status, code, message, details); };
const notFound = what => problem(404, 'MOCHI_WORLD_NOT_FOUND', `${what} was not found.`);
const MAX_CAS_RETRIES = 3;
const DEFAULT_PREFERENCES = Object.freeze({ preferredSessionMinutes: 45, breakMinutes: 10, bufferMinutes: 15, availability: [] });

const presentGoal = (goal, progressMinutes, range) => ({
    id: String(goal._id), title: goal.title, period: goal.period, targetMinutes: goal.targetMinutes,
    courseOfferingId: goal.courseOfferingId ? String(goal.courseOfferingId) : null, courseCode: goal.courseCode,
    progressMinutes, remainingMinutes: Math.max(0, goal.targetMinutes - progressMinutes),
    met: progressMinutes >= goal.targetMinutes, periodStart: range.start, periodEnd: range.end,
    createdAt: goal.createdAt, updatedAt: goal.updatedAt,
});
const presentPlan = item => ({
    id: String(item._id), date: item.date, startMinute: item.startMinute, endMinute: item.endMinute,
    goalId: item.goalId ? String(item.goalId) : null, courseOfferingId: item.courseOfferingId ? String(item.courseOfferingId) : null,
    courseCode: item.courseCode, status: item.status, source: item.source, suggestionKey: item.suggestionKey,
});
const presentPreferences = prefs => ({
    preferredSessionMinutes: prefs.preferredSessionMinutes, breakMinutes: prefs.breakMinutes,
    bufferMinutes: prefs.bufferMinutes,
    availability: (prefs.availability ?? []).map(({ day, startMinute, endMinute }) => ({ day, startMinute, endMinute })),
});

// Opaque history cursor: base64url("<endedAt ISO>|<sessionId>").
export const encodeHistoryCursor = row =>
    Buffer.from(`${new Date(row.endedAt).toISOString()}|${String(row._id)}`).toString('base64url');
export function decodeHistoryCursor(cursor) {
    const [iso, id, extra] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
    const endedAt = new Date(iso);
    if (extra !== undefined || !/^[a-f\d]{24}$/i.test(id ?? '') || Number.isNaN(endedAt.getTime())
        || endedAt.toISOString() !== iso) {
        problem(400, 'MOCHI_WORLD_INVALID', 'The history cursor is invalid.');
    }
    return { endedAt, id };
}

// Goal progress: recorded focus minutes of closed sessions in the goal's
// Cairo period. General goals count every session; course goals count only
// sessions attributed to the same course offering.
export function goalProgress(goal, sessions, now) {
    const range = periodRange(goal.period, now);
    const minutes = sessions.filter(s => s.endedAt >= range.start && s.endedAt < range.end
        && (!goal.courseOfferingId || String(s.courseOfferingId) === String(goal.courseOfferingId)))
        .reduce((sum, s) => sum + s.creditedFocusMinutes, 0);
    return { minutes, range };
}

export function createMochiWorldService({
    store = createMongoStore(),
    academic = createAcademicContext(),
    clock = () => new Date(),
    // Phase 2 hook: notified after any change to a student's focus session.
    onSessionChanged = () => {},
} = {}) {
    async function courseFor(identity, courseOfferingId, now) {
        if (!courseOfferingId) return { courseOfferingId: null, courseCode: null, termId: null };
        const { term, courses } = await academic.registeredCourses(identity, now);
        const course = courses.find(c => c.courseOfferingId === String(courseOfferingId));
        if (!course) {
            problem(422, 'MOCHI_WORLD_COURSE_NOT_REGISTERED', 'Choose one of your registered courses for the current term.');
        }
        return { courseOfferingId: course.courseOfferingId, courseCode: course.code, termId: term.id };
    }

    async function withCompletion(studentId, items) {
        const ids = items.filter(item => item.status === 'PLANNED').map(item => String(item._id));
        if (!ids.length) return items;
        return markCompletedPlans(items, await store.sessions.completedPlanIds(studentId, ids));
    }

    async function weekSessions(studentId, now) {
        const week = cairoWeekRange(now);
        return store.sessions.closedBetween(studentId, week.start, week.end);
    }

    // Persist automatic expiry of an unattended open session (compare-and-set).
    async function settleAndSave(identity, session, now) {
        let current = session;
        for (let attempt = 0; attempt < MAX_CAS_RETRIES && current; attempt += 1) {
            const settled = settle(current, now);
            if (settled === current) return current;
            const saved = await store.sessions.replace(identity.studentId, current._id, current.version, settled);
            if (saved) {
                onSessionChanged(identity.studentId, present(saved, now));
                return saved;
            }
            current = await store.sessions.get(identity.studentId, current._id);
        }
        return current;
    }

    async function recordMilestone(session) {
        const milestone = focusCompletionMilestone(session);
        if (milestone) await store.milestones.record(milestone);
    }

    return {
        timeZone: TIME_ZONE,

        async courses(identity) {
            const now = clock();
            const { term, courses, reason } = await academic.registeredCourses(identity, now);
            return { term: term ? { id: term.id, academicYear: term.academicYear, season: term.season } : null,
                courses, ...(reason ? { notice: reason } : {}) };
        },

        // ---- Study goals ----
        async listGoals(identity) {
            const now = clock();
            const [goals, sessions] = await Promise.all([store.goals.list(identity.studentId), weekSessions(identity.studentId, now)]);
            return goals.map(goal => {
                const { minutes, range } = goalProgress(goal, sessions, now);
                return presentGoal(goal, minutes, range);
            });
        },

        async createGoal(identity, input) {
            const now = clock();
            if (await store.goals.count(identity.studentId) >= MAX_GOALS) {
                problem(409, 'MOCHI_WORLD_GOAL_LIMIT', `You can have at most ${MAX_GOALS} study goals.`);
            }
            const course = await courseFor(identity, input.courseOfferingId, now);
            const goal = await store.goals.create({ studentId: identity.studentId, title: input.title,
                period: input.period, targetMinutes: input.targetMinutes, ...course });
            const { minutes, range } = goalProgress(goal, await weekSessions(identity.studentId, now), now);
            return presentGoal(goal, minutes, range);
        },

        async updateGoal(identity, goalId, input) {
            const now = clock();
            const existing = await store.goals.get(identity.studentId, goalId);
            if (!existing) notFound('The study goal');
            const merged = { ...existing, ...input };
            if (merged.targetMinutes > (merged.period === 'DAILY' ? 720 : 5040)) {
                problem(400, 'MOCHI_WORLD_INVALID', 'Daily goals can be at most 720 minutes and weekly goals at most 5040 minutes.');
            }
            const patch = { ...input };
            if (Object.hasOwn(input, 'courseOfferingId')) Object.assign(patch, await courseFor(identity, input.courseOfferingId, now));
            const goal = await store.goals.update(identity.studentId, goalId, patch);
            if (!goal) notFound('The study goal');
            const { minutes, range } = goalProgress(goal, await weekSessions(identity.studentId, now), now);
            return presentGoal(goal, minutes, range);
        },

        async deleteGoal(identity, goalId) {
            if (!await store.goals.remove(identity.studentId, goalId)) notFound('The study goal');
            return { deleted: true };
        },

        // ---- Focus sessions ----
        async activeSession(identity) {
            const now = clock();
            const open = await store.sessions.findOpen(identity.studentId);
            if (!open) return { session: null, serverNow: now };
            const session = await settleAndSave(identity, open, now);
            if (!session || CLOSED_STATES.includes(session.state)) {
                return { session: null, expired: session ? present(session, now) : null, serverNow: now };
            }
            return { session: present(session, now), serverNow: now };
        },

        async startSession(identity, input) {
            const now = clock();
            // Idempotent retry: the same requestId always returns the same session.
            const replay = await store.sessions.findByStartRequest(identity.studentId, input.requestId);
            if (replay) return { session: present(await settleAndSave(identity, replay, now), now), replayed: true };

            const open = await store.sessions.findOpen(identity.studentId);
            if (open) {
                const settled = await settleAndSave(identity, open, now);
                if (settled && !CLOSED_STATES.includes(settled.state)) {
                    problem(409, 'MOCHI_WORLD_SESSION_ACTIVE', 'You already have a focus session in progress.',
                        { session: present(settled, now) });
                }
            }
            let goalId = input.goalId ?? null;
            let courseOfferingId = input.courseOfferingId ?? null;
            let planItemId = null;
            if (input.planItemId) {
                // Starting from the plan: the accepted item decides the goal and course.
                const item = await store.plans.get(identity.studentId, input.planItemId);
                if (!item || item.status !== 'PLANNED') notFound('The plan item');
                if ((await withCompletion(identity.studentId, [item]))[0].status === 'COMPLETED') {
                    problem(409, 'MOCHI_WORLD_PLAN_COMPLETED', 'This study block is already completed. Start a general focus session to study again.');
                }
                planItemId = String(item._id);
                goalId = item.goalId ? String(item.goalId) : null;
                courseOfferingId = item.courseOfferingId ? String(item.courseOfferingId) : null;
            }
            if (goalId) {
                const goal = await store.goals.get(identity.studentId, goalId);
                if (!goal) notFound('The study goal');
                if (goal.courseOfferingId) {
                    if (courseOfferingId && courseOfferingId !== String(goal.courseOfferingId)) {
                        problem(422, 'MOCHI_WORLD_GOAL_COURSE_MISMATCH', 'This goal belongs to a different course.');
                    }
                    courseOfferingId = String(goal.courseOfferingId);
                }
                goalId = String(goal._id);
            }
            const course = await courseFor(identity, courseOfferingId, now);
            const doc = newSession({ studentId: identity.studentId, plannedMinutes: input.plannedMinutes, now,
                goalId, planItemId, startRequestId: input.requestId, sharedSessionId: input.sharedSessionId ?? null, ...course });
            try {
                const inserted = present(await store.sessions.insertOpen(doc), now);
                onSessionChanged(identity.studentId, inserted);
                return { session: inserted, replayed: false };
            } catch (error) {
                if (!(error instanceof StoreConflict)) throw error;
                // Lost a race with another tab or a retry of this same request.
                const same = await store.sessions.findByStartRequest(identity.studentId, input.requestId);
                if (same) return { session: present(same, now), replayed: true };
                const winner = await store.sessions.findOpen(identity.studentId);
                return problem(409, 'MOCHI_WORLD_SESSION_ACTIVE', 'You already have a focus session in progress.',
                    winner ? { session: present(winner, now) } : undefined);
            }
        },

        async actOnSession(identity, sessionId, action, input) {
            const now = clock();
            let session = await store.sessions.get(identity.studentId, sessionId);
            if (!session) notFound('The focus session');
            session = await settleAndSave(identity, session, now);
            // Completion is idempotent: repeating it never credits time twice.
            if (action === 'complete' && session.state === 'COMPLETED') {
                await recordMilestone(session);
                return { session: present(session, now), alreadyCompleted: true };
            }
            if (CLOSED_STATES.includes(session.state)) {
                problem(409, 'MOCHI_WORLD_SESSION_CLOSED', 'This focus session has already ended.', { session: present(session, now) });
            }
            if (session.version !== input.expectedVersion) {
                problem(409, 'MOCHI_WORLD_SESSION_CHANGED', 'This session changed in another tab or device. It has been refreshed.',
                    { session: present(session, now) });
            }
            let next;
            try {
                next = transition(session, action, now, { breakMinutes: input.breakMinutes });
            } catch (error) {
                if (error instanceof SessionPolicyError) {
                    problem(error.status, `MOCHI_WORLD_${error.code}`, error.message, { session: present(session, now) });
                }
                throw error;
            }
            const saved = await store.sessions.replace(identity.studentId, session._id, session.version, next);
            if (!saved) {
                const latest = await store.sessions.get(identity.studentId, session._id);
                if (action === 'complete' && latest?.state === 'COMPLETED') {
                    await recordMilestone(latest);
                    return { session: present(latest, now), alreadyCompleted: true };
                }
                problem(409, 'MOCHI_WORLD_SESSION_CHANGED', 'This session changed in another tab or device. It has been refreshed.',
                    latest ? { session: present(latest, now) } : undefined);
            }
            if (saved.state === 'COMPLETED') await recordMilestone(saved);
            const presented = present(saved, now);
            onSessionChanged(identity.studentId, presented);
            return { session: presented };
        },

        async history(identity, { cursor, limit }) {
            const now = clock();
            const after = cursor ? decodeHistoryCursor(cursor) : null;
            const rows = await store.sessions.history(identity.studentId, { after, limit: limit + 1 });
            const page = rows.slice(0, limit);
            return { sessions: page.map(row => present(row, now)),
                nextCursor: rows.length > limit ? encodeHistoryCursor(page.at(-1)) : null };
        },

        // ---- Statistics ----
        async stats(identity) {
            const now = clock();
            const day = cairoDayRange(now);
            const week = cairoWeekRange(now);
            const [sessions, lifetime, goals] = await Promise.all([
                store.sessions.closedBetween(identity.studentId, week.start, week.end),
                store.sessions.lifetime(identity.studentId),
                store.goals.list(identity.studentId),
            ]);
            const byCourse = new Map();
            const byDay = new Map();
            for (let key = week.startKey; key < week.endKey; key = addDaysToKey(key, 1)) byDay.set(key, 0);
            for (const s of sessions) {
                const courseKey = s.courseOfferingId ? String(s.courseOfferingId) : 'general';
                const entry = byCourse.get(courseKey) ?? { courseOfferingId: s.courseOfferingId ? String(s.courseOfferingId) : null,
                    courseCode: s.courseCode ?? null, minutes: 0 };
                entry.minutes += s.creditedFocusMinutes;
                byCourse.set(courseKey, entry);
                const dateKey = cairoDateKey(s.endedAt);
                if (byDay.has(dateKey)) byDay.set(dateKey, byDay.get(dateKey) + s.creditedFocusMinutes);
            }
            const goalRows = goals.map(goal => {
                const { minutes, range } = goalProgress(goal, sessions, now);
                return presentGoal(goal, minutes, range);
            });
            return {
                timeZone: TIME_ZONE, weekStart: week.start, weekEnd: week.end, today: day.key,
                todayMinutes: sessions.filter(s => s.endedAt >= day.start && s.endedAt < day.end)
                    .reduce((sum, s) => sum + s.creditedFocusMinutes, 0),
                weekMinutes: sessions.reduce((sum, s) => sum + s.creditedFocusMinutes, 0),
                weekCompletedSessions: sessions.filter(s => s.state === 'COMPLETED').length,
                byCourse: [...byCourse.values()].sort((a, b) => b.minutes - a.minutes),
                byDay: [...byDay].map(([date, minutes]) => ({ date, minutes })),
                goals: goalRows,
                remainingTargetMinutes: goalRows.reduce((sum, g) => sum + g.remainingMinutes, 0),
                lifetime,
                note: 'Recorded focus time is the time your timer ran. Paused time and breaks are excluded.',
            };
        },

        // ---- Preferences ----
        async preferences(identity) {
            return presentPreferences(await store.preferences.get(identity.studentId) ?? DEFAULT_PREFERENCES);
        },
        async savePreferences(identity, input) {
            const sorted = [...input.availability].sort((a, b) => a.day - b.day || a.startMinute - b.startMinute);
            for (let i = 1; i < sorted.length; i += 1) {
                if (sorted[i].day === sorted[i - 1].day && sorted[i].startMinute < sorted[i - 1].endMinute) {
                    problem(400, 'MOCHI_WORLD_INVALID', 'Availability windows on the same day must not overlap.');
                }
            }
            return presentPreferences(await store.preferences.save(identity.studentId, { ...input, availability: sorted }));
        },

        // ---- Suggestions and personal plan ----
        async suggestions(identity) {
            const now = clock();
            const week = cairoWeekRange(now);
            const todayKey = cairoDateKey(now);
            const [goals, sessions, timetable, prefsDoc, planned] = await Promise.all([
                store.goals.list(identity.studentId), weekSessions(identity.studentId, now),
                academic.timetable(identity, now), store.preferences.get(identity.studentId),
                store.plans.between(identity.studentId, todayKey, week.endKey),
            ]);
            const preferences = presentPreferences(prefsDoc ?? DEFAULT_PREFERENCES);
            const demands = goals.map(goal => {
                const { minutes } = goalProgress(goal, sessions, now);
                return { goalId: String(goal._id), title: goal.title, period: goal.period, targetMinutes: goal.targetMinutes,
                    courseOfferingId: goal.courseOfferingId ? String(goal.courseOfferingId) : null, courseCode: goal.courseCode,
                    remainingMinutes: Math.max(0, goal.targetMinutes - minutes) };
            }).filter(d => d.remainingMinutes > 0 || d.period === 'DAILY');
            const result = generateSuggestions({ now, timetable, demands, preferences,
                planned: (await withCompletion(identity.studentId, planned)).map(p => ({ ...p, goalId: p.goalId ? String(p.goalId) : null })) });
            return { ...result, timetable: { status: timetable.status, ...(timetable.reason ? { reason: timetable.reason } : {}) },
                preferences, timeZone: TIME_ZONE,
                disclaimer: 'Suggestions are a personal study plan. They do not change your official university schedule.' };
        },

        async plan(identity) {
            const now = clock();
            const week = cairoWeekRange(now);
            return (await withCompletion(identity.studentId, await store.plans.between(identity.studentId, week.startKey, week.endKey)))
                .filter(item => item.status !== 'DISMISSED').map(presentPlan);
        },

        // Accept a suggestion as-is or modified. The block must not overlap an
        // official class (with buffer) or another planned block.
        async acceptPlanItem(identity, input) {
            const now = clock();
            const week = cairoWeekRange(now);
            if (!parseDateKey(input.date) || input.date < cairoDateKey(now) || input.date >= addDaysToKey(week.endKey, 7)) {
                problem(400, 'MOCHI_WORLD_INVALID', 'Plan study blocks for today or the next two weeks only.');
            }
            const [timetable, prefsDoc, existing] = await Promise.all([
                academic.timetable(identity, now), store.preferences.get(identity.studentId),
                store.plans.between(identity.studentId, input.date, addDaysToKey(input.date, 1)),
            ]);
            if (input.suggestionKey && existing.some(p => p.suggestionKey === input.suggestionKey)) {
                problem(409, 'MOCHI_WORLD_SUGGESTION_HANDLED', 'This suggestion was already accepted or dismissed.');
            }
            if (existing.filter(p => p.status === 'PLANNED').length >= MAX_PLAN_ITEMS_PER_WEEK) {
                problem(409, 'MOCHI_WORLD_PLAN_LIMIT', 'You have too many planned study blocks for this day.');
            }
            const buffer = (prefsDoc ?? DEFAULT_PREFERENCES).bufferMinutes;
            const { year, month, day } = parseDateKey(input.date);
            const weekday = ((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) + 1;
            const blockers = [
                ...timetable.slots.filter(s => s.day === weekday).map(s => ({ start: s.startMinute - buffer, end: s.endMinute + buffer })),
                ...existing.filter(p => p.status === 'PLANNED').map(p => ({ start: p.startMinute, end: p.endMinute })),
            ];
            const free = subtractIntervals([{ start: input.startMinute, end: input.endMinute }], blockers);
            if (free.length !== 1 || free[0].start !== input.startMinute || free[0].end !== input.endMinute) {
                problem(409, 'MOCHI_WORLD_PLAN_CONFLICT', 'This time overlaps a class (including your transition buffer) or another planned block.');
            }
            let goal = null;
            if (input.goalId) {
                goal = await store.goals.get(identity.studentId, input.goalId);
                if (!goal) notFound('The study goal');
            }
            let item;
            try {
                item = await store.plans.create({
                    studentId: identity.studentId, date: input.date, startMinute: input.startMinute, endMinute: input.endMinute,
                    goalId: goal?._id ?? null, courseOfferingId: goal?.courseOfferingId ?? null, courseCode: goal?.courseCode ?? null,
                    status: 'PLANNED', suggestionKey: input.suggestionKey ?? null,
                    source: !input.suggestionKey ? 'MANUAL' : input.modified ? 'MODIFIED_SUGGESTION' : 'SUGGESTION',
                });
            } catch (error) {
                if (error instanceof StoreConflict) {
                    problem(409, 'MOCHI_WORLD_SUGGESTION_HANDLED', 'This suggestion was already accepted or dismissed.');
                }
                throw error;
            }
            return { item: presentPlan(item), timetableVerified: timetable.status === 'available' };
        },

        async dismissSuggestion(identity, input) {
            try {
                const item = await store.plans.create({ studentId: identity.studentId, date: input.date,
                    startMinute: input.startMinute, endMinute: input.endMinute, goalId: input.goalId ?? null,
                    status: 'DISMISSED', suggestionKey: input.suggestionKey, source: 'SUGGESTION' });
                return { item: presentPlan(item) };
            } catch (error) {
                if (error instanceof StoreConflict) return { item: null, alreadyHandled: true };
                throw error;
            }
        },

        async removePlanItem(identity, itemId) {
            if (!await store.plans.remove(identity.studentId, itemId)) notFound('The plan item');
            return { deleted: true };
        },
    };
}

