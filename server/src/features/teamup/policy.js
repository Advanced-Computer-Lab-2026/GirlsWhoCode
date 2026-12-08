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

export function recruitmentState(project, capacity, now = new Date()) {
    if (project.recruitmentStatus === 'CLOSED') return 'CLOSED';
    if (!inRecruitment(project, now)) return 'EXPIRED';
    if (!capacity.remaining) return 'FULL';
    return capacity.roles.some(role => role.remaining > 0) ? 'OPEN' : 'NO_VACANCIES';
}

export function academicGaps(criteria, evidence) {
    const gaps = [];
    if (criteria.majors.length && !criteria.majors.map(normalize).includes(normalize(evidence.major))) gaps.push('Eligible major');
    if (criteria.minimumSemester && !(evidence.currentSemester >= criteria.minimumSemester)) gaps.push('Minimum semester');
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

const matchingLabel = value => normalize(value).replace(/\s+/g, ' ');
const skillAliases = new Map([['js', 'javascript'], ['ts', 'typescript']]);
const roleAliases = new Map([['ui/ux design', 'ui/ux designer']]);
const relatedRoles = [
    ['ai developer', 'artificial intelligence'],
    ['web development', 'frontend developer'],
];

export function skillKey(value) {
    const key = matchingLabel(value);
    return skillAliases.get(key) ?? key;
}

export function skillFactor(expected, actual) {
    const unique = new Map();
    for (const label of expected) {
        const key = skillKey(label);
        if (!unique.has(key)) unique.set(key, label);
    }
    const actualKeys = new Set(actual.map(skillKey));
    const matched = [], missing = [];
    for (const [key, label] of unique) (actualKeys.has(key) ? matched : missing).push(label);
    return { value: unique.size ? matched.length / unique.size : null, matched, missing };
}

export function roleFactor(requested, preferences) {
    const roleKey = value => roleAliases.get(matchingLabel(value)) ?? matchingLabel(value);
    const requestedKey = roleKey(requested);
    const keys = new Set(preferences.map(roleKey));
    const value = keys.has(requestedKey) ? 1 : relatedRoles.some(([a, b]) =>
        (requestedKey === a && keys.has(b)) || (requestedKey === b && keys.has(a))) ? 0.5 : 0;
    return { value, matched: value ? [requested] : [], missing: value ? [] : [requested] };
}

// CSEN603 is Software Engineering in the maintained evaluation catalogue.
// Credit is domain relevance, never evidence of proficiency in a language.
const softwareSkills = new Set(['software engineering', 'software development', 'javascript', 'typescript', 'java', 'python', 'react', 'c', 'c++', 'c#']);
export function academicRelevance(requiredCourses, completedCourses, skills) {
    if (requiredCourses.length) return matchFactor(requiredCourses, completedCourses).value;
    if (!skills.some(skill => softwareSkills.has(skillKey(skill)))) return null;
    return completedCourses.some(code => normalize(code) === 'csen603') ? 1 : 0;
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

const DAY_MS = 86_400_000;
function wallTimeAt(instant) {
    const parts = Object.fromEntries(partsFormat.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
}

function possibleInstants(date, time) {
    const target = Date.parse(`${date}T${time}:00Z`);
    if (!Number.isFinite(target)) return { exact: [], projected: [] };
    const offsets = new Set([target - DAY_MS, target + DAY_MS].map(sample => wallTimeAt(sample) - sample));
    const projected = [...offsets].map(offset => target - offset).sort((a, b) => a - b);
    return { exact: projected.filter(instant => wallTimeAt(instant) === target), projected };
}

export function localInstant(date, time) {
    const { exact } = possibleInstants(date, time);
    return exact.length ? new Date(exact[0]) : null;
}

export function dayWindows(date, windows, occupied = false) {
    const day = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
    return windows.filter(window => window.day === day).flatMap(window => {
        const startChoices = possibleInstants(date, window.start);
        const endChoices = possibleInstants(date, window.end);
        // Across a clock change, count only definitely declared time and block
        // every plausible class instant, including a class spanning skipped time.
        const start = occupied ? (startChoices.exact[0] ?? startChoices.projected[0]) : startChoices.exact.at(-1);
        const end = occupied ? (endChoices.exact.at(-1) ?? endChoices.projected.at(-1)) : endChoices.exact[0];
        return start < end ? [{ start: new Date(start), end: new Date(end) }] : [];
    });
}
