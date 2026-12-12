// Small shared helpers for the Learning library.
export const courseOf = item => item.course?.code ?? item.courseCode ?? 'General study';
export const SHELF_SIZE = 6;
export const LIBRARY_ART = '/mochi-world/illustrated/painted-library.webp';

// A cover title: the topic before any colon or comma, without "My notes:",
// made of whole words that fit the cover's three lines (about `perLine`
// characters each; hyphenated words may break at their hyphen). It is never
// cut mid-word and never ends on a joining word; the full title stays in the
// cover's accessible name and tooltip.
export function coverTitle(item, perLine = 11, lines = 3) {
    const words = String(item.title ?? '').replace(/^my notes:\s*/i, '').replace(/[:,(].*$/, '').trim().split(/\s+/).filter(Boolean);
    const kept = [];
    // Lay words out line by line: `count` lines used so far, `used` characters on the last one.
    let count = 0, used = 0;
    for (const word of words) {
        let c = count, u = used;
        word.split(/(?<=-)/).forEach((part, i) => {
            const gap = i === 0 && u ? 1 : 0;
            if (c && u + gap + part.length <= perLine) { u += gap + part.length; return; }
            // A part longer than a line hyphenates over several lines.
            c += Math.ceil(part.length / perLine);
            u = part.length - (Math.ceil(part.length / perLine) - 1) * perLine;
        });
        if (c > lines) break;
        kept.push(word);
        count = c; used = u;
    }
    const out = kept.join(' ').replace(/(\s+(and|or|of|the|a|an|to|in|for|with|&))+$/i, '');
    return out || words[0] || 'Untitled';
}

// Shrinks a cover's type when its longest word is long, so words never break.
// Type scale for a cover title: about `perLine` characters fit a line at full
// size and the cover shows three lines. Words longer than a line hyphenate
// (the cover sets hyphens: auto), so they only shrink the type down to `floor`.
export function coverFit(title, perLine = 10, floor = .74) {
    const words = title.split(/[\s-]+/).filter(Boolean);
    const longest = Math.max(...words.map(word => word.length), 1);
    const byWord = perLine / Math.min(longest, perLine * 1.3);
    const byLength = (perLine * 3) / (title.length * 1.15); // 15% lost to word wrapping
    return Math.max(floor, Math.min(1, byWord, byLength)).toFixed(3);
}

// Which emblem a cover shows, from the title first and then the course family.
const EMBLEMS = [
    [/\b(sql|database|data ?base|normal|query|relational)/i, 'database'],
    [/\b(circuit|flip|logic|digital|verilog|fsm|state machine)/i, 'circuit'],
    [/\b(memory|cache|register|mapped|gpio|i\/o|embedded|interrupt)/i, 'layers'],
    [/\b(induction|proof|recurrence|counting|graph theory|math|algebra|calculus|probab)/i, 'sigma'],
    [/\b(view|camera|graphic|render|animation|keyframe|projection|audio|video|media)/i, 'eye'],
    [/\b(research|proposal|literature|writing|essay)/i, 'network'],
    [/\b(algorithm|sorting|dynamic programming|tcp|network|scheduling)/i, 'braces'],
];
const FAMILIES = { MATH: 'sigma', CSEN: 'braces', DMET: 'eye', RSCH: 'network', COMM: 'network', ELCT: 'circuit' };
export function emblemFor(item) {
    const title = String(item.title ?? '');
    const found = EMBLEMS.find(([pattern]) => pattern.test(title));
    if (found) return found[1];
    return FAMILIES[courseOf(item).slice(0, 4).toUpperCase()] ?? 'book';
}

// Shared course identity for the library and the focus desk. No generated titles.
export function volumeTone(code = '') {
    const known = { MATH501: 0, CSEN701: 2, CSEN501: 4, CSEN605: 1, DMET502: 5, RSCH701: 3 };
    return known[code] ?? (Array.from(String(code)).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6);
}
