// Africa/Cairo calendar helpers. Timestamps are stored as UTC Date values;
// only day/week boundaries are calculated in Cairo local time (DST-aware).
export const TIME_ZONE = 'Africa/Cairo';
const DAY_MS = 86_400_000;

const partsFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
});
const WEEKDAY = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function cairoParts(instant) {
    const parts = Object.fromEntries(partsFormatter.formatToParts(new Date(instant))
        .filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
    return {
        year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
        hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
        weekday: WEEKDAY[parts.weekday],
    };
}

// Offset of Cairo local time from UTC at the given instant, in milliseconds.
function offsetMs(instant) {
    const p = cairoParts(instant);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUtc - Math.floor(new Date(instant).getTime() / 1000) * 1000;
}

// UTC instant of a Cairo wall-clock time.
export function cairoWallTimeToUtc(year, month, day, minuteOfDay = 0) {
    const naive = Date.UTC(year, month - 1, day, 0, minuteOfDay);
    let guess = naive - offsetMs(naive);
    const corrected = naive - offsetMs(guess);
    if (corrected !== guess) guess = corrected;
    return new Date(guess);
}

export function cairoDateKey(instant) {
    const p = cairoParts(instant);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function parseDateKey(key) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '');
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
    return { year, month, day };
}

export function addDaysToKey(key, days) {
    const { year, month, day } = parseDateKey(key);
    return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

// ISO weekday (1 = Monday) of a calendar date key.
export function weekdayOfKey(key) {
    const { year, month, day } = parseDateKey(key);
    return ((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) + 1;
}

export function cairoDayRange(instant) {
    const key = cairoDateKey(instant);
    const start = cairoWallTimeToUtc(...Object.values(parseDateKey(key)));
    const end = cairoWallTimeToUtc(...Object.values(parseDateKey(addDaysToKey(key, 1))));
    return { key, start, end };
}

// Weeks run Monday 00:00 to the next Monday 00:00 in Cairo, matching the
// Monday = 1 day numbering used by the official timetable slots.
export function cairoWeekRange(instant) {
    const todayKey = cairoDateKey(instant);
    const startKey = addDaysToKey(todayKey, 1 - weekdayOfKey(todayKey));
    const endKey = addDaysToKey(startKey, 7);
    return {
        startKey, endKey,
        start: cairoWallTimeToUtc(...Object.values(parseDateKey(startKey))),
        end: cairoWallTimeToUtc(...Object.values(parseDateKey(endKey))),
    };
}

export function periodRange(period, instant) {
    return period === 'DAILY' ? cairoDayRange(instant) : cairoWeekRange(instant);
}

export function minuteOfCairoDay(instant) {
    const p = cairoParts(instant);
    return p.hour * 60 + p.minute;
}
