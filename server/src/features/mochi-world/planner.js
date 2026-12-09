import { createHash } from 'node:crypto';
import { addDaysToKey, cairoDateKey, cairoWeekRange, minuteOfCairoDay, weekdayOfKey } from './time.js';

// Pure study-suggestion generator. It only READS the official timetable that
// it is given and returns personal suggestions; it never writes schedules.
export const PLANNER_LIMITS = Object.freeze({ MIN_BLOCK_MINUTES: 15, MAX_SUGGESTIONS: 40, LEAD_MINUTES: 5 });

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function mergeIntervals(intervals) {
    const sorted = intervals.filter(i => i.end > i.start).map(i => ({ ...i })).sort((a, b) => a.start - b.start);
    const merged = [];
    for (const interval of sorted) {
        const last = merged.at(-1);
        if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
        else merged.push({ start: interval.start, end: interval.end });
    }
    return merged;
}

export function subtractIntervals(windows, blockers) {
    let result = mergeIntervals(windows);
    for (const block of mergeIntervals(blockers)) {
        result = result.flatMap(w => {
            if (block.end <= w.start || block.start >= w.end) return [w];
            return [{ start: w.start, end: block.start }, { start: block.end, end: w.end }].filter(p => p.end > p.start);
        });
    }
    return result;
}

const roundUp = (value, step) => Math.ceil(value / step) * step;

export function suggestionKey({ date, startMinute, goalId }) {
    return createHash('sha256').update(`${date}|${startMinute}|${goalId ?? 'general'}`).digest('hex').slice(0, 24);
}

/**
 * @param {object} input
 * @param {Date} input.now
 * @param {{status:'available'|'unavailable', reason?:string, slots:Array<{day:number,startMinute:number,endMinute:number}>}} input.timetable
 *   Official class slots. status 'unavailable' means there is no complete visible timetable.
 * @param {Array} input.demands  [{goalId, title, courseOfferingId, courseCode, period, targetMinutes, remainingMinutes}]
 *   remainingMinutes is for the current period (today for DAILY, this week for WEEKLY).
 * @param {object} input.preferences {preferredSessionMinutes, breakMinutes, bufferMinutes, availability:[{day,startMinute,endMinute}]}
 * @param {Array} input.planned  accepted/dismissed personal plan items [{date, startMinute, endMinute, goalId, status}]
 */
