export const TIME_ZONE = 'Africa/Cairo';
export const WEIGHTS = Object.freeze({
    teammates: Object.freeze({ required: 30, complementary: 20, academic: 20, interests: 10, availability: 20 }),
    projects: Object.freeze({ roles: 30, skills: 30, interests: 15, availability: 25 }),
});

export const normalize = (value) => String(value).trim().toLowerCase();
export const distinct = (values) => [...new Map(values.map(value => [normalize(value), value])).values()];
export const overlap = (a, b) => a.start < b.end && b.start < a.end;
export const contains = (window, interval) => window.start <= interval.start && window.end >= interval.end;
export const inRecruitment = (project, now = new Date()) =>
    project.recruitmentStatus === 'OPEN' && new Date(project.deadline) > now;

export function recruitment(project, members) {
    const remaining = Math.max(0, project.maxTeamSize - members.length);
    return {
        remaining,
        roles: project.roles.map(role => {
            const filled = members.filter(member => String(member.roleId) === String(role._id)).length;
            return { id: String(role._id), title: role.title, openings: role.openings,
                requiredSkills: role.requiredSkills, preferredSkills: role.preferredSkills,
                remaining: Math.min(remaining, Math.max(0, role.openings - filled)) };
        }),
    };
}

export function academicGaps(criteria, evidence) {
    const gaps = [];
    if (criteria.majors.length && !criteria.majors.map(normalize).includes(normalize(evidence.major))) gaps.push('Eligible major');
    if (criteria.minimumSemester && evidence.currentSemester < criteria.minimumSemester) gaps.push('Minimum semester');
    const completed = new Set(evidence.completedCourses.map(normalize));
    if (criteria.completedCourses.some(course => !completed.has(normalize(course)))) gaps.push('Required completed coursework');
    return gaps;
}

export function matchFactor(expected, actual) {
    const actualKeys = new Set(actual.map(normalize));
    const matched = expected.filter(item => actualKeys.has(normalize(item)));
    return { value: expected.length ? matched.length / expected.length : null, matched,
        missing: expected.filter(item => !actualKeys.has(normalize(item))) };
}

export function rankScore(weights, factors) {
    return Math.round(Object.entries(weights).reduce((score, [key, weight]) =>
        score + weight * (factors[key]?.value ?? 0), 0));
}

export function ranked(items) {
    return items.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function commonFree(availableByMember, occupied) {
    if (!availableByMember.length) return [];
    const points = [...new Set([...availableByMember.flat(), ...occupied].flatMap(({ start, end }) => [+start, +end]))].sort((a, b) => a - b);
    const result = [];
    for (let i = 1; i < points.length; i++) {
        const span = { start: new Date(points[i - 1]), end: new Date(points[i]) };
        if (availableByMember.every(windows => windows.some(window => contains(window, span)))
            && !occupied.some(window => overlap(window, span))) {
            const previous = result.at(-1);
            if (+previous?.end === +span.start) previous.end = span.end;
            else result.push(span);
        }
    }
    return result;
}

const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const partsFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const localDate = (instant) => dateFormat.format(instant);
export function addDays(date, days) {
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + days);
    return next.toISOString().slice(0, 10);
}

export function localInstant(date, time) {
    const target = Date.parse(`${date}T${time}:00Z`);
    let instant = target;
    for (let attempt = 0; attempt < 3; attempt++) {
        const parts = Object.fromEntries(partsFormat.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
        const local = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
        if (target === local) return new Date(instant);
        instant += target - local;
    }
    return null; // Local clock time skipped by a daylight-saving change.
}

export function dayWindows(date, windows) {
    const day = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
    return windows.filter(window => window.day === day).flatMap(window => {
        const start = localInstant(date, window.start);
        const end = localInstant(date, window.end);
        return start && end && start < end ? [{ start, end }] : [];
    });
}