export function generateSuggestions({ now, timetable, demands, preferences, planned = [] }) {
    const notes = [];
    const todayKey = cairoDateKey(now);
    const { endKey } = cairoWeekRange(now);
    const verified = timetable.status === 'available';
    if (!verified) {
        notes.push('No complete official timetable is visible, so timetable gaps are not used. Only your declared availability is considered, and it may overlap classes we cannot see.');
    }
    if (!demands.length) {
        return { status: 'NO_GOALS', timetableVerified: verified, suggestions: [], unmetMinutes: 0,
            notes: [...notes, 'Create a study goal to receive suggestions.'] };
    }

    const buffer = preferences.bufferMinutes;
    const breakMinutes = preferences.breakMinutes;
    const preferred = preferences.preferredSessionMinutes;
    const remaining = new Map();
    const dailyTarget = new Map();
    for (const demand of demands) {
        if (demand.period === 'DAILY') dailyTarget.set(demand.goalId, demand.targetMinutes);
        remaining.set(`${demand.goalId}|${todayKey}`, demand.remainingMinutes);
    }
    // Accepted plan items already cover part of the remaining demand.
    for (const item of planned.filter(p => p.status === 'PLANNED' && p.goalId)) {
        const demand = demands.find(d => d.goalId === String(item.goalId));
        if (!demand) continue;
        const key = demand.period === 'DAILY' ? `${demand.goalId}|${item.date}` : `${demand.goalId}|${todayKey}`;
        const current = remaining.has(key) ? remaining.get(key) : demand.targetMinutes;
        remaining.set(key, Math.max(0, current - (item.endMinute - item.startMinute)));
    }
    const remainingFor = (demand, date) => {
        const key = demand.period === 'DAILY' ? `${demand.goalId}|${date}` : `${demand.goalId}|${todayKey}`;
        return remaining.has(key) ? remaining.get(key) : dailyTarget.get(demand.goalId);
    };
    const consume = (demand, date, minutes) => {
        const key = demand.period === 'DAILY' ? `${demand.goalId}|${date}` : `${demand.goalId}|${todayKey}`;
        remaining.set(key, remainingFor(demand, date) - minutes);
    };

    const suggestions = [];
    let windowsFound = false;
    for (let date = todayKey; date < endKey; date = addDaysToKey(date, 1)) {
        const weekday = weekdayOfKey(date);
        const classes = verified ? timetable.slots.filter(s => s.day === weekday)
            .map(s => ({ start: s.startMinute, end: s.endMinute })) : [];
        const mergedClasses = mergeIntervals(classes);
        const candidates = [];
        // Gaps between known classes only: never before the first or after the last class.
        for (let i = 1; i < mergedClasses.length; i += 1) {
            candidates.push({ start: mergedClasses[i - 1].end + buffer, end: mergedClasses[i].start - buffer });
        }
        for (const window of preferences.availability.filter(a => a.day === weekday)) {
            candidates.push({ start: window.startMinute, end: window.endMinute });
        }
        const blockers = [
            ...classes.map(c => ({ start: c.start - buffer, end: c.end + buffer })),
            ...planned.filter(p => p.date === date)
                .map(p => ({ start: p.startMinute - breakMinutes, end: p.endMinute + breakMinutes })),
        ];
        if (date === todayKey) {
            blockers.push({ start: 0, end: roundUp(minuteOfCairoDay(now) + PLANNER_LIMITS.LEAD_MINUTES, 5) });
        }
        const windows = subtractIntervals(candidates.filter(c => c.end > c.start), blockers)
            .filter(w => w.end - w.start >= PLANNER_LIMITS.MIN_BLOCK_MINUTES);
        if (windows.length) windowsFound = true;

        for (const window of windows) {
            let cursor = window.start;
            while (window.end - cursor >= PLANNER_LIMITS.MIN_BLOCK_MINUTES
                && suggestions.length < PLANNER_LIMITS.MAX_SUGGESTIONS) {
                const open = demands.map(d => ({ d, left: remainingFor(d, date) }))
                    .filter(entry => entry.left >= PLANNER_LIMITS.MIN_BLOCK_MINUTES)
                    .sort((a, b) => b.left - a.left || a.d.goalId.localeCompare(b.d.goalId));
                if (!open.length) break;
                const { d, left } = open[0];
                const length = Math.min(preferred, window.end - cursor, left);
                if (length < PLANNER_LIMITS.MIN_BLOCK_MINUTES) break;
                const suggestion = {
                    date, day: weekday, dayName: DAYS[weekday - 1], startMinute: cursor, endMinute: cursor + length,
                    durationMinutes: length, goalId: d.goalId, goalTitle: d.title,
                    courseOfferingId: d.courseOfferingId ?? null, courseCode: d.courseCode ?? null,
                    source: preferences.availability.some(a => a.day === weekday
                        && a.startMinute <= cursor && a.endMinute >= cursor + length) ? 'DECLARED_AVAILABILITY' : 'TIMETABLE_GAP',
                };
                suggestion.key = suggestionKey(suggestion);
                suggestions.push(suggestion);
                consume(d, date, length);
                cursor += length + breakMinutes;
            }
        }
    }

    // Unmet demand for the current period (today for daily goals, this week for weekly goals).
    const unmetMinutes = demands.reduce((sum, d) => sum + Math.max(0, remainingFor(d, todayKey)), 0);
    if (!windowsFound) {
        notes.push(preferences.availability.length
            ? 'No free time remains this week after classes, buffers and existing plans.'
            : 'Add your study availability to get suggestions outside the gaps between your classes.');
    }
    const status = suggestions.length ? (unmetMinutes > 0 ? 'PARTIAL' : 'OK') : 'INSUFFICIENT_TIME';
    if (status !== 'OK' && unmetMinutes > 0) notes.push(`${unmetMinutes} goal minutes could not be scheduled this week.`);
    return { status, timetableVerified: verified, suggestions, unmetMinutes, notes };
}
